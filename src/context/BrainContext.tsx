import React, { createContext, useContext, useEffect, useState } from 'react'
import {
  BrainModule,
  BrainConnection,
  BrainDelegation,
  AgentSuggestion,
  AgentSettings,
  ChatMessage,
} from '@/types/brain'
import {
  INITIAL_MODULES,
  INITIAL_CONNECTIONS,
  INITIAL_DELEGATIONS,
  INITIAL_SUGGESTIONS,
  INITIAL_SETTINGS,
  INITIAL_CHAT,
} from '@/data/seedData'
import { analyzeBrainWithRules } from '@/services/aiAgent'
import { toast } from 'sonner'

interface BrainContextType {
  modules: BrainModule[]
  connections: BrainConnection[]
  delegations: BrainDelegation[]
  suggestions: AgentSuggestion[]
  settings: AgentSettings
  chatMessages: ChatMessage[]
  isAgentThinking: boolean
  // Modules CRUD
  addModule: (moduleData: Omit<BrainModule, 'id'>) => string
  updateModule: (id: string, moduleData: Partial<BrainModule>) => void
  deleteModule: (id: string) => void
  updateModulePosition: (id: string, position: { x: number; y: number }) => void
  // Connections CRUD
  addConnection: (fromModuleId: string, toModuleId: string, label?: string) => boolean
  deleteConnection: (id: string) => void
  // Delegations CRUD
  addDelegation: (delegationData: Omit<BrainDelegation, 'id' | 'createdAt'>) => void
  updateDelegation: (id: string, delegationData: Partial<BrainDelegation>) => void
  deleteDelegation: (id: string) => void
  // Suggestions Actions
  acceptSuggestion: (suggestionId: string) => void
  rejectSuggestion: (suggestionId: string) => void
  editAndAcceptSuggestion: (
    suggestionId: string,
    customParams: {
      title?: string
      fromModuleId?: string
      toModuleId?: string
      labelOrTask?: string
      description?: string
    },
  ) => void
  // Settings Actions
  updateSettings: (newSettings: Partial<AgentSettings>) => void
  resetToDefault: () => void
  // Chat Actions
  sendMessageToAgent: (promptText: string) => Promise<void>
  requestAgentSuggestions: () => Promise<void>
}

const STORAGE_KEYS = {
  MODULES: 'cerebro_digital_modules_v1',
  CONNECTIONS: 'cerebro_digital_connections_v1',
  DELEGATIONS: 'cerebro_digital_delegations_v1',
  SUGGESTIONS: 'cerebro_digital_suggestions_v1',
  SETTINGS: 'cerebro_digital_settings_v1',
  CHAT: 'cerebro_digital_chat_v1',
}

const BrainContext = createContext<BrainContextType | undefined>(undefined)

export const BrainProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [modules, setModules] = useState<BrainModule[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.MODULES)
      return saved ? JSON.parse(saved) : INITIAL_MODULES
    } catch {
      return INITIAL_MODULES
    }
  })

  const [connections, setConnections] = useState<BrainConnection[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CONNECTIONS)
      return saved ? JSON.parse(saved) : INITIAL_CONNECTIONS
    } catch {
      return INITIAL_CONNECTIONS
    }
  })

  const [delegations, setDelegations] = useState<BrainDelegation[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.DELEGATIONS)
      return saved ? JSON.parse(saved) : INITIAL_DELEGATIONS
    } catch {
      return INITIAL_DELEGATIONS
    }
  })

  const [suggestions, setSuggestions] = useState<AgentSuggestion[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SUGGESTIONS)
      return saved ? JSON.parse(saved) : INITIAL_SUGGESTIONS
    } catch {
      return INITIAL_SUGGESTIONS
    }
  })

  const [settings, setSettings] = useState<AgentSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.SETTINGS)
      return saved ? JSON.parse(saved) : INITIAL_SETTINGS
    } catch {
      return INITIAL_SETTINGS
    }
  })

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CHAT)
      return saved ? JSON.parse(saved) : INITIAL_CHAT
    } catch {
      return INITIAL_CHAT
    }
  })

  const [isAgentThinking, setIsAgentThinking] = useState(false)

  // Sync to LocalStorage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.MODULES, JSON.stringify(modules))
  }, [modules])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CONNECTIONS, JSON.stringify(connections))
  }, [connections])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.DELEGATIONS, JSON.stringify(delegations))
  }, [delegations])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SUGGESTIONS, JSON.stringify(suggestions))
  }, [suggestions])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings))
  }, [settings])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CHAT, JSON.stringify(chatMessages))
  }, [chatMessages])

  // MODULES CRUD
  const addModule = (moduleData: Omit<BrainModule, 'id'>) => {
    const newId = `mod-${Date.now()}`
    const newMod: BrainModule = {
      ...moduleData,
      id: newId,
    }
    setModules((prev) => [...prev, newMod])
    toast.success(`Módulo "${newMod.name}" criado com sucesso!`)
    return newId
  }

  const updateModule = (id: string, moduleData: Partial<BrainModule>) => {
    setModules((prev) => prev.map((m) => (m.id === id ? { ...m, ...moduleData } : m)))
    toast.success('Módulo atualizado.')
  }

  const deleteModule = (id: string) => {
    const mod = modules.find((m) => m.id === id)
    setModules((prev) => prev.filter((m) => m.id !== id))
    // Cascade delete connections and delegations
    setConnections((prev) => prev.filter((c) => c.fromModuleId !== id && c.toModuleId !== id))
    setDelegations((prev) => prev.filter((d) => d.fromModuleId !== id && d.toModuleId !== id))
    setSuggestions((prev) => prev.filter((s) => s.fromModuleId !== id && s.toModuleId !== id))
    toast.success(`Módulo "${mod?.name || id}" e suas conexões foram removidos.`)
  }

  const updateModulePosition = (id: string, position: { x: number; y: number }) => {
    setModules((prev) => prev.map((m) => (m.id === id ? { ...m, position } : m)))
  }

  // CONNECTIONS CRUD
  const addConnection = (fromModuleId: string, toModuleId: string, label?: string): boolean => {
    if (fromModuleId === toModuleId) {
      toast.error('Não é possível conectar um módulo a ele mesmo.')
      return false
    }

    const exists = connections.some(
      (c) =>
        (c.fromModuleId === fromModuleId && c.toModuleId === toModuleId) ||
        (c.fromModuleId === toModuleId && c.toModuleId === fromModuleId),
    )

    if (exists) {
      toast.info('Já existe uma linha de conexão entre estes módulos.')
      return false
    }

    const newConn: BrainConnection = {
      id: `conn-${Date.now()}`,
      fromModuleId,
      toModuleId,
      label: label?.trim() || undefined,
      createdAt: new Date().toISOString(),
    }

    setConnections((prev) => [...prev, newConn])
    toast.success('Conexão estabelecida no mapa!')
    return true
  }

  const deleteConnection = (id: string) => {
    setConnections((prev) => prev.filter((c) => c.id !== id))
    toast.info('Conexão removida do mapa.')
  }

  // DELEGATIONS CRUD
  const addDelegation = (delegationData: Omit<BrainDelegation, 'id' | 'createdAt'>) => {
    const newDelegation: BrainDelegation = {
      ...delegationData,
      id: `del-${Date.now()}`,
      createdAt: new Date().toISOString(),
    }
    setDelegations((prev) => [...prev, newDelegation])

    // Se não houver conexão física no mapa entre ambos, conecta automaticamente para consistência
    const hasConn = connections.some(
      (c) =>
        (c.fromModuleId === delegationData.fromModuleId &&
          c.toModuleId === delegationData.toModuleId) ||
        (c.fromModuleId === delegationData.toModuleId &&
          c.toModuleId === delegationData.fromModuleId),
    )
    if (!hasConn) {
      setConnections((prev) => [
        ...prev,
        {
          id: `conn-auto-${Date.now()}`,
          fromModuleId: delegationData.fromModuleId,
          toModuleId: delegationData.toModuleId,
          label: `Delegação: ${delegationData.taskName}`,
          createdAt: new Date().toISOString(),
        },
      ])
    }

    toast.success(`Delegação "${newDelegation.taskName}" cadastrada com sucesso!`)
  }

  const updateDelegation = (id: string, delegationData: Partial<BrainDelegation>) => {
    setDelegations((prev) => prev.map((d) => (d.id === id ? { ...d, ...delegationData } : d)))
    toast.success('Delegação atualizada.')
  }

  const deleteDelegation = (id: string) => {
    setDelegations((prev) => prev.filter((d) => d.id !== id))
    toast.info('Delegação removida.')
  }

  // SUGGESTIONS ACTIONS
  const acceptSuggestion = (suggestionId: string) => {
    const sug = suggestions.find((s) => s.id === suggestionId)
    if (!sug) return

    if (sug.type === 'connection') {
      // Aplicar conexão automaticamente
      const hasConn = connections.some(
        (c) =>
          (c.fromModuleId === sug.fromModuleId && c.toModuleId === sug.toModuleId) ||
          (c.fromModuleId === sug.toModuleId && c.toModuleId === sug.fromModuleId),
      )
      if (!hasConn) {
        setConnections((prev) => [
          ...prev,
          {
            id: `conn-${Date.now()}`,
            fromModuleId: sug.fromModuleId,
            toModuleId: sug.toModuleId,
            label: sug.connectionLabel || 'Linha integrada',
            createdAt: new Date().toISOString(),
          },
        ])
      }
      toast.success(`Sugestão aceita! Conexão aplicada automaticamente ao mapa.`)
    } else if (sug.type === 'delegation') {
      // Aplicar delegação automaticamente
      const newDel: BrainDelegation = {
        id: `del-${Date.now()}`,
        fromModuleId: sug.fromModuleId,
        toModuleId: sug.toModuleId,
        taskName: sug.taskName || sug.title,
        description: sug.taskDescription || sug.text,
        status: 'ativa',
        createdAt: new Date().toISOString(),
      }
      setDelegations((prev) => [...prev, newDel])

      // Garante também a linha de conexão no mapa
      const hasConn = connections.some(
        (c) =>
          (c.fromModuleId === sug.fromModuleId && c.toModuleId === sug.toModuleId) ||
          (c.fromModuleId === sug.toModuleId && c.toModuleId === sug.fromModuleId),
      )
      if (!hasConn) {
        setConnections((prev) => [
          ...prev,
          {
            id: `conn-auto-${Date.now()}`,
            fromModuleId: sug.fromModuleId,
            toModuleId: sug.toModuleId,
            label: `Delegação: ${sug.taskName || 'Nova tarefa'}`,
            createdAt: new Date().toISOString(),
          },
        ])
      }
      toast.success(`Sugestão aceita! Delegação e linha aplicadas ao cérebro digital.`)
    }

    setSuggestions((prev) =>
      prev.map((s) => (s.id === suggestionId ? { ...s, status: 'aceita' } : s)),
    )
  }

  const rejectSuggestion = (suggestionId: string) => {
    setSuggestions((prev) =>
      prev.map((s) => (s.id === suggestionId ? { ...s, status: 'recusada' } : s)),
    )
    toast.info('Sugestão recusada.')
  }

  const editAndAcceptSuggestion = (
    suggestionId: string,
    customParams: {
      title?: string
      fromModuleId?: string
      toModuleId?: string
      labelOrTask?: string
      description?: string
    },
  ) => {
    const sug = suggestions.find((s) => s.id === suggestionId)
    if (!sug) return

    const effectiveFrom = customParams.fromModuleId || sug.fromModuleId
    const effectiveTo = customParams.toModuleId || sug.toModuleId

    if (sug.type === 'connection') {
      setConnections((prev) => [
        ...prev,
        {
          id: `conn-${Date.now()}`,
          fromModuleId: effectiveFrom,
          toModuleId: effectiveTo,
          label: customParams.labelOrTask || sug.connectionLabel || 'Conexão personalizada',
          createdAt: new Date().toISOString(),
        },
      ])
      toast.success('Conexão ajustada e aplicada ao mapa!')
    } else {
      setDelegations((prev) => [
        ...prev,
        {
          id: `del-${Date.now()}`,
          fromModuleId: effectiveFrom,
          toModuleId: effectiveTo,
          taskName: customParams.labelOrTask || sug.taskName || customParams.title || sug.title,
          description: customParams.description || sug.taskDescription || sug.text,
          status: 'ativa',
          createdAt: new Date().toISOString(),
        },
      ])
      // Garante linha no mapa
      setConnections((prev) => [
        ...prev,
        {
          id: `conn-${Date.now()}`,
          fromModuleId: effectiveFrom,
          toModuleId: effectiveTo,
          label: `Delegação: ${customParams.labelOrTask || 'Tarefa'}`,
          createdAt: new Date().toISOString(),
        },
      ])
      toast.success('Delegação ajustada e aplicada com sucesso!')
    }

    setSuggestions((prev) =>
      prev.map((s) =>
        s.id === suggestionId
          ? {
              ...s,
              status: 'aceita',
              title: customParams.title || s.title,
              text: customParams.description || s.text,
            }
          : s,
      ),
    )
  }

  // SETTINGS ACTIONS
  const updateSettings = (newSettings: Partial<AgentSettings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }))
    toast.success('Configurações do agente salvas!')
  }

  const resetToDefault = () => {
    setModules(INITIAL_MODULES)
    setConnections(INITIAL_CONNECTIONS)
    setDelegations(INITIAL_DELEGATIONS)
    setSuggestions(INITIAL_SUGGESTIONS)
    setSettings(INITIAL_SETTINGS)
    setChatMessages(INITIAL_CHAT)
    localStorage.removeItem(STORAGE_KEYS.MODULES)
    localStorage.removeItem(STORAGE_KEYS.CONNECTIONS)
    localStorage.removeItem(STORAGE_KEYS.DELEGATIONS)
    localStorage.removeItem(STORAGE_KEYS.SUGGESTIONS)
    localStorage.removeItem(STORAGE_KEYS.SETTINGS)
    localStorage.removeItem(STORAGE_KEYS.CHAT)
    toast.success('Cérebro digital restaurado para o exemplo original!')
  }

  // CHAT ACTIONS
  const sendMessageToAgent = async (promptText: string) => {
    if (!promptText.trim()) return

    const userMsg: ChatMessage = {
      id: `chat-usr-${Date.now()}`,
      sender: 'user',
      text: promptText,
      timestamp: new Date().toISOString(),
    }

    setChatMessages((prev) => [...prev, userMsg])
    setIsAgentThinking(true)

    // Simula tempo de raciocínio da lógica de regras local (UX suave)
    await new Promise((resolve) => setTimeout(resolve, 600))

    const { replyText, newSuggestions } = analyzeBrainWithRules(
      promptText,
      modules,
      connections,
      delegations,
      settings,
      suggestions,
    )

    if (newSuggestions.length > 0) {
      setSuggestions((prev) => [...newSuggestions, ...prev])
    }

    const agentMsg: ChatMessage = {
      id: `chat-agt-${Date.now()}`,
      sender: 'agent',
      text: replyText,
      timestamp: new Date().toISOString(),
      suggestionIds: newSuggestions.map((s) => s.id),
    }

    setChatMessages((prev) => [...prev, agentMsg])
    setIsAgentThinking(false)
  }

  const requestAgentSuggestions = async () => {
    await sendMessageToAgent(
      'Por favor, faça uma análise geral e sugira novas conexões e delegações para o meu cérebro digital.',
    )
  }

  return (
    <BrainContext.Provider
      value={{
        modules,
        connections,
        delegations,
        suggestions,
        settings,
        chatMessages,
        isAgentThinking,
        addModule,
        updateModule,
        deleteModule,
        updateModulePosition,
        addConnection,
        deleteConnection,
        addDelegation,
        updateDelegation,
        deleteDelegation,
        acceptSuggestion,
        rejectSuggestion,
        editAndAcceptSuggestion,
        updateSettings,
        resetToDefault,
        sendMessageToAgent,
        requestAgentSuggestions,
      }}
    >
      {children}
    </BrainContext.Provider>
  )
}

export function useBrain() {
  const context = useContext(BrainContext)
  if (!context) {
    throw new Error('useBrain deve ser utilizado dentro de um BrainProvider')
  }
  return context
}
