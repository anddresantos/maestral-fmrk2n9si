import { useEffect, useState, useId } from 'react'
import { Link } from 'react-router-dom'
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  Edit3,
  Network,
  GitCompareArrows,
  ArrowRight,
  Filter,
  Check,
  RotateCcw,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { AgentSuggestion } from '@/types/brain'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export default function Suggestions() {
  const {
    suggestions,
    modules,
    acceptSuggestion,
    rejectSuggestion,
    editAndAcceptSuggestion,
    requestAgentSuggestions,
  } = useBrain()

  const [filterType, setFilterType] = useState<'todos' | 'pendente' | 'aceita' | 'recusada'>(
    'todos',
  )
  const [editingSuggestion, setEditingSuggestion] = useState<AgentSuggestion | null>(null)

  // Campos para ajuste da sugestão
  const [editTitle, setEditTitle] = useState('')
  const [editFromId, setEditFromId] = useState('')
  const [editToId, setEditToId] = useState('')
  const [editLabelOrTask, setEditLabelOrTask] = useState('')
  const [editDesc, setEditDesc] = useState('')

  const editTitleId = useId()
  const editLabelId = useId()
  const editDescId = useId()

  useEffect(() => {
    document.title = 'Sugestões | Agente de Integração Cerebral'
  }, [])

  const handleOpenEdit = (sug: AgentSuggestion) => {
    setEditingSuggestion(sug)
    setEditTitle(sug.title)
    setEditFromId(sug.fromModuleId)
    setEditToId(sug.toModuleId)
    setEditLabelOrTask(sug.type === 'connection' ? sug.connectionLabel || '' : sug.taskName || '')
    setEditDesc(sug.type === 'connection' ? sug.text : sug.taskDescription || sug.text)
  }

  const handleConfirmEditAndAccept = () => {
    if (!editingSuggestion) return
    editAndAcceptSuggestion(editingSuggestion.id, {
      title: editTitle,
      fromModuleId: editFromId,
      toModuleId: editToId,
      labelOrTask: editLabelOrTask,
      description: editDesc,
    })
    setEditingSuggestion(null)
  }

  const filteredSuggestions = suggestions.filter((s) => {
    if (filterType === 'todos') return true
    return s.status === filterType
  })

  const pendingCount = suggestions.filter((s) => s.status === 'pendente').length
  const acceptedCount = suggestions.filter((s) => s.status === 'aceita').length
  const rejectedCount = suggestions.filter((s) => s.status === 'recusada').length

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Sugestões do Agente</h1>
            <Badge className="bg-indigo-600 text-white text-xs">{pendingCount} pendente(s)</Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Veja as propostas de ligações e delegações formuladas pela IA. Aceite para aplicar
            automaticamente ao mapa, recuse ou personalize os termos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => requestAgentSuggestions()}
            className="text-xs"
          >
            <Sparkles className="h-3.5 w-3.5 mr-1.5 text-indigo-600" />
            Solicitar Novas Sugestões
          </Button>

          <Button asChild size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-xs">
            <Link to="/mapa">
              <Network className="h-3.5 w-3.5 mr-1.5" />
              Ver no Mapa
            </Link>
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={filterType === 'todos' ? 'default' : 'ghost'}
            onClick={() => setFilterType('todos')}
            className="h-8 text-xs rounded-full"
          >
            Todas ({suggestions.length})
          </Button>
          <Button
            size="sm"
            variant={filterType === 'pendente' ? 'default' : 'ghost'}
            onClick={() => setFilterType('pendente')}
            className={`h-8 text-xs rounded-full ${
              filterType === 'pendente' ? 'bg-amber-600 hover:bg-amber-700 text-white' : ''
            }`}
          >
            Pendentes ({pendingCount})
          </Button>
          <Button
            size="sm"
            variant={filterType === 'aceita' ? 'default' : 'ghost'}
            onClick={() => setFilterType('aceita')}
            className={`h-8 text-xs rounded-full ${
              filterType === 'aceita' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''
            }`}
          >
            Aceitas ({acceptedCount})
          </Button>
          <Button
            size="sm"
            variant={filterType === 'recusada' ? 'default' : 'ghost'}
            onClick={() => setFilterType('recusada')}
            className="h-8 text-xs rounded-full"
          >
            Recusadas ({rejectedCount})
          </Button>
        </div>
      </div>

      {/* Suggestions List */}
      {filteredSuggestions.length === 0 ? (
        <Card className="border-slate-200 bg-white">
          <CardContent className="py-12 text-center space-y-3">
            <CheckCircle2 className="h-10 w-10 text-slate-400 mx-auto" />
            <h3 className="font-semibold text-slate-700 text-sm">
              Nenhuma sugestão encontrada neste filtro
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Peça ao agente para analisar a configuração atual do seu cérebro digital para obter
              novas ideias.
            </p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => requestAgentSuggestions()}
              className="mt-2 text-xs"
            >
              Pedir Análise da IA
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4" role="list">
          {filteredSuggestions.map((sug) => {
            const fromMod = modules.find((m) => m.id === sug.fromModuleId)
            const toMod = modules.find((m) => m.id === sug.toModuleId)

            const isPending = sug.status === 'pendente'
            const isAccepted = sug.status === 'aceita'
            const isRejected = sug.status === 'recusada'

            return (
              <Card
                key={sug.id}
                className={`transition-all border ${
                  isPending
                    ? 'border-indigo-200 bg-white shadow-xs'
                    : isAccepted
                      ? 'border-emerald-200 bg-emerald-50/20'
                      : 'border-slate-200 bg-slate-50/50 opacity-80'
                }`}
              >
                <CardHeader className="p-5 pb-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div
                        className={`p-1.5 rounded-lg text-white ${
                          sug.type === 'connection' ? 'bg-indigo-600' : 'bg-emerald-600'
                        }`}
                      >
                        {sug.type === 'connection' ? (
                          <Network className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
                        )}
                      </div>
                      <CardTitle className="text-base font-bold text-slate-900">
                        {sug.title}
                      </CardTitle>
                    </div>

                    <div className="flex items-center gap-2">
                      <Badge
                        variant="outline"
                        className="text-[11px] capitalize border-slate-300 font-medium"
                      >
                        {sug.type === 'connection' ? 'Conexão' : 'Delegação'}
                      </Badge>

                      <Badge
                        className={`text-[11px] capitalize ${
                          isAccepted
                            ? 'bg-emerald-600 text-white'
                            : isRejected
                              ? 'bg-slate-300 text-slate-700'
                              : 'bg-amber-500 text-white'
                        }`}
                      >
                        {sug.status}
                      </Badge>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="p-5 pt-0 space-y-4">
                  {/* Visual Pathway */}
                  <div className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs text-slate-700">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: fromMod?.color || '#6366f1' }}
                      />
                      <span>{fromMod?.name || 'Módulo A'}</span>
                    </div>

                    <ArrowRight className="h-3.5 w-3.5 text-slate-400 shrink-0" />

                    <div className="flex items-center gap-1.5 font-medium">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: toMod?.color || '#6366f1' }}
                      />
                      <span>{toMod?.name || 'Módulo B'}</span>
                    </div>

                    {sug.type === 'connection' && sug.connectionLabel && (
                      <span className="text-[11px] text-indigo-700 ml-auto font-medium">
                        Rótulo: &quot;{sug.connectionLabel}&quot;
                      </span>
                    )}

                    {sug.type === 'delegation' && sug.taskName && (
                      <span className="text-[11px] text-emerald-800 ml-auto font-medium">
                        Tarefa: &quot;{sug.taskName}&quot;
                      </span>
                    )}
                  </div>

                  {/* Justificativa da IA */}
                  <p className="text-xs text-slate-600 leading-relaxed bg-white p-3 rounded-lg border border-slate-100">
                    {sug.text}
                  </p>

                  {/* Ações: Aceitar, Recusar, Ajustar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-slate-400">
                      Sugerido em: {new Date(sug.createdAt).toLocaleDateString('pt-BR')} às{' '}
                      {new Date(sug.createdAt).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>

                    <div className="flex items-center gap-2">
                      {isPending && (
                        <>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenEdit(sug)}
                            className="text-xs h-8 text-slate-700"
                          >
                            <Edit3 className="h-3.5 w-3.5 mr-1" />
                            Ajustar
                          </Button>

                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => rejectSuggestion(sug.id)}
                            className="text-xs h-8 text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <XCircle className="h-3.5 w-3.5 mr-1" />
                            Recusar
                          </Button>

                          <Button
                            size="sm"
                            onClick={() => acceptSuggestion(sug.id)}
                            className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white font-medium shadow-xs"
                          >
                            <Check className="h-3.5 w-3.5 mr-1" />
                            Aceitar e Aplicar ao Mapa
                          </Button>
                        </>
                      )}

                      {isAccepted && (
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-100/70 px-3 py-1 rounded-full">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Aplicado com sucesso ao seu cérebro digital</span>
                        </div>
                      )}

                      {isRejected && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => acceptSuggestion(sug.id)}
                          className="text-xs h-7 text-slate-600"
                        >
                          <RotateCcw className="h-3 w-3 mr-1" />
                          Reconsiderar e Aplicar
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Modal de Ajuste e Personalização antes de Aceitar */}
      {editingSuggestion && (
        <Dialog
          open={!!editingSuggestion}
          onOpenChange={(open) => !open && setEditingSuggestion(null)}
        >
          <DialogContent className="max-w-lg bg-white">
            <DialogHeader>
              <DialogTitle>Personalizar Sugestão da IA</DialogTitle>
              <DialogDescription>
                Ajuste os parâmetros propostos antes de aplicar as mudanças na sua rede neural.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-2">
              <div>
                <Label htmlFor={editTitleId} className="text-xs font-semibold">
                  Título da Proposta
                </Label>
                <Input
                  id={editTitleId}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold">Módulo de Origem</Label>
                  <Select value={editFromId} onValueChange={setEditFromId}>
                    <SelectTrigger className="mt-1">
                      <SelectValue />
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

                <div>
                  <Label className="text-xs font-semibold">Módulo de Destino</Label>
                  <Select value={editToId} onValueChange={setEditToId}>
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {modules
                        .filter((m) => m.id !== editFromId)
                        .map((m) => (
                          <SelectItem key={m.id} value={m.id}>
                            {m.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label htmlFor={editLabelId} className="text-xs font-semibold">
                  {editingSuggestion.type === 'connection'
                    ? 'Rótulo da Linha'
                    : 'Nome da Função Delegada'}
                </Label>
                <Input
                  id={editLabelId}
                  value={editLabelOrTask}
                  onChange={(e) => setEditLabelOrTask(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor={editDescId} className="text-xs font-semibold">
                  Descrição / Instruções
                </Label>
                <Textarea
                  id={editDescId}
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingSuggestion(null)}>
                Cancelar
              </Button>
              <Button
                onClick={handleConfirmEditAndAccept}
                className="bg-indigo-600 hover:bg-indigo-700"
              >
                Salvar e Aplicar ao Mapa
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
