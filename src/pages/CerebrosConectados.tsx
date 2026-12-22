import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Network,
  Link2,
  Unlink,
  Download,
  Upload,
  ArrowLeftRight,
  Trash2,
  Bot,
  Eye,
  X,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { ACTIVE_BRAIN_ID } from '@/context/brainNetwork'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const KIND_CONFIG: Record<string, { label: string; className: string }> = {
  companheiro: {
    label: 'Companheiro',
    className: 'bg-violet-950/50 text-violet-300 border border-violet-800/60',
  },
  importado: {
    label: 'Importado',
    className: 'bg-sky-950/50 text-sky-300 border border-sky-800/60',
  },
}

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })

export default function CerebrosConectados() {
  const {
    linkedBrains,
    bridges,
    activeBrainId,
    activeBrainName,
    modules,
    pairCompanionBrain,
    importBrainFromFile,
    exportActiveBrain,
    unpairBrain,
    setActiveBrain,
    addBridge,
    removeBridge,
  } = useBrain()

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [bridgeBrainId, setBridgeBrainId] = useState('')
  const [bridgeFromModule, setBridgeFromModule] = useState('')
  const [bridgeToModule, setBridgeToModule] = useState('')
  const [bridgePurpose, setBridgePurpose] = useState('')
  // cerebro aberto no detalhe (clique no cartao)
  const [aberto, setAberto] = useState<string | null>(null)
  const cerebroAberto = linkedBrains.find((b) => b.id === aberto) || null

  const targetBrain = linkedBrains.find((b) => b.id === bridgeBrainId)
  const targetModules = targetBrain?.state.modules ?? []

  const moduleName = (id: string) => modules.find((m) => m.id === id)?.name || 'Parte'

  const canCreateBridge = Boolean(bridgeBrainId && bridgeFromModule && bridgeToModule)

  const handleCreateBridge = () => {
    if (!canCreateBridge) return
    addBridge(
      bridgeBrainId,
      bridgeFromModule,
      bridgeToModule,
      bridgePurpose.trim() || 'Troca de contexto entre cérebros',
    )
    setBridgePurpose('')
  }

  const summary = useMemo(
    () => ({
      pareados: linkedBrains.length,
      pontes: bridges.length,
    }),
    [linkedBrains.length, bridges.length],
  )

  return (
    <div className="flex-1 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <Network className="h-6 w-6 text-indigo-600" aria-hidden="true" />
              Cérebros Conectados
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Pareie outro cérebro digital, alterne o cérebro ativo e crie pontes entre eles — tudo
              local, no seu navegador.
            </p>
          </div>
          <Badge variant="outline" className="bg-slate-900 text-white border-slate-900">
            Ativo: {activeBrainName}
          </Badge>
        </div>

        {/* Resumo */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Cérebros pareados', value: summary.pareados },
            { label: 'Pontes ativas', value: summary.pontes },
          ].map((stat) => (
            <Card key={stat.label} className="border-slate-200 bg-white shadow-xs">
              <CardContent className="pt-6">
                <span className="text-2xl font-bold text-slate-900">{stat.value}</span>
                <p className="text-xs text-slate-500 mt-1">{stat.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Parear / importar / exportar */}
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Bot className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              Adicionar cérebro
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Pareie o cérebro de exemplo ou importe um .json de outro cérebro.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button onClick={pairCompanionBrain} className="gap-2">
              <Bot className="h-4 w-4" aria-hidden="true" />
              Parear Cérebro Companheiro
            </Button>
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Importar cérebro (.json)
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              aria-label="Importar arquivo de cérebro em JSON"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) void importBrainFromFile(file)
                e.target.value = ''
              }}
            />
            <Button variant="outline" className="gap-2" onClick={exportActiveBrain}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Exportar cérebro ativo
            </Button>
          </CardContent>
        </Card>

        {/* Lista de cérebros pareados */}
        {linkedBrains.length === 0 ? (
          <Card className="border-dashed bg-white/60">
            <CardContent className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700">Nenhum cérebro pareado.</p>
              <p className="text-xs text-slate-500 mt-1">
                Pareie o Cérebro Companheiro para começar a treinar e expandir seu cérebro
                principal.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {linkedBrains.map((brain) => (
              <Card
                key={brain.id}
                className="border-slate-200 bg-white shadow-xs cursor-pointer hover:border-indigo-300 hover:shadow-sm transition-all"
                onClick={() => setAberto(brain.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setAberto(brain.id)
                  }
                }}
                aria-label={`Ver o cérebro ${brain.name}`}
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <CardTitle className="text-base font-semibold text-slate-900 leading-snug">
                      {brain.name}
                    </CardTitle>
                    <Badge className={KIND_CONFIG[brain.kind]?.className} variant="outline">
                      {KIND_CONFIG[brain.kind]?.label ?? brain.kind}
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    {brain.state.modules.length} partes • {formatDate(brain.pairedAt)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-slate-600">{brain.description}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={(e) => {
                        e.stopPropagation()
                        setAberto(brain.id)
                      }}
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                      Ver o cérebro
                    </Button>
                    <Button
                      size="sm"
                      variant={activeBrainId === brain.id ? 'secondary' : 'outline'}
                      className="gap-1.5"
                      onClick={(e) => {
                        e.stopPropagation()
                        setActiveBrain(brain.id)
                      }}
                      disabled={activeBrainId === brain.id}
                    >
                      <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                      {activeBrainId === brain.id ? 'Cérebro ativo' : 'Tornar ativo'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="gap-1.5 text-red-500 hover:text-red-600 hover:bg-red-50"
                      onClick={(e) => {
                        e.stopPropagation()
                        unpairBrain(brain.id)
                      }}
                    >
                      <Unlink className="h-4 w-4" aria-hidden="true" />
                      Desfazer pareamento
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Nova ponte */}
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <Link2 className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              Criar ponte
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Ligue uma parte daqui a uma parte do outro cérebro.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {linkedBrains.length === 0 ? (
              <p className="text-xs text-slate-600">
                Pareie um cérebro primeiro para liberar a criação de pontes.
              </p>
            ) : (
              <form
                className="grid gap-4 md:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  handleCreateBridge()
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="ponte-cerebro">Cérebro de destino</Label>
                  <Select value={bridgeBrainId} onValueChange={setBridgeBrainId}>
                    <SelectTrigger id="ponte-cerebro">
                      <SelectValue placeholder="Escolha o cérebro" />
                    </SelectTrigger>
                    <SelectContent>
                      {linkedBrains.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ponte-origem">Parte no cérebro ativo</Label>
                  <Select value={bridgeFromModule} onValueChange={setBridgeFromModule}>
                    <SelectTrigger id="ponte-origem">
                      <SelectValue placeholder="Escolha a parte" />
                    </SelectTrigger>
                    <SelectContent>
                      {modules.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ponte-destino">Parte no destino</Label>
                  <Select
                    value={bridgeToModule}
                    onValueChange={setBridgeToModule}
                    disabled={!targetBrain}
                  >
                    <SelectTrigger id="ponte-destino">
                      <SelectValue
                        placeholder={targetBrain ? 'Escolha a parte' : 'Escolha o cérebro antes'}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {targetModules.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ponte-rotulo">Propósito da ponte</Label>
                  <Input
                    id="ponte-rotulo"
                    value={bridgePurpose}
                    onChange={(e) => setBridgePurpose(e.target.value)}
                    placeholder="Ex.: Ensaio de temas com o companheiro"
                  />
                </div>
                <div className="md:col-span-2 flex justify-end">
                  <Button type="submit" disabled={!canCreateBridge} className="gap-2">
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                    Criar ponte
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Pontes existentes */}
        {bridges.length > 0 ? (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-700">
              Pontes ativas ({bridges.length})
            </h2>
            {bridges.map((bridge) => {
              const target = linkedBrains.find((b) => b.id === bridge.toBrainId)
              return (
                <Card key={bridge.id} className="border-slate-200 bg-white shadow-xs">
                  <CardContent className="py-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm text-slate-700">
                      <Link2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                      <span className="font-medium">{moduleName(bridge.fromModuleId)}</span>
                      <span className="text-slate-500">↔</span>
                      <span className="font-medium">
                        {target?.name || 'Cérebro removido'} ·{' '}
                        {target?.state.modules.find((m) => m.id === bridge.toModuleId)?.name ||
                          'Parte'}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant="outline" className="text-xs">
                        {bridge.purpose}
                      </Badge>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-500 hover:text-red-600 hover:bg-red-950/40"
                        onClick={() => removeBridge(bridge.id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        <span className="sr-only">Remover ponte {bridge.purpose}</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        ) : null}

        {/* Detalhe do cérebro pareado */}
        <Dialog open={cerebroAberto !== null} onOpenChange={(o) => !o && setAberto(null)}>
          <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base pr-6">
                <Bot className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                {cerebroAberto?.name}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                {cerebroAberto?.description} • pareado em{' '}
                {cerebroAberto ? formatDate(cerebroAberto.pairedAt) : ''}
              </DialogDescription>
            </DialogHeader>

            {cerebroAberto && (
              <div className="space-y-4">
                {/* Resumo do que tem dentro */}
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { n: cerebroAberto.state.modules.length, l: 'partes' },
                    { n: cerebroAberto.state.connections.length, l: 'ligações' },
                    { n: cerebroAberto.state.delegations.length, l: 'delegações' },
                    { n: cerebroAberto.state.learningTopics.length, l: 'temas' },
                  ].map((x) => (
                    <div
                      key={x.l}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-center"
                    >
                      <div className="text-lg font-bold text-slate-900 leading-tight">{x.n}</div>
                      <div className="text-[10px] text-slate-500">{x.l}</div>
                    </div>
                  ))}
                </div>

                {/* Partes */}
                <div>
                  <div className="text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">
                    Partes
                  </div>
                  {cerebroAberto.state.modules.length === 0 ? (
                    <p className="text-xs text-slate-500">Nenhuma parte neste cérebro.</p>
                  ) : (
                    <div className="space-y-1">
                      {cerebroAberto.state.modules.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center gap-2 text-xs px-2 py-1.5 rounded-md border border-slate-100 bg-white"
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: m.color || '#6366f1' }}
                          />
                          <span className="font-medium text-slate-800 truncate">{m.name}</span>
                          {m.functionName && (
                            <span className="text-[10px] text-slate-400 ml-auto truncate max-w-[45%]">
                              {m.functionName}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Temas */}
                {cerebroAberto.state.learningTopics.length > 0 && (
                  <div>
                    <div className="text-[11px] font-semibold text-slate-700 mb-1.5 uppercase tracking-wide">
                      Temas de estudo
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {cerebroAberto.state.learningTopics.map((t) => (
                        <Badge
                          key={t.id}
                          variant="outline"
                          className="text-[10px] border-slate-300 text-slate-700"
                        >
                          {t.title}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Acoes */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  <Button
                    size="sm"
                    className="gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                    onClick={() => {
                      if (cerebroAberto) setActiveBrain(cerebroAberto.id)
                      setAberto(null)
                    }}
                    disabled={activeBrainId === cerebroAberto.id}
                  >
                    <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                    {activeBrainId === cerebroAberto.id ? 'Já é o ativo' : 'Tornar ativo'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={() => setAberto(null)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                    Fechar
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>

        <p className="text-xs text-slate-500">
          Dica: os temas de estudo ficam na página{' '}
          <Link to="/aprendizado" className="font-medium text-indigo-600 underline">
            Aprendizado
          </Link>
          , e o companheiro usa as pontes para sugerir revisões no{' '}
          <Link to="/chat" className="font-medium text-indigo-600 underline">
            Chat
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
