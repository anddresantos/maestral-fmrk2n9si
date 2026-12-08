migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('cerebro_cartas')
    // A validação completa da carta acontece no cérebro (navegador), que gera um
    // recibo "recusado" com o motivo. Aqui no backend exigimos só o remetente:
    // uma carta sem "acao" válida é gravada como pendente e recusada com recibo.
    const acao = col.fields.getByName('acao')
    if (acao) acao.required = false
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('cerebro_cartas')
    const acao = col.fields.getByName('acao')
    if (acao) acao.required = true
    app.save(col)
  },
)
