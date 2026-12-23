import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import { BrainProvider } from '@/context/BrainContext'
import Layout from './components/Layout'

// Páginas do Cérebro Digital
import Dashboard from '@/pages/Dashboard'
import Ajustes from '@/pages/Ajustes'
import MapEditor from '@/pages/MapEditor'
import CreateModule from '@/pages/CreateModule'
import ModuleDetails from '@/pages/ModuleDetails'
import AgentChat from '@/pages/AgentChat'
import AgenteLocal from '@/pages/AgenteLocal'
import Suggestions from '@/pages/Suggestions'
import Delegations from '@/pages/Delegations'
import Aprendizado from '@/pages/Aprendizado'
import CerebrosConectados from '@/pages/CerebrosConectados'
import Correio from '@/pages/Correio'
import Motor from '@/pages/Motor'
import Settings from '@/pages/Settings'
import NotFound from '@/pages/NotFound'

const App = () => (
  <BrowserRouter>
    <BrainProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner richColors position="top-right" />
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/mapa" element={<MapEditor />} />
            <Route path="/criar-modulo" element={<CreateModule />} />
            <Route path="/detalhes/:id" element={<ModuleDetails />} />
            <Route path="/chat" element={<AgentChat />} />
            <Route path="/agente-local" element={<AgenteLocal />} />
            <Route path="/sugestoes" element={<Suggestions />} />
            <Route path="/delegacoes" element={<Delegations />} />
            <Route path="/aprendizado" element={<Aprendizado />} />
            <Route path="/cerebros-conectados" element={<CerebrosConectados />} />
            <Route path="/correio" element={<Correio />} />
            <Route path="/motor" element={<Motor />} />
            <Route path="/configuracoes" element={<Settings />} />
            <Route path="/ajustes" element={<Ajustes />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </TooltipProvider>
    </BrainProvider>
  </BrowserRouter>
)

export default App
