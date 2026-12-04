import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  GraduationCap,
  PlusCircle,
  PlayCircle,
  CheckCircle2,
  PauseCircle,
  Trash2,
  Sparkles,
  BookOpen,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { LearningLevel, LearningStatus } from '@/types/brain'

const LEVEL_LABELS: Record<LearningLevel, string> = {
  iniciante: 'Iniciante',
  basico: 'Básico',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
}

const STATUS_CONFIG: Record<LearningStatus, { label: string; className: string }> = {
  'em-andamento': {
    label: 'Em andamento',
    className: 'bg-indigo-950/60 text-indigo-300 border border-indigo-800/60',
  },
  pausado: {
    label: 'Pausado',
    className: 'bg-amber-950/40 text-amber-300 border border-amber-800/60',
  },
  concluido: {
    label: 'Concluído',
    className: 'bg-emerald-950/40 text-emerald-300 border border-emerald-800/60',
  },
}

const formatDate = (iso: string | null) => {
  if (!iso) return 'Nunca estudado'
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function Aprendizado() {
  const {
    learningTopics,
    modules,
    addLearningTopic,
    registerStudySession,
    updateLearningTopic,
    completeLearningTopic,
    deleteLearningTopic,
    requestAgentSuggestions,
  } = useBrain()

  const [newTitle, setNewTitle] = useState('')
  const [newModuleId, setNewModuleId] = useState('')
  const [newLevel, setNewLevel] = useState<LearningLevel>('iniciante')
  const [filterStatus, setFilterStatus] = useState<'todos' | LearningStatus>('todos')

  const moduleName = (id: string) => modules.find((m) => m.id === id)?.name || 'Parte removida'

  const filtered = useMemo(() => {
    const list =
      filterStatus === 'todos'
        ? learningTopics
        : learningTopics.filter((t) => t.status === filterStatus)
    // Em andamento primeiro, depois pausados, depois concluídos; dentro disso, mais estagnados primeiro
    const order: Record<LearningStatus, number> = { 'em-andamento': 0, pausado: 1, concluido: 2 }
    return [...list].sort((a, b) => {
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status]
      return (a.progress ?? 0) - (b.progress ?? 0)
    })
  }, [learningTopics, filterStatus])

  const summary = useMemo(
    () => ({
      total: learningTopics.length,
      ativos: learningTopics.filter((t) => t.status === 'em-andamento').length,
      concluidos: learningTopics.filter((t) => t.status === 'concluido').length,
      progressoMedio: learningTopics.length
        ? Math.round(
            learningTopics.reduce((acc, t) => acc + (t.progress ?? 0), 0) / learningTopics.length,
          )
        : 0,
    }),
    [learningTopics],
  )

  const handleAdd = () => {
    const title = newTitle.trim()
    if (!title) return
    const moduleId = newModuleId || modules[0]?.id
    if (!moduleId) return
    addLearningTopic({ title, moduleId, level: newLevel })
    setNewTitle('')
  }

  return (
    <div className="flex-1 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
              <GraduationCap className="h-6 w-6 text-indigo-600" aria-hidden="true" />
              Aprendizado
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              Gerencie os temas que seu cérebro digital está estudando, com nível, status e sessões.
            </p>
          </div>
          <Button onClick={() => void requestAgentSuggestions()} className="gap-2">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Pedir sugestões de estudo
          </Button>
        </div>

        {/* Resumo */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Temas cadastrados', value: summary.total },
            { label: 'Em andamento', value: summary.ativos },
            { label: 'Concluídos', value: summary.concluidos },
            { label: 'Progresso médio', value: `${summary.progressoMedio}%` },
          ].map((stat) => (
            <Card key={stat.label} className="border-slate-200 bg-white shadow-xs">
              <CardContent className="pt-6">
                <span className="text-2xl font-bold text-slate-900">{stat.value}</span>
                <p className="text-xs text-slate-500 mt-1">{stat.label}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Novo tema */}
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <PlusCircle className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              Novo tema de aprendizado
            </CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Vincule o tema a uma parte do mapa: o progresso dela avança junto com os estudos.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="grid gap-4 md:grid-cols-[1fr_220px_180px_auto] md:items-end"
              onSubmit={(e) => {
                e.preventDefault()
                handleAdd()
              }}
            >
              <div className="space-y-2">
                <Label htmlFor="tema-titulo">Tema</Label>
                <Input
                  id="tema-titulo"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex.: Lógica de programação em Python"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tema-modulo">Parte responsável</Label>
                <Select value={newModuleId || modules[0]?.id} onValueChange={setNewModuleId}>
                  <SelectTrigger id="tema-modulo">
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
                <Label htmlFor="tema-nivel">Nível</Label>
                <Select value={newLevel} onValueChange={(v) => setNewLevel(v as LearningLevel)}>
                  <SelectTrigger id="tema-nivel">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(LEVEL_LABELS) as LearningLevel[]).map((lv) => (
                      <SelectItem key={lv} value={lv}>
                        {LEVEL_LABELS[lv]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button type="submit" disabled={!newTitle.trim()} className="gap-2">
                <PlusCircle className="h-4 w-4" aria-hidden="true" />
                Adicionar
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Filtro */}
        <div className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-slate-500" aria-hidden="true" />
          {(['todos', 'em-andamento', 'pausado', 'concluido'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilterStatus(f)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                filterStatus === f
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {f === 'todos' ? 'Todos' : STATUS_CONFIG[f].label}
            </button>
          ))}
        </div>

        {/* Lista de temas */}
        {filtered.length === 0 ? (
          <Card className="border-dashed bg-white/60">
            <CardContent className="py-10 text-center">
              <p className="text-sm font-medium text-slate-700">Nenhum tema nesta visão ainda.</p>
              <p className="text-xs text-slate-500 mt-1">
                Adicione um tema acima ou peça sugestões de estudo ao agente.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((topic) => (
              <Card key={topic.id} className="border-slate-200 bg-white shadow-xs">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <CardTitle className="text-base font-semibold text-slate-900 leading-snug">
                      {topic.title}
                    </CardTitle>
                    <Badge className={STATUS_CONFIG[topic.status].className} variant="outline">
                      {STATUS_CONFIG[topic.status].label}
                    </Badge>
                  </div>
                  <CardDescription className="text-xs text-slate-500">
                    Parte: {moduleName(topic.moduleId)} • Nível {LEVEL_LABELS[topic.level]} •{' '}
                    {topic.sessions} sessão(ões)
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                      <span>Progresso</span>
                      <span className="font-semibold text-slate-700">{topic.progress}%</span>
                    </div>
                    <Progress value={topic.progress} aria-label={`Progresso de ${topic.title}`} />
                  </div>

                  <p className="text-xs text-slate-600">
                    Último estudo: {formatDate(topic.lastStudiedAt)}
                  </p>

                  {topic.notes ? (
                    <p className="text-xs text-slate-600 bg-slate-50 border border-slate-100 rounded-lg p-2.5">
                      {topic.notes}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() => registerStudySession(topic.id)}
                      disabled={topic.status === 'concluido'}
                    >
                      <PlayCircle className="h-4 w-4" aria-hidden="true" />
                      Registrar sessão
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() =>
                        topic.status === 'pausado'
                          ? updateLearningTopic(topic.id, { status: 'em-andamento' })
                          : updateLearningTopic(topic.id, { status: 'pausado' })
                      }
                      disabled={topic.status === 'concluido'}
                    >
                      <PauseCircle className="h-4 w-4" aria-hidden="true" />
                      {topic.status === 'pausado' ? 'Retomar' : 'Pausar'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 text-emerald-600"
                      onClick={() => completeLearningTopic(topic.id)}
                      disabled={topic.status === 'concluido'}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Concluir
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="gap-1.5 text-red-500 hover:text-red-600 hover:bg-red-950/40"
                      onClick={() => deleteLearningTopic(topic.id)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span className="sr-only">Excluir tema {topic.title}</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Ponte com o Chat */}
        <p className="text-xs text-slate-500">
          Dica: no{' '}
          <Link to="/chat" className="font-medium text-indigo-600 underline">
            Chat com o Agente
          </Link>{' '}
          você pode pedir um plano de treinamento — ao aceitar, os temas entram direto nesta fila.
        </p>
      </div>
    </div>
  )
}
