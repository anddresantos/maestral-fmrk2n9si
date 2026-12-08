import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Network,
  MessageSquareCode,
  GitCompareArrows,
  Sparkles,
  PlusCircle,
  Brain,
  ArrowRight,
  Layers,
  Activity,
  CheckCircle2,
  Share2,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

export default function Dashboard() {
  const { modules, connections, delegations, suggestions, requestAgentSuggestions } = useBrain()

  useEffect(() => {
    document.title = 'Painel | Agente de Integração Cerebral'
  }, [])

  const pendingSuggestions = suggestions.filter((s) => s.status === 'pendente')

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-8">
      {/* Top Banner / Welcome */}
      <section className="bg-gradient-to-r from-sky-100 via-sky-50 to-card rounded-3xl p-6 sm:p-8 text-slate-900 border border-sky-200 shadow-xs relative overflow-hidden">
        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-200/60 border border-sky-300 text-sky-900 text-xs font-medium backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>Ecossistema Mental Ativo</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Seu Cérebro Digital Integrado
          </h1>
          <p className="text-slate-700 text-sm sm:text-base leading-relaxed">
            Mapeie visualmente os módulos que compõem sua inteligência de trabalho, conecte canais
            de comunicação e use o agente de IA para delegar funções sem atrito cognitivo.
          </p>

          <div className="pt-2 flex flex-wrap gap-3">
            <Button
              asChild
              className="bg-indigo-500 hover:bg-indigo-400 text-white font-medium shadow-md transition-all hover:scale-[1.02]"
            >
              <Link to="/mapa">
                <Network className="mr-2 h-4 w-4" aria-hidden="true" />
                Explorar Editor de Mapa
              </Link>
            </Button>
            <Button
              asChild
              variant="secondary"
              className="bg-white hover:bg-sky-50 text-slate-900 border border-sky-200 font-medium backdrop-blur-sm"
            >
              <Link to="/chat">
                <MessageSquareCode className="mr-2 h-4 w-4" aria-hidden="true" />
                Conversar com o Agente
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="bg-transparent hover:bg-sky-50 text-slate-800 border-sky-300"
            >
              <Link to="/delegacoes">
                <GitCompareArrows className="mr-2 h-4 w-4" aria-hidden="true" />
                Ver Delegações
              </Link>
            </Button>
          </div>
        </div>

        {/* Ambient Decorative element */}
        <div
          aria-hidden="true"
          className="absolute -right-12 -bottom-12 w-80 h-80 bg-indigo-500/20 rounded-full blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute right-12 top-8 text-sky-900/5 pointer-events-none hidden md:block"
        >
          <Brain className="w-64 h-64" />
        </div>
      </section>

      {/* Metrics Row */}
      <section
        aria-label="Métricas do Cérebro Digital"
        className="grid grid-cols-2 md:grid-cols-4 gap-4"
      >
        <Card className="border-slate-200/80 bg-white shadow-xs">
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs font-medium text-slate-500">
              Partes (Módulos)
            </CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-bold text-slate-900">{modules.length}</span>
              <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
                <Layers className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <p className="text-xs text-slate-500">Nós do sistema neural</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white shadow-xs">
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs font-medium text-slate-500">
              Linhas Conectadas
            </CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-bold text-slate-900">{connections.length}</span>
              <div className="p-2 rounded-lg bg-sky-50 text-sky-600">
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <p className="text-xs text-slate-500">Vias de comunicação ativas</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white shadow-xs">
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs font-medium text-slate-500">
              Delegações Registradas
            </CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-bold text-slate-900">{delegations.length}</span>
              <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <p className="text-xs text-slate-500">Funções repassadas entre partes</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white shadow-xs">
          <CardHeader className="p-4 pb-2">
            <CardDescription className="text-xs font-medium text-slate-500">
              Sugestões Pendentes
            </CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-bold text-amber-600">{pendingSuggestions.length}</span>
              <div className="p-2 rounded-lg bg-amber-50 text-amber-600">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <p className="text-xs text-slate-500">Geradas pelo agente de regras</p>
          </CardContent>
        </Card>
      </section>

      {/* Main Grid: Modules list + AI Assistant Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Modules summary (2 cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Módulos do seu Cérebro Digital</h2>
              <p className="text-xs text-slate-500">
                Selecione qualquer parte para inspecionar conexões e delegações associadas
              </p>
            </div>
            <Button asChild size="sm" variant="outline" className="text-xs h-8">
              <Link to="/criar-modulo">
                <PlusCircle className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Nova Parte
              </Link>
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="list">
            {modules.map((mod) => {
              const connectedCount = connections.filter(
                (c) => c.fromModuleId === mod.id || c.toModuleId === mod.id,
              ).length
              const delegationsCount = delegations.filter(
                (d) => d.fromModuleId === mod.id || d.toModuleId === mod.id,
              ).length

              return (
                <Card
                  key={mod.id}
                  className="hover:border-indigo-300 hover:shadow-sm transition-all group border-slate-200"
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3.5 h-3.5 rounded-full shrink-0"
                          style={{ backgroundColor: mod.color || '#6366f1' }}
                          aria-hidden="true"
                        />
                        <h3 className="font-semibold text-slate-900 text-sm group-hover:text-indigo-600 transition-colors">
                          <Link
                            to={`/detalhes/${mod.id}`}
                            className="hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                          >
                            {mod.name}
                          </Link>
                        </h3>
                      </div>
                      <Badge variant="outline" className="text-[10px] font-normal shrink-0">
                        {mod.tags[0] || 'Módulo'}
                      </Badge>
                    </div>
                    <CardDescription className="text-xs text-indigo-700 font-medium line-clamp-1 mt-0.5">
                      {mod.functionName}
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="p-4 pt-1 space-y-3">
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                      {mod.description}
                    </p>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                      <span>{connectedCount} conexão(ões)</span>
                      <span>{delegationsCount} delegação(ões)</span>
                    </div>

                    <div className="flex justify-end pt-1">
                      <Button
                        asChild
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-indigo-600 hover:text-indigo-700 p-0 font-medium"
                      >
                        <Link to={`/detalhes/${mod.id}`}>
                          Ver detalhes
                          <ArrowRight className="ml-1 h-3 w-3" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>

        {/* Sidebar: AI Suggestions Quick Box & Shortcuts */}
        <div className="space-y-6">
          {/* AI Suggestions Box */}
          <Card className="border-indigo-200 bg-gradient-to-b from-indigo-50/70 to-white shadow-xs">
            <CardHeader className="p-5 pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-indigo-900 font-bold text-sm">
                  <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  <span>Sugestões da IA</span>
                </div>
                <Badge className="bg-indigo-600 text-white hover:bg-indigo-700 text-xs">
                  {pendingSuggestions.length} nova(s)
                </Badge>
              </div>
              <CardDescription className="text-xs text-slate-600">
                O agente analisa as conexões e delegações do cérebro para propor melhorias.
              </CardDescription>
            </CardHeader>

            <CardContent className="p-5 pt-0 space-y-3">
              {pendingSuggestions.length === 0 ? (
                <div className="text-center py-6 px-3 bg-white/60 rounded-xl border border-dashed border-slate-200">
                  <CheckCircle2
                    className="h-8 w-8 text-emerald-500 mx-auto mb-2"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-medium text-slate-700">
                    Todas as sugestões foram tratadas!
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Peça uma nova análise ao agente no chat a qualquer momento.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => requestAgentSuggestions()}
                    className="mt-3 text-xs h-7"
                  >
                    Gerar novas sugestões
                  </Button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {pendingSuggestions.slice(0, 2).map((sug) => (
                    <div
                      key={sug.id}
                      className="p-3 bg-white rounded-xl border border-indigo-100 shadow-2xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-900">
                        <span className="line-clamp-1">{sug.title}</span>
                        <Badge
                          variant={sug.type === 'connection' ? 'secondary' : 'default'}
                          className="text-[10px] shrink-0 capitalize ml-2"
                        >
                          {sug.type === 'connection' ? 'Conexão' : 'Delegação'}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-600 line-clamp-2">{sug.text}</p>
                    </div>
                  ))}

                  <div className="pt-2 flex flex-col gap-2">
                    <Button
                      asChild
                      className="w-full text-xs h-8 bg-indigo-600 hover:bg-indigo-700"
                    >
                      <Link to="/sugestoes">
                        Ver e aceitar sugestões ({pendingSuggestions.length})
                      </Link>
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Quick shortcuts card */}
          <Card className="border-slate-200 bg-white">
            <CardHeader className="p-5 pb-3">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <Activity className="h-4 w-4 text-slate-600" aria-hidden="true" />
                <span>Atalhos Rápidos</span>
              </div>
            </CardHeader>
            <CardContent className="p-5 pt-0 space-y-2 text-xs">
              <Link
                to="/mapa"
                className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 hover:bg-slate-50 hover:border-slate-200 transition-colors group"
              >
                <span className="font-medium text-slate-700 group-hover:text-indigo-600">
                  Arraste e ligue nós no Mapa
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600" />
              </Link>
              <Link
                to="/chat"
                className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 hover:bg-slate-50 hover:border-slate-200 transition-colors group"
              >
                <span className="font-medium text-slate-700 group-hover:text-indigo-600">
                  Pedir sugestões de integração ao Agente
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600" />
              </Link>
              <Link
                to="/delegacoes"
                className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 hover:bg-slate-50 hover:border-slate-200 transition-colors group"
              >
                <span className="font-medium text-slate-700 group-hover:text-indigo-600">
                  Ver tabela e resumo das delegações
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600" />
              </Link>
              <Link
                to="/configuracoes"
                className="flex items-center justify-between p-2.5 rounded-lg border border-slate-100 hover:bg-slate-50 hover:border-slate-200 transition-colors group"
              >
                <span className="font-medium text-slate-700 group-hover:text-indigo-600">
                  Ajustar modo de resposta (Detalhado / Direto)
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-indigo-600" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
