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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import Ajustes from '@/pages/Ajustes'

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

type ItemGrande = {
  caminho: string
  nome: string
  tamanho_legivel: string
  dias_parado: number
}

type GrupoDuplicata = {
  sha256: string
  tamanho_legivel: string
  quantidade: number
  desperdicio_legivel: string
  arquivos: string[]
}

type Varredura = {
  ok: boolean
  motivo?: string
  quando?: string
  idade_min?: number
  segundos?: number
  parou_cedo?: boolean
  arquivos_vistos?: number
  grandes?: {
    limite_mb: number
    quantidade: number
    total_legivel: string
    itens: ItemGrande[]
  }
  duplicatas?: {
    quantidade: number
    desperdicio_legivel: string
    itens: GrupoDuplicata[]
  }
  regra?: string
}

type Backup = {
  nome: string
  caminho: string
  bytes: number
  criado_em: string
}

type Previa = {
  ok?: boolean
  resumo_antes?: string
  corrigiveis?: number
  acoes?: string[]
  manuais?: { tipo: string; nome: string; ids?: string[]; quantidade: number; por_que_nao: string }[]
  erro?: string
}

type ResultadoCorrecao = {
  ok?: boolean
  nada_a_fazer?: boolean
  antes?: string
  depois?: string
  acoes?: string[]
  quantidade?: number
  backup?: string
  erro?: string
}

type Achado = {
  tipo: string
  gravidade: string
  titulo: string
  detalhe: string
  ids?: string[]
  nomes?: string[]
  acao: string
}

type Diagnostico = {
  resumo: {
    partes: number
    ligacoes: number
    delegacoes: number
    temas: number
    sugestoes: number
    problemas: number
    por_gravidade: Record<string, number>
  }
  achados: Achado[]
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
  const [diagnostico, setDiagnostico] = useState<Diagnostico | null>(null)
  const [diagnosticando, setDiagnosticando] = useState(false)
  const [corrigindo, setCorrigindo] = useState(false)
  const [varredura, setVarredura] = useState<Varredura | null>(null)
  const [varrendoAgora, setVarrendoAgora] = useState(false)
  // limite de "arquivo grande": 300 MB nao acha nada numa maquina comum
  const [limiteVarredura, setLimiteVarredura] = useState<number>(() => {
    const salvo = localStorage.getItem('maestral.varredura.limite')
    return salvo ? Number(salvo) || 300 : 300
  })
  const [correcao, setCorrecao] = useState<ResultadoCorrecao | null>(null)
  const [previa, setPrevia] = useState<Previa | null>(null)
  const [mostrarAjustes, setMostrarAjustes] = useState(false)
  const [backups, setBackups] = useState<Backup[]>([])
  const [mostrarBackups, setMostrarBackups] = useState(false)
  const [quarentena, setQuarentena] = useState<ItemQuarentena[]>([])
  const [mostrarQuarentena, setMostrarQuarentena] = useState(false)
  // Confirmacao na propria tela: dentro do app Tauri o window.confirm
  // devolve "nao" sem mostrar nada, entao o botao parecia morto.
  const [pedido, setPedido] = useState<{ texto: string; resolver: (v: boolean) => void } | null>(
    null
  )
  const confirmar = (texto: string) =>
    new Promise<boolean>((resolver) => setPedido({ texto, resolver }))
  const responder = (valor: boolean) => {
    pedido?.resolver(valor)
    setPedido(null)
  }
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

  // Duplicata: manda UMA copia extra para a quarentena. A primeira fica,
  // porque a regra do sistema e nunca perder o arquivo — quarentena guarda,
  // nao apaga.
  const proporDuplicata = async (
    caminho: string,
    g: { quantidade: number; tamanho_legivel: string; desperdicio_legivel: string }
  ) => {
    setDecidindo(caminho)
    try {
      const r = await fetch(`${AGENTE}/propor`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          caminho,
          motivo: `cópia repetida (${g.quantidade}x, ${g.tamanho_legivel}) — a original fica`,
          risco: 'baixo',
        }),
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
            texto:
              'Criei uma proposta para essa cópia. Ela aparece na lista de propostas ' +
              'acima — aprovar manda para a quarentena, e dá para restaurar depois.',
          },
        ])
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
    buscarVarredura()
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
    if (!(await confirmar(
      `Devolver "${item.nome}" para:\n\n${item.origem}\n\nSe já existe um arquivo nesse caminho, não sobrescrevo.`
    ))) return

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

  const rodarDiagnostico = async () => {
    setDiagnosticando(true)
    try {
      const r = await fetch(`${AGENTE}/diagnostico`, { signal: AbortSignal.timeout(30000) })
      const d = await r.json()
      if (d.erro) {
        setMensagens((m) => [
          ...m,
          { id: crypto.randomUUID(), de: 'sistema', texto: `Diagnóstico falhou: ${d.erro}` },
        ])
        setDiagnostico(null)
      } else {
        setDiagnostico(d)
        try {
          const rp = await fetch(`${AGENTE}/corrigir-previa`, {
            signal: AbortSignal.timeout(15000),
          })
          if (rp.ok) setPrevia(await rp.json())
        } catch {
          setPrevia(null)
        }
      }
    } catch {
      setMensagens((m) => [
        ...m,
        { id: crypto.randomUUID(), de: 'sistema', texto: 'Não consegui falar com o agente.' },
      ])
    } finally {
      setDiagnosticando(false)
    }
  }

  const buscarVarredura = async () => {
    try {
      const r = await fetch(`${AGENTE}/varredura`, { signal: AbortSignal.timeout(6000) })
      if (!r.ok) return
      const d = await r.json()
      setVarredura(d)
    } catch {
      /* agente fora do ar */
    }
  }

  const varrerAgora = async () => {
    setVarrendoAgora(true)
    try {
      const r = await fetch(`${AGENTE}/varrer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limite_mb: limiteVarredura }),
      })
      const d = await r.json()
      if (d.erro) {
        setMensagens((m) => [
          ...m,
          { id: crypto.randomUUID(), de: 'sistema', texto: `Varredura falhou: ${d.erro}` },
        ])
      } else {
        setVarredura(d)
      }
    } catch {
      setMensagens((m) => [
        ...m,
        { id: crypto.randomUUID(), de: 'sistema', texto: 'Não consegui falar com o agente.' },
      ])
    } finally {
      setVarrendoAgora(false)
    }
  }

  const removerParte = async (nome: string, ids?: string[]) => {
    const id = ids && ids.length > 0 ? ids[0] : nome
    if (!(await confirmar(
      `Remover a parte "${nome}" do cérebro?\n\n` +
        'As ligações, delegações e temas que dependem dela também saem.\n' +
        'Um backup é gravado antes, e você pode voltar por "Ver backups do cérebro".'
    ))) return

    setCorrigindo(true)
    try {
      const r = await fetch(`${AGENTE}/remover-parte`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, nome }),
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
            texto:
              `Removi "${d.removida}". Saíram junto: ${d.ligacoes_removidas} ligação(ões), ` +
              `${d.delegacoes_removidas} delegação(ões), ${d.temas_removidos} tema(s). ` +
              `Agora: ${d.depois}.`,
          },
        ])
        await rodarDiagnostico()
        buscarBackups()
      }
    } catch {
      setMensagens((m) => [
        ...m,
        { id: crypto.randomUUID(), de: 'sistema', texto: 'Não consegui falar com o agente.' },
      ])
    } finally {
      setCorrigindo(false)
    }
  }

  const buscarBackups = async () => {
    try {
      const r = await fetch(`${AGENTE}/backups`, { signal: AbortSignal.timeout(6000) })
      if (!r.ok) return
      const d = await r.json()
      setBackups(d.backups || [])
    } catch {
      /* agente fora do ar */
    }
  }

  const consertar = async () => {
    if (!(await confirmar(
      'Vou juntar as duplicatas do seu cérebro.\n\n' +
        '• partes repetidas: a de mais vínculos fica, as outras somem com os vínculos preservados\n' +
        '• ligações repetidas: fica uma de cada par\n' +
        '• temas repetidos: ficam juntos, somando as sessões\n' +
        '• sugestões repetidas: ficam recusadas\n\n' +
        'Um backup é gravado antes. O app precisa estar FECHADO em outra janela? Não — ele grava ao sair.\n\n' +
        'Confirma?'
    ))) return

    setCorrigindo(true)
    try {
      const r = await fetch(`${AGENTE}/corrigir`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const d: ResultadoCorrecao = await r.json()
      if (d.erro) {
        setMensagens((m) => [
          ...m,
          { id: crypto.randomUUID(), de: 'sistema', texto: `Não consegui consertar: ${d.erro}` },
        ])
      } else {
        setCorrecao(d)
        await rodarDiagnostico()
        buscarBackups()
      }
    } catch {
      setMensagens((m) => [
        ...m,
        { id: crypto.randomUUID(), de: 'sistema', texto: 'Não consegui falar com o agente.' },
      ])
    } finally {
      setCorrigindo(false)
    }
  }

  const restaurarBackup = async (b: Backup) => {
    if (!(await confirmar(
      `Voltar o cérebro para como estava em ${b.criado_em}?\n\n` +
        'Tudo que você fez depois disso será desfeito.\n' +
        'O estado atual é salvo antes, então dá para desfazer.'
    ))) return

    setCorrigindo(true)
    try {
      const r = await fetch(`${AGENTE}/restaurar-backup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: b.nome }),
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
            texto: `Cérebro voltou ao estado de ${b.criado_em}. Agora: ${d.depois}.`,
          },
        ])
        await rodarDiagnostico()
        buscarBackups()
      }
    } catch {
      setMensagens((m) => [
        ...m,
        { id: crypto.randomUUID(), de: 'sistema', texto: 'Não consegui falar com o agente.' },
      ])
    } finally {
      setCorrigindo(false)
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

      <div className="shrink-0 mt-3 flex items-center gap-2 flex-wrap">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-[11px] border-slate-300"
          disabled={diagnosticando}
          onClick={rodarDiagnostico}
        >
          {diagnosticando ? 'Verificando...' : 'Diagnóstico do cérebro'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-[11px] border-slate-300"
          disabled={varrendo}
          onClick={varrer}
        >
          {varrendo ? 'Varrendo...' : `Ver arquivos acima de ${limiteMb} MB em Downloads`}
        </Button>
        <Button
          size="sm"
          variant={mostrarAjustes ? 'default' : 'outline'}
          className={`h-7 text-[11px] ${
            mostrarAjustes
              ? 'bg-slate-800 hover:bg-slate-900 text-white'
              : 'border-slate-300'
          }`}
          onClick={() => setMostrarAjustes((v) => !v)}
        >
          {mostrarAjustes ? 'Fechar ajustes' : 'Ajustes da máquina'}
        </Button>
        {candidatos.length > 0 && (
          <span className="text-[11px] text-slate-500">
            {candidatos.length} acima de {limiteMb} MB — escolha o que pode sair
          </span>
        )}
      </div>

      {mostrarAjustes && (
        <div className="shrink-0 mt-3 rounded-xl border border-slate-300 bg-slate-50/70 overflow-y-auto max-h-[70vh]">
          <Ajustes embutido />
        </div>
      )}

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

      {varredura && varredura.ok && (
        <div className="shrink-0 mt-3 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="text-xs font-semibold text-sky-900">
              A máquina se examinou
              {varredura.idade_min !== undefined && (
                <span className="font-normal text-sky-700">
                  {' '}
                  — {varredura.idade_min < 60
                    ? `há ${varredura.idade_min} min`
                    : `há ${Math.round(varredura.idade_min / 60)} h`}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[10px] text-sky-700" htmlFor="limite-varredura">
                grande acima de
              </label>
              <select
                id="limite-varredura"
                value={limiteVarredura}
                onChange={(e) => {
                  const v = Number(e.target.value)
                  setLimiteVarredura(v)
                  localStorage.setItem('maestral.varredura.limite', String(v))
                }}
                className="text-[10px] bg-white border border-sky-300 rounded px-1 py-0.5 text-sky-900"
              >
                {[10, 50, 100, 300].map((v) => (
                  <option key={v} value={v}>
                    {v} MB
                  </option>
                ))}
              </select>
              <button
                onClick={varrerAgora}
                disabled={varrendoAgora}
                className="text-[11px] text-sky-700 hover:text-sky-900 underline underline-offset-2 disabled:opacity-50"
              >
                {varrendoAgora ? 'varrendo...' : 'varrer agora'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {/* arquivos grandes */}
            <div className="bg-white rounded-lg border border-sky-200 px-2.5 py-2">
              <div className="text-[10px] text-slate-500">
                acima de {varredura.grandes?.limite_mb ?? limiteVarredura} MB
              </div>
              {(varredura.grandes?.quantidade ?? 0) === 0 ? (
                <div className="text-[11px] text-slate-500 mt-0.5">nenhum</div>
              ) : (
                <>
                  <div className="text-sm font-semibold text-slate-900">
                    {varredura.grandes?.quantidade}
                    <span className="text-[11px] font-normal text-slate-500 ml-1">
                      {varredura.grandes?.total_legivel}
                    </span>
                  </div>
                  {varredura.grandes?.itens?.slice(0, 3).map((g) => (
                    <div
                      key={g.caminho}
                      className="text-[10px] text-slate-600 truncate"
                      title={g.caminho}
                    >
                      {g.nome} · {g.tamanho_legivel}
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* duplicatas */}
            <div className="bg-white rounded-lg border border-sky-200 px-2.5 py-2">
              <div className="text-[10px] text-slate-500">repetidos</div>
              {(varredura.duplicatas?.quantidade ?? 0) === 0 ? (
                <div className="text-[11px] text-slate-500 mt-0.5">nenhum</div>
              ) : (
                <>
                  <div className="text-sm font-semibold text-slate-900">
                    {varredura.duplicatas?.quantidade}
                    <span className="text-[11px] font-normal text-slate-500 ml-1">
                      {varredura.duplicatas?.desperdicio_legivel}
                    </span>
                  </div>
                  {varredura.duplicatas?.itens?.slice(0, 3).map((g) => {
                    const nome = (g.arquivos?.[0] || '').split('/').pop()
                    // manda para a quarentena as copias EXTRAS, preservando a
                    // primeira: apagar todas perderia o arquivo de vez.
                    const extras = (g.arquivos || []).slice(1)
                    return (
                      <div key={g.sha256} className="mt-1">
                        <div
                          className="text-[10px] text-slate-600 truncate"
                          title={g.arquivos?.join('\n')}
                        >
                          {nome} · {g.quantidade}×
                        </div>
                        {extras.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {extras.slice(0, 2).map((caminho) => (
                              <button
                                key={caminho}
                                disabled={decidindo === caminho}
                                onClick={() => proporDuplicata(caminho, g)}
                                className="text-[10px] text-sky-700 hover:text-sky-900 underline underline-offset-2 disabled:opacity-50"
                                title={`Mandar para a quarentena:\n${caminho}`}
                              >
                                {decidindo === caminho
                                  ? 'mandando...'
                                  : `quarentena: ${caminho
                                      .replace(/^\/Users\/[^/]+\//, '~/')
                                      .split('/')
                                      .slice(1, -1)
                                      .join('/') || 'raiz'}`}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </>
              )}
            </div>
          </div>

          <div className="text-[10px] text-sky-700 mt-1.5">
            {varredura.regra}
            {varredura.parou_cedo && ' (parou no teto de tempo — resultado parcial)'}
          </div>
        </div>
      )}

      {diagnostico && (
        <div className="shrink-0 mt-3 rounded-xl border border-slate-300 bg-white px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="text-xs font-semibold text-slate-900">
              {diagnostico.resumo.problemas === 0
                ? 'Nada duplicado — o cérebro está limpo'
                : `${diagnostico.resumo.problemas} problema(s) encontrado(s)`}
            </div>
            <button
              onClick={() => setDiagnostico(null)}
              className="text-[11px] text-slate-500 hover:text-slate-900"
            >
              fechar
            </button>
          </div>

          <div className="text-[11px] text-slate-600 mb-2">
            {diagnostico.resumo.partes} partes · {diagnostico.resumo.ligacoes} ligações ·{' '}
            {diagnostico.resumo.delegacoes} delegações · {diagnostico.resumo.temas} temas ·{' '}
            {diagnostico.resumo.sugestoes} sugestões
          </div>

          {diagnostico.achados.length > 0 && (
            <div className="space-y-2">
              {diagnostico.achados.map((a, i) => {
                const alta = a.gravidade === 'alta'
                const media = a.gravidade === 'media'
                return (
                  <div
                    key={`${a.tipo}-${i}`}
                    className={`rounded-lg border px-2.5 py-2 ${
                      alta
                        ? 'border-red-200 bg-red-50/60'
                        : media
                          ? 'border-amber-200 bg-amber-50/60'
                          : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-900 break-words">
                      {a.titulo}
                    </div>
                    <div className="text-[11px] text-slate-600">{a.detalhe}</div>
                    {a.nomes && a.nomes.length > 0 && (
                      <div className="text-[10px] text-slate-500 mt-1">
                        {a.nomes.join(' · ')}
                      </div>
                    )}
                    <div className="text-[10px] text-slate-500 mt-1 italic">{a.acao}</div>
                  </div>
                )
              })}
            </div>
          )}

          {previa && previa.manuais && previa.manuais.length > 0 && (
            <div className="mt-2 pt-2 border-t border-slate-200">
              <div className="text-[11px] text-slate-700 mb-1.5">
                Estas o motor criou sozinho. Não removo por conta própria — você decide:
              </div>
              <div className="space-y-1.5">
                {previa.manuais.map((m) => (
                  <div
                    key={m.nome}
                    className="flex flex-wrap items-center gap-2 bg-white rounded-lg border border-slate-200 px-2.5 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 break-words">
                        {m.nome}
                        {m.quantidade > 1 && (
                          <span className="text-[10px] font-normal text-slate-500">
                            {' '}
                            ({m.quantidade}×)
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        pode ser útil — removê-la leva junto as ligações dela
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] border-slate-300"
                      disabled={corrigindo}
                      onClick={() => removerParte(m.nome, m.ids)}
                    >
                      Remover
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {previa && (previa.corrigiveis ?? 0) > 0 ? (
            <div className="mt-2 pt-2 border-t border-slate-200">
              <Button
                size="sm"
                className="h-7 text-[11px] bg-slate-800 hover:bg-slate-900"
                disabled={corrigindo}
                onClick={consertar}
              >
                {corrigindo
                  ? 'Consertando...'
                  : `Consertar ${previa.corrigiveis} sozinho`}
              </Button>
              <div className="text-[10px] text-slate-500 mt-1">
                Faz uma cópia do cérebro antes de mexer. Feche o app (⌘Q) antes de
                clicar — senão a gravação do app vence e a correção some.
              </div>
            </div>
          ) : null}

          {previa &&
            (previa.corrigiveis ?? 0) === 0 &&
            (previa.manuais?.length ?? 0) > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-200 text-[11px] text-slate-600">
                Estes {previa.manuais?.length} casos são decisão sua, e só sua: eu não
                escolho por você o que apagar. Use os botões acima.
              </div>
            )}
        </div>
      )}

      {correcao && (
        <div className="shrink-0 mt-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-emerald-900">
              {correcao.nada_a_fazer
                ? 'Nada a consertar — já estava limpo'
                : `${correcao.quantidade} correção(ões) feita(s)`}
            </div>
            <button
              onClick={() => setCorrecao(null)}
              className="text-[11px] text-emerald-700 hover:text-emerald-900"
            >
              fechar
            </button>
          </div>
          {correcao.antes && correcao.depois && correcao.antes !== correcao.depois && (
            <div className="text-[11px] text-emerald-800 mt-1">
              Antes: {correcao.antes}
              <br />
              Agora: {correcao.depois}
            </div>
          )}
          {correcao.acoes && correcao.acoes.length > 0 && (
            <ul className="text-[10px] text-emerald-800 mt-1.5 space-y-0.5">
              {correcao.acoes.slice(0, 8).map((a, i) => (
                <li key={i}>· {a}</li>
              ))}
              {correcao.acoes.length > 8 && (
                <li className="italic">e mais {correcao.acoes.length - 8}...</li>
              )}
            </ul>
          )}
          {correcao.backup && (
            <div className="text-[10px] text-emerald-700 mt-1.5 break-all">
              backup: {correcao.backup}
            </div>
          )}
          <div className="text-[10px] text-emerald-700 mt-1.5">
            Feche e abra o app (⌘Q) para o mapa mostrar o resultado.
          </div>
        </div>
      )}

      <div className="shrink-0 mt-3">
        <button
          onClick={() => {
            setMostrarBackups((v) => !v)
            if (!mostrarBackups) buscarBackups()
          }}
          className="text-[11px] text-slate-600 hover:text-slate-900 underline underline-offset-2"
        >
          {mostrarBackups ? 'Esconder' : 'Ver'} backups do cérebro ({backups.length})
        </button>

        {mostrarBackups && (
          <div className="mt-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5">
            {backups.length === 0 ? (
              <div className="text-[11px] text-slate-500">
                Nenhum backup ainda. O primeiro é criado quando você usar "Consertar".
              </div>
            ) : (
              <div className="space-y-2">
                {backups.map((b) => (
                  <div
                    key={b.nome}
                    className="flex flex-wrap items-center gap-2 bg-white rounded-lg border border-slate-200 px-2.5 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900">{b.criado_em}</div>
                      <div className="text-[10px] text-slate-500 truncate" title={b.caminho}>
                        {(b.bytes / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] border-slate-300"
                      disabled={corrigindo}
                      onClick={() => restaurarBackup(b)}
                    >
                      Voltar para este
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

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

      {/* Confirmacao na propria tela. O window.confirm nao abre dentro do
          app Tauri, e o botao parecia nao fazer nada. */}
      <Dialog open={pedido !== null} onOpenChange={(aberto) => !aberto && responder(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Confirmar</DialogTitle>
            <DialogDescription className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
              {pedido?.texto}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" onClick={() => responder(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              className="bg-slate-800 hover:bg-slate-900 text-white"
              onClick={() => responder(true)}
            >
              Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
