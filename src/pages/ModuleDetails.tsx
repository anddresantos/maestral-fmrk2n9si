import { useEffect, useState, useId } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Edit2,
  Trash2,
  Share2,
  GitCompareArrows,
  Link as LinkIcon,
  Sparkles,
  Layers,
  Plus,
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

export default function ModuleDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const {
    modules,
    connections,
    delegations,
    updateModule,
    deleteModule,
    addConnection,
    deleteConnection,
    addDelegation,
    deleteDelegation,
  } = useBrain()

  const currentModule = modules.find((m) => m.id === id)

  // Modais de edição de módulo
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editFunction, setEditFunction] = useState('')
  const [editDescription, setEditDescription] = useState('')

  // Modal para conectar com outra parte
  const [isConnectModalOpen, setIsConnectModalOpen] = useState(false)
  const [targetConnectModId, setTargetConnectModId] = useState('')
  const [connectLabel, setConnectLabel] = useState('')

  // Modal para adicionar delegação desta parte
  const [isDelegationModalOpen, setIsDelegationModalOpen] = useState(false)
  const [delTargetModId, setDelTargetModId] = useState('')
  const [delTaskName, setDelTaskName] = useState('')
  const [delDescription, setDelDescription] = useState('')

  const editNameId = useId()
  const editFunctionId = useId()
  const editDescId = useId()
  const connectLabelId = useId()
  const delTaskId = useId()
  const delDescId = useId()

  useEffect(() => {
    if (currentModule) {
      document.title = `${currentModule.name} | Detalhes da Parte`
      setEditName(currentModule.name)
      setEditFunction(currentModule.functionName)
      setEditDescription(currentModule.description)
    } else {
      document.title = 'Módulo não encontrado | Agente Cerebral'
    }
  }, [currentModule])

  if (!currentModule) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <Layers className="h-12 w-12 text-slate-400 mx-auto" />
        <h1 className="text-xl font-bold text-slate-800">Parte não encontrada</h1>
        <p className="text-sm text-slate-500">
          O módulo solicitado não existe ou pode ter sido removido do cérebro digital.
        </p>
        <Button asChild>
          <Link to="/">Voltar ao Painel</Link>
        </Button>
      </div>
    )
  }

  // Filtrar conexões deste módulo
  const moduleConnections = connections.filter(
    (c) => c.fromModuleId === currentModule.id || c.toModuleId === currentModule.id,
  )

  // Delegações que saem deste módulo
  const outgoingDelegations = delegations.filter((d) => d.fromModuleId === currentModule.id)
  // Delegações que este módulo recebe
  const incomingDelegations = delegations.filter((d) => d.toModuleId === currentModule.id)

  // Módulos disponíveis para nova conexão
  const availableToConnect = modules.filter(
    (m) =>
      m.id !== currentModule.id &&
      !connections.some(
        (c) =>
          (c.fromModuleId === currentModule.id && c.toModuleId === m.id) ||
          (c.fromModuleId === m.id && c.toModuleId === currentModule.id),
      ),
  )

  // Salvar edição do módulo
  const handleSaveModule = () => {
    if (!editName.trim() || !editFunction.trim()) return
    updateModule(currentModule.id, {
      name: editName.trim(),
      functionName: editFunction.trim(),
      description: editDescription.trim(),
    })
    setIsEditModalOpen(false)
  }

  // Remover módulo
  const handleDeleteModule = () => {
    if (
      confirm(`Tem certeza que deseja remover "${currentModule.name}" e todas as suas ligações?`)
    ) {
      deleteModule(currentModule.id)
      navigate('/')
    }
  }

  // Criar conexão a partir desta página
  const handleCreateConnection = () => {
    if (!targetConnectModId) return
    addConnection(currentModule.id, targetConnectModId, connectLabel)
    setIsConnectModalOpen(false)
    setTargetConnectModId('')
    setConnectLabel('')
  }

  // Criar delegação a partir desta página
  const handleCreateDelegation = () => {
    if (!delTargetModId || !delTaskName) return
    addDelegation({
      fromModuleId: currentModule.id,
      toModuleId: delTargetModId,
      taskName: delTaskName.trim(),
      description: delDescription.trim(),
      status: 'ativa',
    })
    setIsDelegationModalOpen(false)
    setDelTargetModId('')
    setDelTaskName('')
    setDelDescription('')
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
      {/* Top back bar and actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(-1)}
          className="text-xs text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4 mr-1" />
          Voltar
        </Button>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsEditModalOpen(true)}
            className="text-xs"
          >
            <Edit2 className="h-3.5 w-3.5 mr-1" />
            Editar Módulo
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleDeleteModule}
            className="text-xs text-red-600 hover:text-red-700 hover:bg-red-50 border-red-200"
          >
            <Trash2 className="h-3.5 w-3.5 mr-1" />
            Excluir Módulo
          </Button>
        </div>
      </div>

      {/* Module Identity Header Card */}
      <Card className="border-slate-200 bg-white shadow-xs">
        <CardHeader className="p-6 pb-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className="w-5 h-5 rounded-full shrink-0 mt-1 shadow-xs"
                style={{ backgroundColor: currentModule.color || '#6366f1' }}
                aria-hidden="true"
              />
              <div>
                <h1 className="text-2xl font-bold text-slate-900">{currentModule.name}</h1>
                <p className="text-sm font-semibold text-indigo-700 mt-0.5">
                  {currentModule.functionName}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {currentModule.tags.map((tag, i) => (
                <Badge key={i} variant="secondary" className="text-xs">
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-6 pt-0 space-y-4">
          <div>
            <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Finalidade e Descrição de Funcionamento
            </h2>
            <p className="text-sm text-slate-700 leading-relaxed bg-slate-50/80 p-3 rounded-xl border border-slate-100">
              {currentModule.description}
            </p>
          </div>

          <div className="flex flex-wrap gap-4 pt-2 text-xs text-slate-600">
            <div className="flex items-center gap-1.5">
              <Share2 className="h-3.5 w-3.5 text-indigo-600" />
              <span>
                <strong>{moduleConnections.length}</strong> conexão(ões) direta(s)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <GitCompareArrows className="h-3.5 w-3.5 text-emerald-600" />
              <span>
                <strong>{outgoingDelegations.length}</strong> delegação(ões) enviada(s)
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <GitCompareArrows className="h-3.5 w-3.5 text-purple-600" />
              <span>
                <strong>{incomingDelegations.length}</strong> delegação(ões) recebida(s)
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Grid: Conexões no Mapa + Delegações de Funções */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Card: Conexões */}
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Share2 className="h-4 w-4 text-indigo-600" />
                <h2 className="font-bold text-sm text-slate-900">Conexões no Mapa Mental</h2>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsConnectModalOpen(true)}
                disabled={availableToConnect.length === 0}
                className="text-xs h-7"
              >
                <Plus className="h-3 w-3 mr-1" />
                Conectar
              </Button>
            </div>
            <CardDescription className="text-xs text-slate-500">
              Linhas com as quais esta parte troca informações no mapa.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 pt-0">
            {moduleConnections.length === 0 ? (
              <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <p className="text-xs text-slate-500">Nenhuma conexão estabelecida ainda.</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Ligue este módulo a outro para abrir canais cognitivos.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5" role="list">
                {moduleConnections.map((conn) => {
                  const isOrigin = conn.fromModuleId === currentModule.id
                  const otherModId = isOrigin ? conn.toModuleId : conn.fromModuleId
                  const otherMod = modules.find((m) => m.id === otherModId)
                  if (!otherMod) return null

                  return (
                    <div
                      key={conn.id}
                      className="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/80 flex items-center justify-between gap-3 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <div
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: otherMod.color || '#6366f1' }}
                        />
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-800">
                              {otherMod.name}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              ({isOrigin ? 'Destino' : 'Origem'})
                            </span>
                          </div>
                          {conn.label && (
                            <p className="text-[11px] text-indigo-700 font-medium truncate">
                              &quot;{conn.label}&quot;
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <Button asChild size="sm" variant="ghost" className="h-7 text-xs px-2">
                          <Link to={`/detalhes/${otherMod.id}`}>Ver</Link>
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => deleteConnection(conn.id)}
                          aria-label={`Desconectar de ${otherMod.name}`}
                          className="h-7 w-7 text-red-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Card: Delegações */}
        <Card className="border-slate-200 bg-white shadow-xs">
          <CardHeader className="p-5 pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GitCompareArrows className="h-4 w-4 text-emerald-600" />
                <h2 className="font-bold text-sm text-slate-900">Delegações de Função</h2>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setIsDelegationModalOpen(true)}
                disabled={modules.length <= 1}
                className="text-xs h-7"
              >
                <Plus className="h-3 w-3 mr-1" />
                Nova Delegação
              </Button>
            </div>
            <CardDescription className="text-xs text-slate-500">
              Tarefas e rotinas que esta parte repassa para outro módulo executar.
            </CardDescription>
          </CardHeader>

          <CardContent className="p-5 pt-0 space-y-4">
            <div>
              <h3 className="text-xs font-semibold text-slate-700 mb-2">
                Funções que {currentModule.name} repassa:
              </h3>
              {outgoingDelegations.length === 0 ? (
                <p className="text-xs text-slate-400 italic bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                  Nenhuma função delegada a terceiros no momento.
                </p>
              ) : (
                <div className="space-y-2">
                  {outgoingDelegations.map((del) => {
                    const toMod = modules.find((m) => m.id === del.toModuleId)
                    return (
                      <div
                        key={del.id}
                        className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-100 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-900">
                            {del.taskName}
                          </span>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => deleteDelegation(del.id)}
                            aria-label={`Remover delegação ${del.taskName}`}
                            className="h-6 w-6 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                        <p className="text-xs text-slate-600 leading-normal">{del.description}</p>
                        <div className="text-[11px] text-emerald-800 font-medium">
                          Delegado para: <strong>{toMod?.name || 'Módulo'}</strong>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {incomingDelegations.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-700 mb-2">
                  Funções que {currentModule.name} recebe para cumprir:
                </h3>
                <div className="space-y-2">
                  {incomingDelegations.map((del) => {
                    const fromMod = modules.find((m) => m.id === del.fromModuleId)
                    return (
                      <div
                        key={del.id}
                        className="p-3 bg-purple-50/50 rounded-xl border border-purple-100 space-y-1"
                      >
                        <span className="text-xs font-semibold text-slate-900">{del.taskName}</span>
                        <p className="text-xs text-slate-600">{del.description}</p>
                        <div className="text-[11px] text-purple-800">
                          Recebido de: <strong>{fromMod?.name || 'Módulo'}</strong>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal: Editar Informações do Módulo */}
      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Editar Módulo</DialogTitle>
            <DialogDescription>
              Atualize o nome, a função principal ou a descrição detalhada deste módulo.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label htmlFor={editNameId} className="text-xs font-semibold">
                Nome da Parte
              </Label>
              <Input
                id={editNameId}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor={editFunctionId} className="text-xs font-semibold">
                Função Principal
              </Label>
              <Input
                id={editFunctionId}
                value={editFunction}
                onChange={(e) => setEditFunction(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor={editDescId} className="text-xs font-semibold">
                Descrição de Funcionamento
              </Label>
              <Textarea
                id={editDescId}
                rows={3}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSaveModule} className="bg-indigo-600 hover:bg-indigo-700">
              Salvar Alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Conectar a outro Módulo */}
      <Dialog open={isConnectModalOpen} onOpenChange={setIsConnectModalOpen}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Conectar {currentModule.name} com...</DialogTitle>
            <DialogDescription>
              Escolha uma parte disponível para criar uma linha no mapa mental.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-semibold">Conectar com:</Label>
              <Select value={targetConnectModId} onValueChange={setTargetConnectModId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Selecione um módulo..." />
                </SelectTrigger>
                <SelectContent>
                  {availableToConnect.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name} ({m.functionName})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor={connectLabelId} className="text-xs font-semibold">
                Rótulo da linha (opcional)
              </Label>
              <Input
                id={connectLabelId}
                placeholder="Ex: Envio de resumos, sincronização..."
                value={connectLabel}
                onChange={(e) => setConnectLabel(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsConnectModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCreateConnection}
              disabled={!targetConnectModId}
              className="bg-indigo-600 hover:bg-indigo-700"
            >
              Criar Linha
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Delegar Função */}
      <Dialog open={isDelegationModalOpen} onOpenChange={setIsDelegationModalOpen}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle>Delegar Função a Outro Módulo</DialogTitle>
            <DialogDescription>
              Especifique qual tarefa ou processo o módulo &quot;{currentModule.name}&quot;
              transfere para outro nó realizar.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-semibold">Módulo que receberá a delegação</Label>
              <Select value={delTargetModId} onValueChange={setDelTargetModId}>
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="Escolha quem vai executar..." />
                </SelectTrigger>
                <SelectContent>
                  {modules
                    .filter((m) => m.id !== currentModule.id)
                    .map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name} — {m.functionName}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor={delTaskId} className="text-xs font-semibold">
                Nome da Função / Tarefa
              </Label>
              <Input
                id={delTaskId}
                placeholder="Ex: Triagem semanal de links, Execução de checklist"
                value={delTaskName}
                onChange={(e) => setDelTaskName(e.target.value)}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor={delDescId} className="text-xs font-semibold">
                Instruções / Descrição da delegação
              </Label>
              <Textarea
                id={delDescId}
                rows={3}
                placeholder="Descreva exatamente o que deve ser repassado e como deve ser entregue..."
                value={delDescription}
                onChange={(e) => setDelDescription(e.target.value)}
                className="mt-1"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDelegationModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCreateDelegation}
              disabled={!delTargetModId || !delTaskName.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              Confirmar Delegação
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
