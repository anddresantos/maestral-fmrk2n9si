import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, NavLink, Link } from 'react-router-dom'
import {
  Brain,
  LayoutDashboard,
  Network,
  PlusCircle,
  MessageSquareCode,
  HardDrive,
  Sparkles,
  GitCompareArrows,
  GraduationCap,
  Settings as SettingsIcon,
  Mail,
  Cpu,
  Menu,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'

export default function Layout() {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const lastPath = useRef(pathname)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { suggestions, modules, connections } = useBrain()

  const pendingSuggestionsCount = suggestions.filter((s) => s.status === 'pendente').length

  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    window.scrollTo({ top: 0, behavior: 'instant' })
    mainRef.current?.focus({ preventScroll: true })
  }, [pathname])

  const navItems = [
    {
      to: '/',
      label: 'Painel',
      icon: LayoutDashboard,
      badge: null,
    },
    {
      to: '/mapa',
      label: 'Editor de Mapa',
      icon: Network,
      badge: `${connections.length}`,
    },
    {
      to: '/criar-modulo',
      label: 'Criar Módulo',
      icon: PlusCircle,
      badge: null,
    },
    {
      to: '/chat',
      label: 'Chat com o Agente',
      icon: MessageSquareCode,
      badge: null,
    },
    {
      to: '/agente-local',
      label: 'Arquivos',
      icon: HardDrive,
      badge: null,
    },
    {
      to: '/sugestoes',
      label: 'Sugestões',
      icon: Sparkles,
      badge: pendingSuggestionsCount > 0 ? `${pendingSuggestionsCount}` : null,
      badgeVariant: 'default' as const,
    },
    {
      to: '/delegacoes',
      label: 'Delegações',
      icon: GitCompareArrows,
      badge: null,
    },
    {
      to: '/aprendizado',
      label: 'Aprendizado',
      icon: GraduationCap,
      badge: null,
    },
    {
      to: '/cerebros-conectados',
      label: 'Cérebros Conectados',
      icon: Network,
      badge: null,
    },
    {
      to: '/correio',
      label: 'Correio',
      icon: Mail,
      badge: null,
    },
    {
      to: '/motor',
      label: 'Motor',
      icon: Cpu,
      badge: null,
    },
    {
      to: '/configuracoes',
      label: 'Configurações',
      icon: SettingsIcon,
      badge: null,
    },
  ]

  return (
    <div className="h-screen w-full flex flex-col overflow-hidden bg-slate-50 text-slate-900 antialiased">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:ring-2 focus:ring-ring focus:shadow-md"
      >
        Pular para o conteúdo principal
      </a>

      {/* Header global */}
      <header className="sticky top-0 z-40 border-b bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Mobile menu trigger — à esquerda do cabeçalho */}
          <div className="flex items-center gap-2 lg:hidden">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Abrir menu de navegação"
                  className="rounded-lg border-slate-200"
                >
                  <Menu className="h-5 w-5" aria-hidden="true" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="w-[85vw] max-w-xs p-6 bg-white flex flex-col justify-between"
              >
                <div>
                  <SheetHeader className="text-left mb-6">
                    <div className="flex items-center gap-2">
                      <div className="p-2 rounded-xl bg-indigo-600 text-white">
                        <Brain className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <SheetTitle className="text-base font-bold text-slate-900">
                        Cérebro Digital
                      </SheetTitle>
                    </div>
                  </SheetHeader>

                  <nav aria-label="Navegação móvel" className="flex flex-col gap-1.5">
                    {navItems.map((item) => {
                      const Icon = item.icon
                      return (
                        <NavLink
                          key={item.to}
                          to={item.to}
                          end={item.to === '/'}
                          onClick={() => setMobileMenuOpen(false)}
                          className={({ isActive }) =>
                            `flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                              isActive
                                ? 'bg-indigo-50 text-indigo-700 font-semibold'
                                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`
                          }
                        >
                          <div className="flex items-center gap-2.5">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            <span>{item.label}</span>
                          </div>
                          {item.badge && (
                            <Badge
                              variant={item.badgeVariant || 'secondary'}
                              className={`text-[11px] px-1.5 ${
                                item.badgeVariant === 'default'
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {item.badge}
                            </Badge>
                          )}
                        </NavLink>
                      )
                    })}
                  </nav>
                </div>

                <div className="pt-4 border-t border-slate-100 text-xs text-slate-500">
                  <p>Agente de Regras Local ativo</p>
                  <p className="mt-0.5">Sem envio externo de dados</p>
                </div>
              </SheetContent>
            </Sheet>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-2.5 font-bold text-lg tracking-tight text-slate-900 hover:text-indigo-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg px-1.5 py-1"
            >
              <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-sm flex items-center justify-center">
                <Brain className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="flex flex-col">
                <span className="leading-tight">Integração Cerebral</span>
                <span className="text-[11px] font-medium text-slate-500 leading-none">
                  Cérebro Digital & Agente IA
                </span>
              </div>
            </Link>

            <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/60 ml-2">
              {modules.length} partes ativas
            </span>
          </div>

          {/* Desktop Nav */}
          <nav aria-label="Navegação Principal" className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.badge && (
                    <Badge
                      variant={item.badgeVariant || 'secondary'}
                      className={`ml-1 text-[11px] h-4.5 px-1.5 rounded-full ${
                        item.badgeVariant === 'default'
                          ? 'bg-amber-500 hover:bg-amber-600 text-white animate-pulse'
                          : 'bg-slate-200/70 text-slate-700'
                      }`}
                    >
                      {item.badge}
                    </Badge>
                  )}
                </NavLink>
              )
            })}
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main
        id="main"
        ref={mainRef}
        tabIndex={-1}
        className="flex-1 flex flex-col min-h-0 overflow-y-auto focus:outline-none"
      >
        <Outlet />
      </main>

      {/* Footer simples e acessível */}
      <footer className="border-t bg-white py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Agente de Integração Cerebral</span>
            <span>•</span>
            <span>Visualização de conexões e delegação neural</span>
          </div>
          <div>Armazenamento local no navegador • 100% privado</div>
        </div>
      </footer>
    </div>
  )
}
