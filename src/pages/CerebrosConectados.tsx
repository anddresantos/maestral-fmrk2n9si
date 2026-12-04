import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Network, Link2, Unlink, Download, Upload, ArrowLeftRight, Trash2, Bot } from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { ACTIVE_BRAIN_ID } from '@/context/brainNetwork'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
              Adicionar um cérebro à rede
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Pareie o Cérebro Companheiro de exemplo ou importe um snapshot .json de outro cérebro.
              O cérebro ativo pode ser exportado a qualquer momento.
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
              <p className="text-sm font-medium text-slate-700">Nenhum cérebro pareado ainda.</p>
              <p className="text-xs text-slate-500 mt-1">
                Pareie o Cérebro Companheiro para começar a treinar e expandir seu cérebro
                principal.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {linkedBrains.map((brain) => (
              <Card key={brain.id} className="border-slate-200 bg-white shadow-xs">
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
                    {brain.state.modules.length} parte(s) • pareado em {formatDate(brain.pairedAt)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-slate-600">{brain.description}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant={activeBrainId === brain.id ? 'secondary' : 'outline'}
                      className="gap-1.5"
                      onClick={() => setActiveBrain(brain.id)}
                      disabled={activeBrainId === brain.id}
                    >
                      <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                      {activeBrainId === brain.id ? 'Cérebro ativo' : 'Tornar ativo'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="gap-1.5 text-red-500 hover:text-red-600 hover:bg-red-950/40"
                      onClick={() => unpairBrain(brain.id)}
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
              Criar ponte entre cérebros
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Conecte uma parte do cérebro ativo a uma parte do cérebro pareado: o contexto passa a
              circular entre os dois.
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
                  <Label htmlFor="ponte-destino">Parte no cérebro de destino</Label>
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
