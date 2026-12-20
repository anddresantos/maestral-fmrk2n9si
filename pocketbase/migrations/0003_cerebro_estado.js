migrate(
  (app) => {
    // Idempotente: a migration roda de novo do zero em cada cópia do projeto.
    if (app.hasTable('cerebro_estado')) return

    const collection = new Collection({
      name: 'cerebro_estado',
      type: 'base',
      // Uso pessoal em rede local: um único registro guarda o cérebro inteiro
      // num campo JSON. Sem autenticação, porque o app roda em 127.0.0.1.
      // ATENÇÃO: se este backend for publicado na internet, estas regras
      // precisam mudar (coleção privada + login) antes de expor.
      listRule: '',
      viewRule: '',
      createRule: '',
      updateRule: '',
      deleteRule: '',
      fields: [
        {
          name: 'estado',
          type: 'json',
          required: false,
          // 20 MB: o cérebro inteiro (módulos, conexões, histórico) em JSON.
          maxSize: 20000000,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
    })
    app.save(collection)
  },
  (app) => {
    try {
      const collection = app.findCollectionByNameOrId('cerebro_estado')
      app.delete(collection)
    } catch (_) {}
  },
)
