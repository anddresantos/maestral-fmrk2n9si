import React, { useState, useEffect, useRef } from 'react'
import {
  Send,
  Bot,
  User,
  RefreshCw,
  HardDrive,
  AlertTriangle,
  Wrench,
  Clock,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

/**
 * Aba para conversar com o agente local (o programa em Python que roda em
 * 127.0.0.1:8091). Ele le os arquivos da maquina; este app so mostra.
 *
 * Se o agente estiver fora do ar, a tela explica como subir em vez de
 * mostrar um erro tecnico.
 */

const AGENTE = 'http://127.0.0.1:8091'

type Resposta = {
  chapeu?: string
  resposta?: string
  ferramentas_usadas?: string[]
  rodadas?: number
  erro?: string
}

type Mensagem = {
  id: string
  de: 'voce' | 'agente' | 'sistema'
  texto: string
  chapeu?: string
  ferramentas?: string[]
  rodadas?: number
  segundos?: number
}

type Candidato = {
  caminho: string
  nome: string
  tamanho_legivel: string
  modificado_em: string
  dias_parado: number
  tipo: string
}

type ItemQuarentena = {
  id: string
  nome: string
  origem: string
  tamanho_legivel: string
  motivo: string
  movido_em: string
  dias_restantes: number
  expirado: boolean
  status: string
}

type Proposta = {
  id: string
  nome: string
  caminho: string
  tamanho_legivel: string
  motivo: string
  risco: string
  criada_em: string
}

const EXEMPLOS = [
  'o que tem de grande em Downloads?',
  'posso apagar o TDR Prism.zip?',
  'me dê alternativas para organizar a pasta Downloads',
  'deu erro no agente ontem',
]

export default function AgenteLocal() {
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [texto, setTexto] = useState('')
  const [pensando, setPensando] = useState(false)
  const [estado, setEstado] = useState<'checando' | 'no-ar' | 'fora'>('checando')
  const [propostas, setPropostas] = useState<Proposta[]>([])
  const [decidindo, setDecidindo] = useState<string | null>(null)
  const [candidatos, setCandidatos] = useState<Candidato[]>([])
  const [varrendo, setVarrendo] = useState(false)
  const [limiteMb, setLimiteMb] = useState(100)
  const [quarentena, setQuarentena] = useState<ItemQuarentena[]>([])
  const [mostrarQuarentena, setMostrarQuarentena] = useState(false)
  const fimRef = useRef<HTMLDivElement>(null)
  const areaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    document.title = 'Arquivos | maestral'
  }, [])

  // confere se o agente esta no ar ao abrir a aba
  useEffect(() => {
    let vivo = true
    const checar = async () => {
      try {
        const r = await fetch(`${AGENTE}/saude`, { signal: AbortSignal.timeout(3000) })
        if (!vivo) return
        setEstado(r.ok ? 'no-ar' : 'fora')
      } catch {
        if (vivo) setEstado('fora')
      }
    }
    checar()
    const timer = setInterval(checar, 15000)
    return () => {
      vivo = false
      clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [mensagens, pensando])

  const enviar = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const pedido = texto.trim()
    if (!pedido || pensando) return

    setTexto('')
    setMensagens((m) => [...m, { id: crypto.randomUUID(), de: 'voce', texto: pedido }])
    setPensando(true)
    const inicio = Date.now()

    try {
      const r = await fetch(`${AGENTE}/perguntar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pedido }),
      })
      const dados: Resposta = await r.json()
      const segundos = (Date.now() - inicio) / 1000

      if (dados.erro) {
        setMensagens((m) => [
          ...m,
          { id: crypto.randomUUID(), de: 'sistema', texto: dados.erro as string },
        ])
      } else {
        setMensagens((m) => [
          ...m,
          {
            id: crypto.randomUUID(),
            de: 'agente',
            texto: dados.resposta || '(sem resposta)',
            chapeu: dados.chapeu,
            ferramentas: dados.ferramentas_usadas,
            rodadas: dados.rodadas,
            segundos,
          },
        ])
        setEstado('no-ar')
      }
    } catch {
      setEstado('fora')
      setMensagens((m) => [
        ...m,
        {
          id: crypto.randomUUID(),
          de: 'sistema',
          texto:
            'Não consegui falar com o agente local. Ele não está respondendo em 127.0.0.1:8091.',
        },
      ])
    } finally {
      setPensando(false)
    }
  }

  const buscarPropostas = async () => {
    try {
      const r = await fetch(`${AGENTE}/propostas`, { signal: AbortSignal.timeout(4000) })
      if (!r.ok) return
      const d = await r.json()
      setPropostas(d.propostas || [])
    } catch {
      /* agente fora do ar: a faixa some */
    }
  }

  useEffect(() => {
    buscarPropostas()
    buscarQuarentena()
    const timer = setInterval(() => {
      buscarPropostas()
      buscarQuarentena()
    }, 20000)
    return () => clearInterval(timer)
  }, [])

  const buscarQuarentena = async () => {
    try {
      const r = await fetch(`${AGENTE}/quarentena`, { signal: AbortSignal.timeout(6000) })
      if (!r.ok) return
      const d = await r.json()
      setQuarentena(d.itens || [])
    } catch {
      /* agente fora do ar */
    }
  }

  const restaurar = async (item: ItemQuarentena) => {
    const ok = window.confirm(
      `Devolver "${item.nome}" para:\n\n${item.origem}\n\nSe já existe um arquivo nesse caminho, não sobrescrevo.`
    )
    if (!ok) return

    setDecidindo(item.id)
    try {
      const r = await fetch(`${AGENTE}/restaurar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      })
      const d = await r.json()
      if (d.erro) {
        setMensagens((m) => [
          ...m,
          { id: crypto.randomUUID(), de: 'sistema', texto: d.erro as string },
        ])
      } else {
        setMensagens((m) => [
          ...m,
          {
            id: crypto.randomUUID(),
            de: 'sistema',
            texto: `${item.nome} voltou para ${d.de_volta_em}.`,
          },
        ])
      }
    } catch {
      setMensagens((m) => [
        ...m,
        { id: crypto.randomUUID(), de: 'sistema', texto: 'Não consegui falar com o agente.' },
      ])
    } finally {
      setDecidindo(null)
      buscarQuarentena()
    }
  }

  const varrer = async () => {
    setVarrendo(true)
    try {
      const r = await fetch(`${AGENTE}/candidatos?minimo_mb=${limiteMb}`, {
        signal: AbortSignal.timeout(60000),
      })
      const d = await r.json()
      if (d.erro) {
        setMensagens((m) => [
          ...m,
          { id: crypto.randomUUID(), de: 'sistema', texto: `Não consegui varrer: ${d.erro}` },
        ])
      } else {
        setCandidatos(d.candidatos || [])
        if (!d.candidatos?.length) {
          setMensagens((m) => [
            ...m,
            {
              id: crypto.randomUUID(),
              de: 'sistema',
              texto: `Nenhum arquivo acima de ${limiteMb} MB em ${d.pasta}.`,
            },
          ])
        }
      }
    } catch {
      setMensagens((m) => [
        ...m,
        { id: crypto.randomUUID(), de: 'sistema', texto: 'Não consegui falar com o agente.' },
      ])
    } finally {
      setVarrendo(false)
    }
  }

  const proporDoCandidato = async (c: Candidato) => {
    setDecidindo(c.caminho)
    try {
      const r = await fetch(`${AGENTE}/propor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caminho: c.caminho,
          motivo: c.dias_parado > 180 ? `parado há ${c.dias_parado} dias` : 'arquivo grande',
          risco: c.tipo === 'documento' ? 'alto' : 'baixo',
        }),
      })
      const d = await r.json()
      if (d.erro) {
        setMensagens((m) => [
          ...m,
          { id: crypto.randomUUID(), de: 'sistema', texto: d.erro as string },
        ])
      } else {
        setCandidatos((lista) => lista.filter((x) => x.caminho !== c.caminho))
        buscarPropostas()
      }
    } catch {
      setMensagens((m) => [
        ...m,
        { id: crypto.randomUUID(), de: 'sistema', texto: 'Não consegui falar com o agente.' },
      ])
    } finally {
      setDecidindo(null)
    }
  }

  const decidir = async (id: string, acao: 'aprovar' | 'recusar') => {
    setDecidindo(id)
    try {
      const r = await fetch(`${AGENTE}/${acao}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const d = await r.json()
      if (d.erro) {
        setMensagens((m) => [
          ...m,
          { id: crypto.randomUUID(), de: 'sistema', texto: d.erro as string },
        ])
      } else {
        const texto =
          acao === 'aprovar'
            ? `Movido para a quarentena (${d.quarentena}). Dá para restaurar até ${d.expira_em}.`
            : 'Proposta recusada. O arquivo continua onde estava.'
        setMensagens((m) => [...m, { id: crypto.randomUUID(), de: 'sistema', texto }])
      }
    } catch {
      setMensagens((m) => [
        ...m,
        { id: crypto.randomUUID(), de: 'sistema', texto: 'Não consegui falar com o agente.' },
      ])
    } finally {
      setDecidindo(null)
      buscarPropostas()
    }
  }

  const aoTeclar = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (e.nativeEvent.isComposing || e.keyCode === 229) return
      enviar()
    }
  }

  const tagEstado = () => {
    if (estado === 'checando')
      return (
        <Badge variant="outline" className="gap-1 text-[11px]">
          <RefreshCw className="h-3 w-3 animate-spin" />
          verificando
        </Badge>
      )
    if (estado === 'no-ar')
      return (
        <Badge variant="outline" className="gap-1 text-[11px] border-emerald-200 bg-emerald-50 text-emerald-700">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          agente no ar
        </Badge>
      )
    return (
      <Badge variant="outline" className="gap-1 text-[11px] border-red-200 bg-red-50 text-red-700">
        <AlertTriangle className="h-3 w-3" />
        fora do ar
      </Badge>
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full flex-1 flex flex-col min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-slate-800 text-white shadow-sm">
            <HardDrive className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">Arquivos</h1>
              {tagEstado()}
            </div>
            <p className="text-xs text-slate-500">
              Lê seus arquivos e propõe. Nada sai do lugar sem você aprovar.
            </p>
          </div>
        </div>
      </div>

      {estado === 'fora' && (
        <Card className="mt-4 border-red-200 bg-red-50/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-red-800">
              <AlertTriangle className="h-4 w-4" />
              O agente local não está respondendo
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-red-900 space-y-2">
            <p>Ele roda em 127.0.0.1:8091. Para subir, abra o Terminal e rode:</p>
            <pre className="bg-white/70 border border-red-200 rounded-lg p-2.5 overflow-x-auto text-[11px]">
              launchctl kickstart -k gui/$(id -u)/br.com.maestral.agente
            </pre>
            <p>
              Se o serviço não estiver instalado, rode direto na pasta do agente:{' '}
              <code className="bg-white/70 px-1 rounded">python3 agente.py</code>
            </p>
          </CardContent>
        </Card>
      )}

      <div className="shrink-0 mt-3 flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-[11px] border-slate-300"
          disabled={varrendo}
          onClick={varrer}
        >
          {varrendo ? 'Varrendo...' : `Ver arquivos acima de ${limiteMb} MB em Downloads`}
        </Button>
        {candidatos.length > 0 && (
          <span className="text-[11px] text-slate-500">
            {candidatos.length} acima de {limiteMb} MB — escolha o que pode sair
          </span>
        )}
      </div>

      {candidatos.length > 0 && (
        <div className="shrink-0 mt-2 rounded-xl border border-slate-300 bg-white px-3 py-2.5">
          <div className="space-y-2">
            {candidatos.map((c) => (
              <div
                key={c.caminho}
                className="flex flex-wrap items-center gap-2 border-b border-slate-100 last:border-0 pb-2 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-slate-900 break-all">{c.nome}</span>
                    <span className="text-[10px] text-slate-500">{c.tamanho_legivel}</span>
                    {c.dias_parado > 180 && (
                      <span className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5">
                        parado há {c.dias_parado} dias
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500">{c.tipo}</div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px] border-slate-300"
                  disabled={decidindo === c.caminho}
                  onClick={() => proporDoCandidato(c)}
                >
                  Propor remoção
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {quarentena.length > 0 && (
        <div className="shrink-0 mt-3">
          <button
            onClick={() => setMostrarQuarentena((v) => !v)}
            className="text-[11px] text-slate-600 hover:text-slate-900 underline underline-offset-2"
          >
            {mostrarQuarentena ? 'Esconder' : 'Ver'} a quarentena ({quarentena.length})
          </button>

          {mostrarQuarentena && (
            <div className="mt-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5">
              <div className="text-[11px] text-slate-600 mb-2">
                Nada aqui foi apagado. Devolvo ao lugar de origem — e não sobrescrevo nada.
              </div>
              <div className="space-y-2">
                {quarentena.map((q) => (
                  <div
                    key={q.id}
                    className="flex flex-wrap items-center gap-2 bg-white rounded-lg border border-slate-200 px-2.5 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono text-slate-500">{q.id}</span>
                        <span className="text-xs font-semibold text-slate-900 break-all">
                          {q.nome}
                        </span>
                        <span className="text-[10px] text-slate-500">{q.tamanho_legivel}</span>
                        {q.expirado ? (
                          <span className="text-[10px] text-red-700 bg-red-50 border border-red-200 rounded px-1.5">
                            prazo vencido
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-500">
                            {q.dias_restantes} dias
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate" title={q.origem}>
                        volta para: {q.origem}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] border-slate-300"
                      disabled={decidindo === q.id}
                      onClick={() => restaurar(q)}
                    >
                      {decidindo === q.id ? '...' : 'Restaurar'}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {propostas.length > 0 && (
        <div className="shrink-0 mt-3 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5">
          <div className="flex items-center gap-2 mb-2">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            <span className="text-xs font-semibold text-amber-900">
              {propostas.length === 1
                ? '1 proposta esperando você'
                : `${propostas.length} propostas esperando você`}
            </span>
            <span className="text-[11px] text-amber-700">nada foi movido ainda</span>
          </div>
          <div className="space-y-2">
            {propostas.map((p) => {
              const alto = p.risco === 'alto'
              return (
                <div
                  key={p.id}
                  className="bg-white rounded-lg border border-amber-200 px-2.5 py-2 flex flex-wrap items-center gap-2"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-semibold text-slate-900 break-all">
                        {p.nome}
                      </span>
                      <span className="text-[10px] text-slate-500">{p.tamanho_legivel}</span>
                      {alto && (
                        <span className="text-[10px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded px-1.5">
                          risco alto
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 truncate" title={p.caminho}>
                      {p.motivo}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px] border-slate-300"
                    disabled={decidindo === p.id}
                    onClick={() => decidir(p.id, 'recusar')}
                  >
                    Recusar
                  </Button>
                  <Button
                    size="sm"
                    className="h-7 text-[11px] bg-slate-800 hover:bg-slate-900"
                    disabled={decidindo === p.id || alto}
                    title={alto ? 'Risco alto: não executo por aqui' : 'Move para a quarentena'}
                    onClick={() => decidir(p.id, 'aprovar')}
                  >
                    {decidindo === p.id ? '...' : 'Aprovar'}
                  </Button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto py-6 space-y-4 px-1" role="region" aria-label="Conversa">
        {mensagens.length === 0 && (
          <div className="text-center text-sm text-slate-400 pt-10">
            <Bot className="h-8 w-8 mx-auto mb-3 opacity-30" />
            <p>Pergunte alguma coisa sobre os arquivos da sua máquina.</p>
          </div>
        )}

        {mensagens.map((m) => {
          if (m.de === 'sistema') {
            return (
              <div key={m.id} className="flex justify-center">
                <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-full px-3 py-1.5">
                  {m.texto}
                </div>
              </div>
            )
          }

          const ehAgente = m.de === 'agente'
          return (
            <div
              key={m.id}
              className={`flex gap-3 max-w-3xl ${ehAgente ? 'mr-auto' : 'ml-auto flex-row-reverse'}`}
            >
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  ehAgente ? 'bg-slate-800 text-white' : 'bg-indigo-600 text-white'
                }`}
                aria-hidden="true"
              >
                {ehAgente ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
              </div>

              <div
                className={`space-y-2 rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  ehAgente
                    ? 'bg-white border border-slate-200/80 text-slate-800'
                    : 'bg-indigo-600 text-white'
                }`}
              >
                {ehAgente && m.chapeu && (
                  <Badge
                    variant="outline"
                    className="text-[10px] border-indigo-200 bg-indigo-50/60 text-indigo-700"
                  >
                    {m.chapeu}
                  </Badge>
                )}

                <div className="whitespace-pre-line">{m.texto}</div>

                {ehAgente && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-3 text-[10px] text-slate-400">
                    {typeof m.rodadas === 'number' && (
                      <span className="flex items-center gap-1">
                        <RefreshCw className="h-2.5 w-2.5" />
                        {m.rodadas} rodada{m.rodadas > 1 ? 's' : ''}
                      </span>
                    )}
                    {typeof m.segundos === 'number' && (
                      <span className="flex items-center gap-1">
                        <Clock className="h-2.5 w-2.5" />
                        {m.segundos.toFixed(1)}s
                      </span>
                    )}
                    {m.ferramentas && m.ferramentas.length > 0 && (
                      <span className="flex items-center gap-1">
                        <Wrench className="h-2.5 w-2.5" />
                        {m.ferramentas.join(', ')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          )
        })}

        {pensando && (
          <div className="flex gap-3 max-w-xl mr-auto">
            <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center shrink-0">
              <Bot className="h-4 w-4" />
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex items-center gap-2 text-xs text-slate-500">
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-slate-600" />
              <span>Lendo os arquivos e pensando...</span>
            </div>
          </div>
        )}

        <div ref={fimRef} />
      </div>

      <div className="shrink-0 pt-2 pb-3 overflow-x-auto flex gap-2 no-scrollbar">
        {EXEMPLOS.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => {
              setTexto(ex)
              areaRef.current?.focus()
            }}
            className="text-xs bg-slate-100/90 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 border border-slate-200 px-3 py-1.5 rounded-full shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {ex}
          </button>
        ))}
      </div>

      <form onSubmit={enviar} className="relative pt-1 shrink-0">
        <div className="relative rounded-2xl bg-white border border-slate-300 shadow-sm focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-100 transition-all p-2 flex items-end gap-2">
          <Textarea
            ref={areaRef}
            rows={1}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={aoTeclar}
            placeholder="Pergunte ao agente local sobre seus arquivos..."
            className="border-0 focus-visible:ring-0 shadow-none resize-none p-1.5 text-sm min-h-[40px] max-h-32 text-slate-800 placeholder:text-slate-400"
          />
          <Button
            type="submit"
            size="sm"
            disabled={!texto.trim() || pensando}
            aria-label="Enviar pergunta ao agente local"
            className="bg-slate-800 hover:bg-slate-900 text-white rounded-xl h-9 px-3 shrink-0"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </form>
    </div>
  )
}
