migrate(
  (app) => {
    // Idempotente: a migration roda de novo do zero em cada cópia do projeto.
    if (app.hasTable('cerebro_cartas')) return

    const collection = new Collection({
      name: 'cerebro_cartas',
      type: 'base',
      // Caixa postal de cartas da IA correio. Escrita pública só na entrega de
      // cartas (via rota /backend/v1/correio, que valida tamanho e campos) e no
      // POST de recibos (via rota /backend/v1/correio/recibos, que exige carta
      // pendente existente). Leitura pública: as rotas do correio já filtram por
      // status; nada de senhal ou dado sensível vive aqui.
      listRule: '',
      viewRule: '',
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'remetente', type: 'text', required: true, min: 1, max: 100 },
        { name: 'acao', type: 'text', required: true, min: 1, max: 100 },
        {
          name: 'parametros',
          type: 'json',
          required: false,
          maxSize: 10000,
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['pendente', 'processada', 'recusada'],
          maxSelect: 1,
        },
        { name: 'resumo', type: 'text', required: false, max: 10000 },
        { name: 'recibo', type: 'json', required: false, maxSize: 20000 },
        { name: 'fonte', type: 'text', required: false, max: 40 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_cerebro_cartas_status ON cerebro_cartas (status)',
        'CREATE INDEX idx_cerebro_cartas_created ON cerebro_cartas (created DESC)',
      ],
    })
    app.save(collection)
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('cerebro_cartas')
      app.delete(collection)
    } catch (_) {}
  },
)
