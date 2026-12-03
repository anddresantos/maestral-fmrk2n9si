import { useEffect, useState, useId } from 'react'
import { Link } from 'react-router-dom'
import {
  GitCompareArrows,
  Plus,
  ArrowRight,
  Trash2,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Network,
  Sparkles,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableCaption,
} from '@/components/ui/table'

export default function Delegations() {
  const {
    delegations,
    modules,
    addDelegation,
    updateDelegation,
    deleteDelegation,
    requestAgentSuggestions,
  } = useBrain()

  const [isNewDelegationModalOpen, setIsNewDelegationModalOpen] = useState(false)
  const [fromModuleId, setFromModuleId] = useState('')
  const [toModuleId, setToModuleId] = useState('')
  const [taskName, setTaskName] = useState('')
  const [description, setDescription] = useState('')

  const taskNameId = useId()
  const descId = useId()

  useEffect(() => {
    document.title = 'Delegações | Agente de Integração Cerebral'
  }, [])

  const handleCreateDelegation = () => {
    if (!fromModuleId || !toModuleId || !taskName.trim()) return

    addDelegation({
      fromModuleId,
      toModuleId,
      taskName: taskName.trim(),
      description: description.trim(),
      status: 'ativa',
    })

    setIsNewDelegationModalOpen(false)
    setTaskName('')
    setDescription('')
  }

  const handleToggleStatus = (id: string, currentStatus: 'ativa' | 'pausada') => {
    updateDelegation(id, {
      status: currentStatus === 'ativa' ? 'pausada' : 'ativa',
    })
  }

  // Estatísticas de fluxo
  const moduleDelegationStats = modules.map((m) => {
    const sent = delegations.filter((d) => d.fromModuleId === m.id).length
    const received = delegations.filter((d) => d.toModuleId === m.id).length
    return {
      module: m,
      sent,
      received,
    }
  })

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Delegações de Função</h1>
            <Badge className="bg-emerald-600 text-white text-xs">
              {delegations.length} ativa(s)
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Veja exatamente que função cada parte do seu cérebro repassa para outra, com divisão
            clara de tarefas e responsabilidades cognitivas.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => requestAgentSuggestions()}
            className="text-xs"
          >
            <Sparkles className="h-3.5 w-3.5 mr-1 text-indigo-600" />
            Sugerir com IA
          </Button>

          <Button
            size="sm"
            onClick={() => {
              if (modules.length >= 2) {
                setFromModuleId(modules[0].id)
                setToModuleId(modules[1].id)
              }
              setIsNewDelegationModalOpen(true)
            }}
            disabled={modules.length < 2}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Nova Delegação
          </Button>
        </div>
      </div>

      {/* Cards de Balanço de Carga Cognitiva */}
      <section aria-label="Balanço de Carga de Delegações">
        <h2 className="text-sm font-bold text-slate-800 mb-3">
          Distribuição de Carga entre Módulos
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {moduleDelegationStats.map(({ module: m, sent, received }) => (
            <Card key={m.id} className="border-slate-200 bg-white shadow-2xs">
              <CardHeader className="p-3.5 pb-2">
                <div className="flex items-center gap-2">
                  <div
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: m.color || '#6366f1' }}
                  />
                  <CardTitle className="text-xs font-bold text-slate-900 truncate">
                    {m.name}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="p-3.5 pt-0">
                <div className="flex items-center justify-between text-[11px] text-slate-600 mt-1">
                  <span>
                    Delega: <strong className="text-indigo-600">{sent}</strong>
                  </span>
                  <span>
                    Recebe: <strong className="text-emerald-600">{received}</strong>
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* Tabela Resumo das Delegações */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader className="p-5 pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base font-bold text-slate-900">
                Resumo Geral das Delegações Ativas
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Relação direta de origem, função delegada, destino e status operacional.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5 pt-0">
          {delegations.length === 0 ? (
            <div className="text-center py-12 bg-slate-50 rounded-xl border border-dashed border-slate-200 space-y-3">
              <GitCompareArrows className="h-10 w-10 text-slate-400 mx-auto" />
              <p className="text-xs font-medium text-slate-700">Nenhuma delegação registrada</p>
              <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                Crie sua primeira delegação para organizar qual parte repassa tarefas para outra, ou
                use o chat do agente para receber sugestões automáticas.
              </p>
              <Button
                size="sm"
                onClick={() => setIsNewDelegationModalOpen(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs mt-2"
              >
                Criar Delegação
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableCaption className="text-xs text-slate-400">
                  Total de {delegations.length} delegações registradas no cérebro digital
                </TableCaption>
                <TableHeader>
                  <TableRow className="border-slate-200 bg-slate-50/70">
                    <TableHead scope="col" className="text-xs font-semibold text-slate-700">
                      Parte de Origem
                    </TableHead>
                    <TableHead scope="col" className="text-xs font-semibold text-slate-700">
                      Função Repassada
                    </TableHead>
                    <TableHead scope="col" className="text-xs font-semibold text-slate-700">
                      Parte de Destino
                    </TableHead>
                    <TableHead scope="col" className="text-xs font-semibold text-slate-700">
                      Status
                    </TableHead>
                    <TableHead
                      scope="col"
                      className="text-right text-xs font-semibold text-slate-700"
                    >
                      Ações
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {delegations.map((del) => {
                    const fromMod = modules.find((m) => m.id === del.fromModuleId)
                    const toMod = modules.find((m) => m.id === del.toModuleId)

                    return (
                      <TableRow key={del.id} className="border-slate-100 hover:bg-slate-50/80">
                        {/* Origem */}
                        <TableCell className="text-xs font-medium text-slate-900">
                          <Link
                            to={`/detalhes/${fromMod?.id}`}
                            className="flex items-center gap-2 hover:underline"
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: fromMod?.color || '#6366f1' }}
                            />
                            <span>{fromMod?.name || 'Módulo'}</span>
                          </Link>
                        </TableCell>

                        {/* Função / Tarefa */}
                        <TableCell>
                          <div className="space-y-0.5">
                            <span className="text-xs font-semibold text-slate-900 block">
                              {del.taskName}
                            </span>
                            <span className="text-[11px] text-slate-500 line-clamp-1">
                              {del.description}
                            </span>
                          </div>
                        </TableCell>

                        {/* Destino */}
                        <TableCell className="text-xs font-medium text-slate-900">
                          <Link
                            to={`/detalhes/${toMod?.id}`}
                            className="flex items-center gap-2 hover:underline"
                          >
                            <ArrowRight className="h-3 w-3 text-slate-400 shrink-0" />
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: toMod?.color || '#6366f1' }}
                            />
                            <span>{toMod?.name || 'Módulo'}</span>
                          </Link>
                        </TableCell>

                        {/* Status */}
                        <TableCell>
                          <Badge
                            variant={del.status === 'ativa' ? 'default' : 'secondary'}
                            className={`text-[10px] capitalize ${
                              del.status === 'ativa'
                                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {del.status}
                          </Badge>
                        </TableCell>

                        {/* Ações */}
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => handleToggleStatus(del.id, del.status)}
                              aria-label={
                                del.status === 'ativa' ? 'Pausar delegação' : 'Ativar delegação'
                              }
                              className="h-7 w-7 text-slate-500 hover:text-slate-800"
                            >
                              {del.status === 'ativa' ? (
                                <PauseCircle className="h-3.5 w-3.5" />
                              ) : (
                                <PlayCircle className="h-3.5 w-3.5 text-emerald-600" />
                              )}
                            </Button>

                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => deleteDelegation(del.id)}
                              aria-label={`Excluir delegação ${del.taskName}`}
                              className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Nova Delegação */}
      <Dialog open={isNewDelegationModalOpen} onOpenChange={setIsNewDelegationModalOpen}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Cadastrar Nova Delegação</DialogTitle>
            <DialogDescription>
              Defina qual função uma parte do cérebro repassa para outra cumprir.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-semibold">Parte que Delega (Origem)</Label>
              <Select value={fromModuleId} onValueChange={setFromModuleId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Escolha a origem" />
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
              <Label className="text-xs font-semibold">Parte que Executa (Destino)</Label>
              <Select value={toModuleId} onValueChange={setToModuleId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Escolha o destino" />
                </SelectTrigger>
                <SelectContent>
                  {modules
                    .filter((m) => m.id !== fromModuleId)
                    .map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor={taskNameId} className="text-xs font-semibold">
                Função ou Tarefa Delegada
              </Label>
              <Input
                id={taskNameId}
                placeholder="Ex: Priorização de urgências, Elaboração de relatórios..."
                value={taskName}
                onChange={(e) => setTaskName(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor={descId} className="text-xs font-semibold">
                Como deve ser feito / Detalhes
              </Label>
              <Textarea
                id={descId}
                rows={3}
                placeholder="Detalhes do que é entregue, formato dos dados e critérios de aceite..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNewDelegationModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCreateDelegation}
              disabled={!fromModuleId || !toModuleId || !taskName.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              Criar Delegação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
