import { useState, useEffect } from 'react'
import {
  Settings as SettingsIcon,
  GitCommit,
  Sparkles,
  HardDrive,
  RefreshCw,
  Check,
  AlertTriangle,
  BookOpen,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const AGENTE = 'http://127.0.0.1:8091'

type CommitEstado = {
  instalado: boolean
  intervalo: string | null
  descricao: string
  rodando?: boolean
}

type ExternoEstado = {
  ativo: boolean
  provedor: string
  modelo: string
  chave_configurada: boolean
  consultas_hoje: number
  limite_dia: number
  aviso: string
}

type BaseEstado = {
  ok?: boolean
  pasta?: string
  total_documentos?: number
  total_trechos?: number
}

type VarreduraEstado = {
  limite_mb: number
  opcoes: number[]
  ultima: string | null
}

type Resumo = {
  commit: CommitEstado
  externo: ExternoEstado
  varredura: VarreduraEstado
  base?: BaseEstado
}

const INTERVALOS: { valor: string; rotulo: string; nota?: string }[] = [
  { valor: '1h', rotulo: '1 hora', nota: '24 commits/dia' },
  { valor: '2h', rotulo: '2 horas' },
  { valor: '4h', rotulo: '4 horas' },
  { valor: '6h', rotulo: '6 horas' },
  { valor: '12h', rotulo: '12 horas' },
  { valor: 'diario', rotulo: 'Uma vez por dia' },
  { valor: 'desligar', rotulo: 'Desligar' },
]

const PROVEDORES = [
  { id: 'claude', nome: 'Claude', empresa: 'Anthropic' },
  { id: 'openai', nome: 'ChatGPT', empresa: 'OpenAI' },
  { id: 'gemini', nome: 'Gemini', empresa: 'Google' },
]

type Props = {
  /** true quando o painel esta dentro da aba Arquivos, nao numa pagina propria */
  embutido?: boolean
}

export default function Ajustes({ embutido = false }: Props) {
  const [resumo, setResumo] = useState<Resumo | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState<string | null>(null)
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)

  // chave do nível 3: nunca vem do servidor, só vai
  const [provedorEscolhido, setProvedorEscolhido] = useState('claude')
  const [chave, setChave] = useState('')
  const [pastaBase, setPastaBase] = useState('')

  useEffect(() => {
    document.title = 'Ajustes | maestral'
  }, [])

  const carregar = async () => {
    setCarregando(true)
    try {
      const r = await fetch(`${AGENTE}/ajustes`, { signal: AbortSignal.timeout(8000) })
      if (!r.ok) throw new Error('resposta ruim')
      setResumo(await r.json())
    } catch {
      setResumo(null)
    } finally {
      setCarregando(false)
    }
  }

  useEffect(() => {
    carregar()
  }, [])

  const chamar = async (corpo: Record<string, unknown>, chaveSalvando: string) => {
    setSalvando(chaveSalvando)
    setAviso(null)
    try {
      const r = await fetch(`${AGENTE}/ajustes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
        signal: AbortSignal.timeout(60000),
      })
      const d = await r.json()
      if (d.erro) {
        setAviso({ tipo: 'erro', texto: d.erro })
      } else if (d.aviso) {
        setAviso({ tipo: 'erro', texto: d.aviso })
      } else {
        setAviso({ tipo: 'ok', texto: 'Salvo.' })
      }
      await carregar()
      return d
    } catch {
      setAviso({ tipo: 'erro', texto: 'Não consegui falar com o agente.' })
      return null
    } finally {
      setSalvando(null)
    }
  }

  const definirIntervalo = (intervalo: string) =>
    chamar({ acao: 'commit-intervalo', intervalo }, `intervalo-${intervalo}`)

  const salvarChave = async () => {
    if (!chave.trim()) {
      setAviso({ tipo: 'erro', texto: 'Cole a chave antes de salvar.' })
      return
    }
    const d = await chamar(
      { acao: 'externo-chave', chave: chave.trim(), provedor: provedorEscolhido },
      'chave'
    )
    if (d?.ok) {
      setChave('')
      setAviso({ tipo: 'ok', texto: 'Chave salva. Use "Testar" para confirmar.' })
    }
  }

  const testarChave = async () => {
    setSalvando('testar')
    setAviso(null)
    try {
      const r = await fetch(`${AGENTE}/ajustes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ acao: 'externo-testar' }),
        signal: AbortSignal.timeout(95000),
      })
      const d = await r.json()
      if (d.ok) {
        setAviso({ tipo: 'ok', texto: `A chave funciona (${d.provedor}).` })
      } else {
        setAviso({ tipo: 'erro', texto: d.motivo || d.erro || 'A chave não respondeu.' })
      }
    } catch {
      setAviso({ tipo: 'erro', texto: 'Não consegui falar com o agente.' })
    } finally {
      setSalvando(null)
    }
  }

  if (carregando) {
    return (
      <div className={embutido ? 'py-6 flex justify-center' : 'flex-1 flex items-center justify-center'}>
        <RefreshCw className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    )
  }

  if (!resumo) {
    return (
      <div className={embutido ? 'w-full px-3 py-4' : 'max-w-3xl mx-auto px-4 py-8 w-full'}>
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="py-6 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-amber-900">O agente local não respondeu</p>
              <p className="text-xs text-amber-800 mt-1">
                Os ajustes ficam no agente (127.0.0.1:8091). Suba ele e esta página funciona.
              </p>
              <code className="block mt-2 text-[11px] bg-white/70 rounded px-2 py-1 text-amber-900">
                launchctl kickstart -k gui/$(id -u)/br.com.maestral.agente
              </code>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div
      className={
        embutido
          ? 'w-full px-3 py-3 space-y-3'
          : 'max-w-3xl mx-auto px-4 sm:px-6 py-8 w-full space-y-5'
      }
    >
      {embutido ? (
        <div className="text-[11px] text-slate-500">
          O que antes era comando no Terminal, agora é botão aqui.
        </div>
      ) : (
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <SettingsIcon className="h-6 w-6 text-indigo-600" aria-hidden="true" />
            Ajustes
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            O que antes era comando no Terminal, agora é botão aqui.
          </p>
        </div>
      )}

      {aviso && (
        <div
          className={`rounded-lg px-3 py-2 text-xs flex items-start gap-2 ${
            aviso.tipo === 'ok'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}
        >
          {aviso.tipo === 'ok' ? (
            <Check className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 mt-0.5 shrink-0" />
          )}
          <span className="break-words">{aviso.texto}</span>
        </div>
      )}

      {/* ---------------------------------------------------------------- */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <GitCommit className="h-4 w-4 text-slate-700" aria-hidden="true" />
            Salvar no GitHub
          </CardTitle>
          <CardDescription className="text-xs">
            De quanto em quanto tempo o trabalho vai para o repositório. Sem mudança, ele não
            commita.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Agora:</span>
            <Badge variant="outline" className="text-[11px] border-slate-300">
              {resumo.commit.descricao}
            </Badge>
            {resumo.commit.rodando ? (
              <Badge className="text-[10px] bg-emerald-600 text-white">no ar</Badge>
            ) : (
              resumo.commit.instalado && (
                <Badge className="text-[10px] bg-slate-400 text-white">parado</Badge>
              )
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {INTERVALOS.map((i) => (
              <Button
                key={i.valor}
                size="sm"
                variant={resumo.commit.intervalo === i.valor ? 'default' : 'outline'}
                className={`h-8 text-[11px] ${
                  resumo.commit.intervalo === i.valor
                    ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                    : 'border-slate-300'
                }`}
                disabled={salvando !== null}
                onClick={() => definirIntervalo(i.valor)}
                title={i.nota ? `${i.rotulo} — ${i.nota}` : i.rotulo}
              >
                {salvando === `intervalo-${i.valor}` ? '...' : i.rotulo}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-[11px] border-slate-300"
              disabled={salvando !== null}
              onClick={() => chamar({ acao: 'commit-previa' }, 'previa')}
            >
              {salvando === 'previa' ? 'vendo...' : 'Ver o que mudaria'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-[11px] border-slate-300"
              disabled={salvando !== null}
              onClick={() => chamar({ acao: 'commit-agora' }, 'agora')}
            >
              {salvando === 'agora' ? 'salvando...' : 'Salvar agora'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ---------------------------------------------------------------- */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-violet-600" aria-hidden="true" />
            IA de fora (nível 3)
          </CardTitle>
          <CardDescription className="text-xs">
            A base local é sempre consultada primeiro. Isto só entra quando ela não cobre — e
            custa crédito.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2 text-xs flex-wrap">
            <span className="text-slate-500">Situação:</span>
            <Badge
              className={`text-[11px] ${
                resumo.externo.ativo ? 'bg-violet-600 text-white' : 'bg-slate-400 text-white'
              }`}
            >
              {resumo.externo.ativo ? 'ligado' : 'desligado'}
            </Badge>
            <span className="text-slate-500">·</span>
            <span className="text-slate-600">
              {resumo.externo.provedor} ({resumo.externo.modelo})
            </span>
            <Badge
              variant="outline"
              className={`text-[10px] ${
                resumo.externo.chave_configurada
                  ? 'border-emerald-300 text-emerald-700'
                  : 'border-amber-300 text-amber-700'
              }`}
            >
              {resumo.externo.chave_configurada ? 'chave ok' : 'falta chave'}
            </Badge>
          </div>

          <p className="text-[11px] text-slate-500">
            {resumo.externo.consultas_hoje} de {resumo.externo.limite_dia} consultas hoje ·{' '}
            {resumo.externo.aviso}
          </p>

          <div className="space-y-1.5">
            <Label className="text-[11px] text-slate-600">Provedor</Label>
            <div className="flex flex-wrap gap-1.5">
              {PROVEDORES.map((p) => (
                <Button
                  key={p.id}
                  size="sm"
                  variant={resumo.externo.provedor === p.id ? 'default' : 'outline'}
                  className={`h-8 text-[11px] ${
                    resumo.externo.provedor === p.id
                      ? 'bg-violet-600 hover:bg-violet-700 text-white'
                      : 'border-slate-300'
                  }`}
                  disabled={salvando !== null}
                  onClick={() =>
                    chamar(
                      { acao: 'externo-ativar', ativo: resumo.externo.ativo, provedor: p.id },
                      `prov-${p.id}`
                    )
                  }
                >
                  {p.nome}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="chave-api" className="text-[11px] text-slate-600">
              Chave da API
            </Label>
            <div className="flex gap-2">
              <Input
                id="chave-api"
                type="password"
                value={chave}
                onChange={(e) => setChave(e.target.value)}
                placeholder="cole a chave aqui"
                className="h-8 text-xs"
                autoComplete="off"
              />
              <Button
                size="sm"
                className="h-8 text-[11px] bg-violet-600 hover:bg-violet-700 text-white shrink-0"
                disabled={salvando !== null || !chave.trim()}
                onClick={salvarChave}
              >
                {salvando === 'chave' ? '...' : 'Salvar'}
              </Button>
            </div>
            <p className="text-[10px] text-slate-400">
              Vai direto para o arquivo de chaves na sua máquina. Não fica no app, não volta para
              a tela, não entra no GitHub.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-[11px] border-slate-300"
              disabled={salvando !== null || !resumo.externo.chave_configurada}
              onClick={testarChave}
            >
              {salvando === 'testar' ? 'testando...' : 'Testar a chave'}
            </Button>
            <Button
              size="sm"
              variant={resumo.externo.ativo ? 'outline' : 'default'}
              className={`h-8 text-[11px] ${
                resumo.externo.ativo
                  ? 'border-slate-300'
                  : 'bg-violet-600 hover:bg-violet-700 text-white'
              }`}
              disabled={salvando !== null || !resumo.externo.chave_configurada}
              onClick={() =>
                chamar({ acao: 'externo-ativar', ativo: !resumo.externo.ativo }, 'ativar')
              }
            >
              {resumo.externo.ativo ? 'Desligar' : 'Ligar nível 3'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* ---------------------------------------------------------------- */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpen className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Onde fica o material que ele estuda
          </CardTitle>
          <CardDescription className="text-xs">
            A pasta com seus manuais, leis e documentos. Ele lê daqui — não escreve nem
            apaga nada.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-2">
            <code className="text-[11px] text-slate-800 break-all block">
              {resumo.base?.pasta || 'não configurada'}
            </code>
            <p className="text-[10px] text-slate-500 mt-1">
              {resumo.base?.total_documentos
                ? `${resumo.base.total_documentos} documento(s) indexado(s) · ${resumo.base.total_trechos} trecho(s)`
                : 'nada indexado ainda'}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pasta-base" className="text-[11px] text-slate-600">
              Mudar de pasta
            </Label>
            <div className="flex gap-2">
              <Input
                id="pasta-base"
                value={pastaBase}
                onChange={(e) => setPastaBase(e.target.value)}
                placeholder="~/Documentos/maestral-base"
                className="h-8 text-xs"
                autoComplete="off"
              />
              <Button
                size="sm"
                className="h-8 text-[11px] bg-emerald-600 hover:bg-emerald-700 text-white shrink-0"
                disabled={salvando !== null || !pastaBase.trim()}
                onClick={async () => {
                  // muda o caminho E reindexa, senao o indice continua
                  // apontando para os arquivos do lugar antigo
                  const d = await chamar(
                    { acao: 'base-pasta', pasta: pastaBase.trim() },
                    'pasta'
                  )
                  if (d?.ok) {
                    const n = d.indexou?.indexados ?? 0
                    setAviso({
                      tipo: 'ok',
                      texto: `Pasta alterada e ${n} arquivo(s) indexado(s).`,
                    })
                    setPastaBase('')
                  }
                }}
              >
                {salvando === 'pasta' ? '...' : 'Mudar'}
              </Button>
            </div>
            <p className="text-[10px] text-slate-400">
              Mover os arquivos para a pasta nova é com você — eu não movo nada. Depois de
              mudar, confira se os documentos aparecem acima.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* ---------------------------------------------------------------- */}
      <Card className="border-slate-200 bg-white">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <HardDrive className="h-4 w-4 text-sky-600" aria-hidden="true" />
            Varredura da máquina
          </CardTitle>
          <CardDescription className="text-xs">
            A partir de que tamanho um arquivo conta como grande, no bloco da aba Arquivos.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {resumo.varredura.opcoes.map((mb) => (
              <Button
                key={mb}
                size="sm"
                variant={resumo.varredura.limite_mb === mb ? 'default' : 'outline'}
                className={`h-8 text-[11px] ${
                  resumo.varredura.limite_mb === mb
                    ? 'bg-sky-600 hover:bg-sky-700 text-white'
                    : 'border-slate-300'
                }`}
                disabled={salvando !== null}
                onClick={async () => {
                  // grava no SERVIDOR, nao no navegador: a escolha tem que
                  // valer para a varredura agendada, que roda sem esta aba
                  // aberta (4h30 e 13h30).
                  localStorage.setItem('maestral.varredura.limite', String(mb))
                  const d = await chamar(
                    { acao: 'varredura-limite', limite_mb: mb },
                    `lim-${mb}`
                  )
                  if (d?.ok) {
                    setAviso({
                      tipo: 'ok',
                      texto: `Limite em ${mb} MB. Vale na próxima varredura.`,
                    })
                  }
                }}
              >
                {mb} MB
              </Button>
            ))}
          </div>
          <p className="text-[10px] text-slate-400">
            {resumo.varredura.ultima
              ? `Última varredura: ${resumo.varredura.ultima}`
              : 'Nenhuma varredura ainda.'}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
