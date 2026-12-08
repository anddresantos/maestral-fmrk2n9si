/**
 * Correio do cérebro digital — rotas públicas de entrega e leitura.
 *
 * POST /backend/v1/correio          → entrega uma carta (status "pendente")
 * GET  /backend/v1/correio/cartas   → cartas pendentes (a IA pode conferir)
 * GET  /backend/v1/correio/recibos  → recibos das cartas já processadas
 *
 * A rota de entrega é a única escrita pública de carta; valida JSON, tamanho
 * (máx. 10.000 chars) e remetente. A execução contra o cérebro acontece no
 * navegador (página Correio), que grava o recibo de volta em
 * POST /backend/v1/correio/recibos.
 *
 * IMPORTANTE: o JSVM executa callbacks em pool separado — nenhuma função de
 * nível superior pode ser chamada de dentro de routerAdd; tudo é inline.
 */

routerAdd('POST', '/backend/v1/correio', (e) => {
  var MAIL_MAX_CHARS = 10000
  var MAX_SENDER = 100

  var info = e.requestInfo()
  var body = info.body || {}
  var itens = Array.isArray(body) ? body : [body]

  if (itens.length === 0) {
    throw new BadRequestError('nenhuma carta no corpo da requisição.')
  }

  var collection = e.app.findCollectionByNameOrId('cerebro_cartas')
  var criadas = []

  for (var i = 0; i < itens.length; i++) {
    var original = itens[i]
    if (!original || typeof original !== 'object' || Array.isArray(original)) {
      throw new BadRequestError('carta ' + (i + 1) + ': o corpo deve ser um objeto JSON de carta.')
    }

    var remetente =
      '' +
      (original.remetente === undefined || original.remetente === null ? '' : original.remetente)
    remetente = remetente.trim()
    if (!remetente) {
      throw new BadRequestError(
        'carta ' + (i + 1) + ': campo "remetente" é obrigatório (ex.: "ollama").',
      )
    }
    if (remetente.length > MAX_SENDER) {
      throw new BadRequestError(
        'carta ' + (i + 1) + ': campo "remetente" excede ' + MAX_SENDER + ' caracteres.',
      )
    }

    // "acao" e "parametros" entram como vierem (podem faltar): a validação
    // completa acontece no cérebro, que devolve o recibo com o motivo.
    var acao = '' + (original.acao === undefined || original.acao === null ? '' : original.acao)
    var parametros = original.parametros
    if (parametros === undefined || parametros === null) parametros = {}
    if (typeof parametros !== 'object' || Array.isArray(parametros)) {
      throw new BadRequestError(
        'carta ' + (i + 1) + ': campo "parametros" deve ser um objeto JSON.',
      )
    }

    var texto = JSON.stringify({ remetente: remetente, acao: acao, parametros: parametros })
    if (texto.length > MAIL_MAX_CHARS) {
      throw new BadRequestError(
        'carta ' +
          (i + 1) +
          ': tem ' +
          texto.length +
          ' caracteres; o limite é ' +
          MAIL_MAX_CHARS +
          '.',
      )
    }

    var record = new Record(collection)
    record.set('remetente', remetente)
    record.set('acao', acao)
    record.set('parametros', parametros)
    record.set('status', 'pendente')
    record.set('fonte', 'http')
    e.app.save(record)

    criadas.push({
      id: record.id,
      protocolo: record.id,
      remetente: remetente,
      acao: record.getString('acao'),
      status: 'pendente',
      recebida_em: record.getString('created'),
    })
  }

  if (Array.isArray(body)) {
    return e.json(200, { entregues: criadas.length, cartas: criadas })
  }
  return e.json(200, {
    entregues: 1,
    protocolo: criadas[0].id,
    carta: criadas[0],
  })
})

routerAdd('GET', '/backend/v1/correio/cartas', (e) => {
  var status = e.requestInfo().query['status'] || 'pendente'
  var records = e.app.findRecordsByFilter(
    'cerebro_cartas',
    'status = {:status}',
    '-created',
    100,
    0,
    { status: status },
  )

  var cartas = []
  for (var i = 0; i < records.length; i++) {
    var record = records[i]
    var parametros = {}
    var parametrosRaw = record.getString('parametros')
    if (parametrosRaw) {
      try {
        parametros = JSON.parse(parametrosRaw)
      } catch (_) {
        parametros = {}
      }
    }
    cartas.push({
      id: record.id,
      protocolo: record.id,
      remetente: record.getString('remetente'),
      acao: record.getString('acao'),
      status: record.getString('status'),
      parametros: parametros,
      recebida_em: record.getString('created'),
    })
  }
  return e.json(200, { total: cartas.length, cartas: cartas })
})

routerAdd('GET', '/backend/v1/correio/recibos', (e) => {
  var records = e.app.findRecordsByFilter(
    'cerebro_cartas',
    "status != 'pendente'",
    '-updated',
    100,
    0,
  )

  var recibos = []
  for (var i = 0; i < records.length; i++) {
    var record = records[i]
    var recibo = null
    var reciboRaw = record.getString('recibo')
    if (reciboRaw) {
      try {
        recibo = JSON.parse(reciboRaw)
      } catch (_) {
        recibo = null
      }
    }
    recibos.push({
      id: record.id,
      protocolo: record.id,
      remetente: record.getString('remetente'),
      acao: record.getString('acao'),
      status: record.getString('status'),
      resumo: record.getString('resumo'),
      recibo: recibo,
      recebida_em: record.getString('created'),
      processada_em: record.getString('updated'),
    })
  }
  return e.json(200, { total: recibos.length, recibos: recibos })
})

routerAdd('POST', '/backend/v1/correio/recibos', (e) => {
  var body = e.requestInfo().body || {}
  if (Array.isArray(body) || typeof body !== 'object') {
    throw new BadRequestError('corpo deve ser um objeto JSON.')
  }

  var cartaId = '' + (body.carta === undefined || body.carta === null ? '' : body.carta)
  cartaId = cartaId.trim()
  if (!cartaId) {
    throw new BadRequestError('campo "carta" (id da carta pendente) é obrigatório.')
  }

  var record
  try {
    record = e.app.findRecordById('cerebro_cartas', cartaId)
  } catch (_) {
    throw new NotFoundError('carta ' + cartaId + ' não encontrada.')
  }
  if (record.getString('status') !== 'pendente') {
    throw new BadRequestError('carta ' + cartaId + ' não está mais pendente.')
  }

  var status = '' + (body.status === undefined || body.status === null ? '' : body.status)
  if (status !== 'executado' && status !== 'recusado') {
    throw new BadRequestError('campo "status" deve ser "executado" ou "recusado".')
  }

  var resumo = '' + (body.resumo === undefined || body.resumo === null ? '' : body.resumo)
  var aprendizado =
    '' + (body.aprendizado === undefined || body.aprendizado === null ? '' : body.aprendizado)

  var recibo = {
    id: cartaId,
    createdAt: '' + (body.processada_em || new Date().toISOString()),
    remetente: record.getString('remetente'),
    acao: record.getString('acao'),
    status: status,
    resumo: resumo,
    aprendizado: aprendizado,
  }

  record.set('status', status === 'executado' ? 'processada' : 'recusada')
  record.set('resumo', resumo)
  record.set('recibo', recibo)
  e.app.save(record)

  return e.json(200, { ok: true, protocolo: cartaId, recibo: recibo })
})
