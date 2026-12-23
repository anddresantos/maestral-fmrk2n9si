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
  X,
  SlidersHorizontal,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'

export default function Layout() {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const lastPath = useRef(pathname)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { suggestions, modules } = useBrain()

  const pendingSuggestionsCount = suggestions.filter((s) => s.status === 'pendente').length

  useEffect(() => {
    if (lastPath.current === pathname) return
    lastPath.current = pathname
    mainRef.current?.scrollTo({ top: 0, behavior: 'instant' })
    mainRef.current?.focus({ preventScroll: true })
  }, [pathname])

  const navItems = [
    { to: '/', label: 'Painel', icon: LayoutDashboard, badge: null },
    { to: '/mapa', label: 'Editor de Mapa', icon: Network, badge: `${modules.length}` },
    { to: '/criar-modulo', label: 'Criar Módulo', icon: PlusCircle, badge: null },
    { to: '/chat', label: 'Chat com o Agente', icon: MessageSquareCode, badge: null },
    { to: '/agente-local', label: 'Arquivos', icon: HardDrive, badge: null },
    {
      to: '/sugestoes',
      label: 'Sugestões',
      icon: Sparkles,
      badge: pendingSuggestionsCount > 0 ? `${pendingSuggestionsCount}` : null,
      badgeVariant: 'default' as const,
    },
    { to: '/delegacoes', label: 'Delegações', icon: GitCompareArrows, badge: null },
    { to: '/aprendizado', label: 'Aprendizado', icon: GraduationCap, badge: null },
    { to: '/cerebros-conectados', label: 'Cérebros Conectados', icon: Network, badge: null },
    { to: '/correio', label: 'Correio', icon: Mail, badge: null },
    { to: '/motor', label: 'Motor', icon: Cpu, badge: null },
    { to: '/ajustes', label: 'Ajustes', icon: SlidersHorizontal, badge: null },
    { to: '/configuracoes', label: 'Configurações', icon: SettingsIcon, badge: null },
  ]

  const NavList = ({ onNavigate }: { onNavigate?: () => void }) => (
    <nav aria-label="Navegação Principal" className="flex flex-col gap-0.5">
      {navItems.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isActive
                  ? 'bg-indigo-50 text-indigo-700 font-semibold'
                  : 'text-slate-600 font-medium hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
            {item.badge && (
              <Badge
                variant={item.badgeVariant || 'secondary'}
                className={`ml-auto text-[11px] h-5 px-1.5 rounded-full ${
                  item.badgeVariant === 'default'
                    ? 'bg-amber-500 text-white'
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
  )

  const Brand = ({ onNavigate }: { onNavigate?: () => void }) => (
    <Link
      to="/"
      onClick={onNavigate}
      className="flex items-center gap-2.5 font-bold text-slate-900 hover:text-indigo-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg px-1 py-1"
    >
      <div className="p-2 rounded-xl bg-indigo-600 text-white shadow-sm flex items-center justify-center shrink-0">
        <Brain className="h-5 w-5" aria-hidden="true" />
      </div>
      <div className="flex flex-col min-w-0">
        <span className="leading-tight truncate">Integração Cerebral</span>
        <span className="text-[11px] font-medium text-slate-500 leading-none truncate">
          Cérebro Digital & Agente IA
        </span>
      </div>
    </Link>
  )

  return (
    <div className="h-screen w-full flex overflow-hidden bg-slate-50 text-slate-900 antialiased">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:ring-2 focus:ring-ring focus:shadow-md"
      >
        Pular para o conteúdo principal
      </a>

      {/* Menu lateral — sempre visível no desktop, com todos os itens */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="px-3 py-3 border-b border-slate-100 flex items-center gap-2">
          <Brand />
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 shrink-0 text-slate-400 hover:text-slate-700"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Mais opções"
          >
            <Menu className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 px-2 py-3">
          <NavList />
        </div>

        <div className="px-3 py-3 border-t border-slate-100 space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/60">
            {modules.length} partes ativas
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            Cérebro local, no seu navegador. Nada sai da máquina.
          </p>
        </div>
      </aside>

      {/* Conteúdo */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Barra só do celular */}
        <header className="lg:hidden shrink-0 border-b bg-white px-3 h-14 flex items-center justify-between gap-2">
          <Brand />
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="Abrir menu de navegação"
                className="rounded-lg border-slate-200 shrink-0"
              >
                <Menu className="h-5 w-5" aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[85vw] max-w-xs p-4 bg-white flex flex-col">
              <SheetTitle className="text-sm font-semibold text-slate-500 mb-3 flex items-center justify-between">
                Menu
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fechar menu"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </SheetTitle>
              <div className="flex-1 overflow-y-auto min-h-0">
                <NavList onNavigate={() => setMobileMenuOpen(false)} />
              </div>
              <div className="pt-3 border-t border-slate-100">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                  {modules.length} partes ativas
                </span>
              </div>
            </SheetContent>
          </Sheet>
        </header>

        <main
          id="main"
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 flex flex-col min-h-0 overflow-y-auto focus:outline-none"
        >
          <Outlet />
        </main>

        <footer className="shrink-0 border-t bg-white py-2.5 px-4 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="font-medium text-slate-600">Agente de Integração Cerebral</span>
          <span>Dados no seu navegador • 100% privado</span>
        </footer>
      </div>
    </div>
  )
}
