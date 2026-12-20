import React, { createContext, useContext, useEffect, useMemo, useState } from 'react'
import {
  BrainModule,
  BrainConnection,
  BrainDelegation,
  AgentSuggestion,
  AgentSettings,
  ChatMessage,
  LearningTopic,
  BrainSnapshot,
  LinkedBrain,
  CrossBrainBridge,
  MailReceipt,
} from '@/types/brain'
import {
  INITIAL_MODULES,
  INITIAL_CONNECTIONS,
  INITIAL_DELEGATIONS,
  INITIAL_SUGGESTIONS,
  INITIAL_SETTINGS,
  INITIAL_CHAT,
  INITIAL_LEARNING_TOPICS,
  COMPANION_BRAIN_TEMPLATE,
} from '@/data/seedData'
import {
  ACTIVE_BRAIN_ID,
  ActiveBrainState,
  STORAGE_KEYS,
  buildBridge,
  buildSnapshot,
  downloadSnapshot,
  namespaceSnapshotState,
  readSnapshotFile,
  snapshotToLinkedBrain,
} from '@/context/brainNetwork'
import { analyzeBrainWithRules } from '@/services/aiAgent'
import {
  MAIL_MEMORY_LIMIT,
  executeMailbox,
  MailboxResult,
  MailboxState,
} from '@/services/mailExecutor'
import { getAllowedSenders } from '@/services/mailCarrier'
import { syncRemoteMailbox } from '@/services/correioRemoto'
import { toast } from 'sonner'
import { carregarEstado, salvarEstado } from '@/lib/pocketbase/brainStore'
import {
  applyAcceptedSuggestion,
  applyEditedSuggestion,
  SuggestionBundle,
} from '@/context/suggestionActions'

interface BrainContextType {
  activeBrainId: string
  activeBrainName: string
  modules: BrainModule[]
  connections: BrainConnection[]
  delegations: BrainDelegation[]
  learningTopics: LearningTopic[]
  suggestions: AgentSuggestion[]
  settings: AgentSettings
  chatMessages: ChatMessage[]
  isAgentThinking: boolean
  linkedBrains: LinkedBrain[]
  bridges: CrossBrainBridge[]
  mailMemory: MailReceipt[]
  addModule: (moduleData: Omit<BrainModule, 'id'>) => string
  updateModule: (id: string, moduleData: Partial<BrainModule>) => void
  deleteModule: (id: string) => void
  updateModulePosition: (id: string, position: { x: number; y: number }) => void
  addConnection: (fromModuleId: string, toModuleId: string, label?: string) => boolean
  deleteConnection: (id: string) => void
  addDelegation: (delegationData: Omit<BrainDelegation, 'id' | 'createdAt'>) => void
  updateDelegation: (id: string, delegationData: Partial<BrainDelegation>) => void
  deleteDelegation: (id: string) => void
  addLearningTopic: (topicData: {
    title: string
    moduleId: string
    level?: LearningTopic['level']
  }) => void
  registerStudySession: (topicId: string, increment?: number) => void
  updateLearningTopic: (topicId: string, data: Partial<LearningTopic>) => void
  completeLearningTopic: (topicId: string) => void
  deleteLearningTopic: (topicId: string) => void
  pairCompanionBrain: () => void
  importBrainFromFile: (file: File) => Promise<void>
  exportActiveBrain: () => void
  unpairBrain: (brainId: string) => void
  setActiveBrain: (brainId: string) => void
  addBridge: (
    toBrainId: string,
    fromModuleId: string,
    toModuleId: string,
    purpose: string,
    label?: string,
  ) => void
  removeBridge: (bridgeId: string) => void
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
  updateSettings: (newSettings: Partial<AgentSettings>) => void
  resetToDefault: () => void
  sendMessageToAgent: (promptText: string) => Promise<void>
  requestAgentSuggestions: () => Promise<void>
  processInbox: (text: string) => MailReceipt[]
  runMailbox: (text: string) => MailboxResult
  syncCorreio: () => Promise<MailReceipt[]>
}

const BrainContext = createContext<BrainContextType | undefined>(undefined)

function loadJSON<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key)
    return saved ? (JSON.parse(saved) as T) : fallback
  } catch {
    return fallback
  }
}

function saveJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // storage indisponível: o app segue funcionando apenas em memória
  }
}

export const BrainProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeBrainId, setActiveBrainIdState] = useState<string>(() =>
    loadJSON<string>(STORAGE_KEYS.ACTIVE_BRAIN, ACTIVE_BRAIN_ID),
  )
  const [modules, setModules] = useState<BrainModule[]>(() =>
    loadJSON(STORAGE_KEYS.MODULES, INITIAL_MODULES),
  )
  const [connections, setConnections] = useState<BrainConnection[]>(() =>
    loadJSON(STORAGE_KEYS.CONNECTIONS, INITIAL_CONNECTIONS),
  )
  const [delegations, setDelegations] = useState<BrainDelegation[]>(() =>
    loadJSON(STORAGE_KEYS.DELEGATIONS, INITIAL_DELEGATIONS),
  )
  const [learningTopics, setLearningTopics] = useState<LearningTopic[]>(() =>
    loadJSON(STORAGE_KEYS.TOPICS, INITIAL_LEARNING_TOPICS),
  )
  const [suggestions, setSuggestions] = useState<AgentSuggestion[]>(() =>
    loadJSON(STORAGE_KEYS.SUGGESTIONS, INITIAL_SUGGESTIONS),
  )
  const [settings, setSettings] = useState<AgentSettings>(() =>
    loadJSON(STORAGE_KEYS.SETTINGS, INITIAL_SETTINGS),
  )
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() =>
    loadJSON(STORAGE_KEYS.CHAT, INITIAL_CHAT),
  )
  const [linkedBrains, setLinkedBrains] = useState<LinkedBrain[]>(() =>
    loadJSON(STORAGE_KEYS.LINKED_BRAINS, []),
  )
  const [bridges, setBridges] = useState<CrossBrainBridge[]>(() =>
    loadJSON(STORAGE_KEYS.BRIDGES, []),
  )
  const [mailMemory, setMailMemory] = useState<MailReceipt[]>(() =>
    loadJSON<MailReceipt[]>(STORAGE_KEYS.MAIL_MEMORY, []),
  )
  const [isAgentThinking, setIsAgentThinking] = useState(false)
  // true depois que o backend respondeu (ou falhou) na primeira carga.
  // Enquanto false, NADA é gravado: senão o estado semente do navegador
  // sobrescreveria o cérebro que já está no servidor.
  const [hidratado, setHidratado] = useState(false)
  const [sincronia, setSincronia] = useState<'local' | 'remoto' | 'erro'>('local')

  useEffect(() => saveJSON(STORAGE_KEYS.ACTIVE_BRAIN, activeBrainId), [activeBrainId])
  useEffect(() => saveJSON(STORAGE_KEYS.MODULES, modules), [modules])
  useEffect(() => saveJSON(STORAGE_KEYS.CONNECTIONS, connections), [connections])
  useEffect(() => saveJSON(STORAGE_KEYS.DELEGATIONS, delegations), [delegations])
  useEffect(() => saveJSON(STORAGE_KEYS.TOPICS, learningTopics), [learningTopics])
  useEffect(() => saveJSON(STORAGE_KEYS.SUGGESTIONS, suggestions), [suggestions])
  useEffect(() => saveJSON(STORAGE_KEYS.SETTINGS, settings), [settings])
  useEffect(() => saveJSON(STORAGE_KEYS.CHAT, chatMessages), [chatMessages])
  useEffect(() => saveJSON(STORAGE_KEYS.LINKED_BRAINS, linkedBrains), [linkedBrains])
  useEffect(() => saveJSON(STORAGE_KEYS.BRIDGES, bridges), [bridges])
  useEffect(() => saveJSON(STORAGE_KEYS.MAIL_MEMORY, mailMemory), [mailMemory])

  // ---- carga inicial do backend (fonte da verdade quando existe) ----
  useEffect(() => {
    let ativo = true
    carregarEstado()
      .then((remoto) => {
        if (!ativo) return
        if (remoto) {
          const e = remoto.estado
          if (typeof e.activeBrainId === 'string') setActiveBrainIdState(e.activeBrainId)
          if (Array.isArray(e.modules)) setModules(e.modules)
          if (Array.isArray(e.connections)) setConnections(e.connections)
          if (Array.isArray(e.delegations)) setDelegations(e.delegations)
          if (Array.isArray(e.learningTopics)) setLearningTopics(e.learningTopics)
          if (Array.isArray(e.suggestions)) setSuggestions(e.suggestions)
          if (e.settings) setSettings(e.settings)
          if (Array.isArray(e.chatMessages)) setChatMessages(e.chatMessages)
          if (Array.isArray(e.linkedBrains)) setLinkedBrains(e.linkedBrains)
          if (Array.isArray(e.bridges)) setBridges(e.bridges)
          if (Array.isArray(e.mailMemory)) setMailMemory(e.mailMemory)
          setSincronia('remoto')
          toast.success('Cérebro carregado do servidor.')
        } else {
          // Primeira vez: grava o estado atual (semente) no backend.
          setSincronia('local')
        }
        setHidratado(true)
      })
      .catch(() => {
        if (!ativo) return
        setSincronia('erro')
        setHidratado(true)
        toast.warning('Backend fora do ar — usando o que está no navegador.')
      })
    return () => {
      ativo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- gravação no backend (agrupada para não gravar a cada tecla) ----
  useEffect(() => {
    if (!hidratado) return
    const estado = {
      activeBrainId,
      modules,
      connections,
      delegations,
      learningTopics,
      suggestions,
      settings,
      chatMessages,
      linkedBrains,
      bridges,
      mailMemory,
    }
    const timer = setTimeout(() => {
      salvarEstado(estado).then((ok) => {
        setSincronia(ok ? 'remoto' : 'erro')
      })
    }, 800)
    return () => clearTimeout(timer)
  }, [
    hidratado,
    activeBrainId,
    modules,
    connections,
    delegations,
    learningTopics,
    suggestions,
    settings,
    chatMessages,
    linkedBrains,
    bridges,
    mailMemory,
  ])

  const activeBrainName =
    linkedBrains.find((b) => b.id === activeBrainId)?.name || 'Meu Cérebro Digital'

  const uid = (prefix: string) =>
    `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

  // ---------- MÓDULOS ----------
  const addModule = (moduleData: Omit<BrainModule, 'id'>) => {
    const newId = uid('mod')
    setModules((prev) => [...prev, { ...moduleData, id: newId }])
    toast.success(`Módulo "${moduleData.name}" criado com sucesso!`)
    return newId
  }

  const updateModule = (id: string, moduleData: Partial<BrainModule>) => {
    setModules((prev) => prev.map((m) => (m.id === id ? { ...m, ...moduleData } : m)))
    toast.success('Módulo atualizado.')
  }

  const deleteModule = (id: string) => {
    const mod = modules.find((m) => m.id === id)
    setModules((prev) => prev.filter((m) => m.id !== id))
    setConnections((prev) => prev.filter((c) => c.fromModuleId !== id && c.toModuleId !== id))
    setDelegations((prev) => prev.filter((d) => d.fromModuleId !== id && d.toModuleId !== id))
    setLearningTopics((prev) => prev.filter((t) => t.moduleId !== id))
    setSuggestions((prev) => prev.filter((s) => s.fromModuleId !== id && s.toModuleId !== id))
    toast.success(`Módulo "${mod?.name || id}" e seus vínculos foram removidos.`)
  }

  const updateModulePosition = (id: string, position: { x: number; y: number }) => {
    setModules((prev) => prev.map((m) => (m.id === id ? { ...m, position } : m)))
  }

  // ---------- CONEXÕES ----------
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
    setConnections((prev) => [
      ...prev,
      {
        id: uid('conn'),
        fromModuleId,
        toModuleId,
        label: label?.trim() || undefined,
        createdAt: new Date().toISOString(),
      },
    ])
    toast.success('Conexão estabelecida no mapa!')
    return true
  }

  const deleteConnection = (id: string) => {
    setConnections((prev) => prev.filter((c) => c.id !== id))
    toast.info('Conexão removida do mapa.')
  }

  // ---------- DELEGAÇÕES ----------
  const addDelegation = (delegationData: Omit<BrainDelegation, 'id' | 'createdAt'>) => {
    const newDelegation: BrainDelegation = {
      ...delegationData,
      id: uid('del'),
      createdAt: new Date().toISOString(),
    }
    setDelegations((prev) => [...prev, newDelegation])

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
          id: uid('conn-auto'),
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

  // ---------- APRENDIZADO ----------
  const addLearningTopic = (topicData: {
    title: string
    moduleId: string
    level?: LearningTopic['level']
  }) => {
    const newTopic: LearningTopic = {
      id: uid('top'),
      moduleId: topicData.moduleId,
      title: topicData.title.trim(),
      level: topicData.level || 'iniciante',
      progress: 0,
      sessions: 0,
      lastStudiedAt: null,
      status: 'em-andamento',
      notes: '',
      createdAt: new Date().toISOString(),
    }
    setLearningTopics((prev) => [...prev, newTopic])
    toast.success(`Tema "${newTopic.title}" adicionado ao aprendizado!`)
  }

  const registerStudySession = (topicId: string, increment = 8, _ownerModuleId?: string) => {
    const topic = learningTopics.find((t) => t.id === topicId)
    setLearningTopics((prev) =>
      prev.map((t) =>
        t.id === topicId
          ? {
              ...t,
              lastStudiedAt: new Date().toISOString(),
              sessions: t.sessions + 1,
              progress: Math.min(100, t.progress + increment),
              status: t.progress + increment >= 100 ? 'concluido' : t.status,
            }
          : t,
      ),
    )
    // O progresso da parte responsável avança junto com o estudo do tema
    if (topic) {
      setModules((prev) =>
        prev.map((m) =>
          m.id === topic.moduleId
            ? { ...m, progress: Math.min(100, (m.progress ?? 0) + increment) }
            : m,
        ),
      )
    }
    toast.success('Sessão de estudo registrada! Progresso atualizado.')
  }

  const updateLearningTopic = (topicId: string, data: Partial<LearningTopic>) => {
    setLearningTopics((prev) => prev.map((t) => (t.id === topicId ? { ...t, ...data } : t)))
  }

  const completeLearningTopic = (topicId: string, _ownerModuleId?: string) => {
    setLearningTopics((prev) =>
      prev.map((t) =>
        t.id === topicId
          ? { ...t, status: 'concluido' as LearningTopic['status'], progress: 100 }
          : t,
      ),
    )
    const topic = learningTopics.find((t) => t.id === topicId)
    if (topic) {
      setModules((prev) => prev.map((m) => (m.id === topic.moduleId ? { ...m, progress: 100 } : m)))
    }
    toast.success('Tema concluído! 🎉')
  }

  const deleteLearningTopic = (topicId: string) => {
    setLearningTopics((prev) => prev.filter((t) => t.id !== topicId))
    toast.info('Tema de aprendizado removido.')
  }

  // ---------- PAREAMENTO E REDE ----------
  const pairCompanionBrain = () => {
    if (linkedBrains.some((b) => b.id === COMPANION_BRAIN_TEMPLATE.id)) {
      toast.info('O Cérebro Companheiro já está pareado.')
      return
    }
    const linked: LinkedBrain = {
      id: COMPANION_BRAIN_TEMPLATE.id,
      name: COMPANION_BRAIN_TEMPLATE.name,
      description: COMPANION_BRAIN_TEMPLATE.description,
      kind: 'companheiro',
      origin: 'companheiro',
      pairedAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString(),
      state: COMPANION_BRAIN_TEMPLATE.state,
    }
    setLinkedBrains((prev) => [...prev, linked])
    toast.success(`Pareamento feito: ${linked.name} agora faz parte da sua rede.`)
  }

  const importBrainFromFile = async (file: File) => {
    try {
      const state = await readSnapshotFile(file)
      const namespaced = namespaceSnapshotState(state, `import-${Date.now()}`)
      const linked: LinkedBrain = {
        id: namespaced.modules[0]?.id.split('__')[0] || `import-${Date.now()}`,
        name: `Cérebro Importado (${namespaced.modules.length} partes)`,
        description:
          'Cérebro pareado por importação de arquivo .json — traz seu próprio mapa, temas e histórico para troca via pontes.',
        kind: 'importado',
        origin: 'importado',
        pairedAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
        state: namespaced,
      }
      setLinkedBrains((prev) => [...prev, linked])
      toast.success(`Cérebro "${linked.name}" importado e pareado!`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha ao importar o cérebro.')
    }
  }

  const exportActiveBrain = () => {
    const snapshot = buildSnapshot(
      { modules, connections, delegations, learningTopics, suggestions, settings, chatMessages },
      activeBrainId,
      activeBrainName,
    )
    downloadSnapshot(
      snapshot,
      `cerebro-${activeBrainName}-${new Date().toISOString().slice(0, 10)}.json`,
    )
    toast.success('Snapshot do cérebro ativo exportado como .json!')
  }

  const unpairBrain = (brainId: string) => {
    const brain = linkedBrains.find((b) => b.id === brainId)
    if (!brain) return
    setBridges((prev) => prev.filter((b) => b.fromBrainId !== brainId && b.toBrainId !== brainId))
    setLinkedBrains((prev) => prev.filter((b) => b.id !== brainId))
    if (activeBrainId === brainId) setActiveBrainIdState(ACTIVE_BRAIN_ID)
    toast.info(`Pareamento com "${brain.name}" desfeito e pontes removidas.`)
  }

  const setActiveBrain = (brainId: string) => {
    if (brainId === activeBrainId) return

    // Guarda o estado atual na fatia do cérebro que está saindo
    if (activeBrainId !== ACTIVE_BRAIN_ID) {
      const stateSnapshot = buildSnapshot(
        { modules, connections, delegations, learningTopics, suggestions, settings, chatMessages },
        activeBrainId,
        activeBrainName,
      )
      setLinkedBrains((prev) =>
        prev.map((b) =>
          b.id === activeBrainId
            ? { ...b, state: stateSnapshot, lastActiveAt: new Date().toISOString() }
            : b,
        ),
      )
    }

    if (brainId === ACTIVE_BRAIN_ID) {
      setModules(INITIAL_MODULES)
      setConnections(INITIAL_CONNECTIONS)
      setDelegations(INITIAL_DELEGATIONS)
      setLearningTopics(INITIAL_LEARNING_TOPICS)
      setSuggestions(INITIAL_SUGGESTIONS)
      setSettings(INITIAL_SETTINGS)
      setChatMessages(INITIAL_CHAT)
      setActiveBrainIdState(ACTIVE_BRAIN_ID)
      toast.success('Agora você está no seu cérebro principal.')
      return
    }

    const target = linkedBrains.find((b) => b.id === brainId)
    if (!target) {
      toast.error('Cérebro não encontrado na rede.')
      return
    }
    setModules(target.state.modules)
    setConnections(target.state.connections)
    setDelegations(target.state.delegations)
    setLearningTopics(target.state.learningTopics || [])
    setSuggestions(target.state.suggestions || [])
    setSettings(target.state.settings || INITIAL_SETTINGS)
    setChatMessages(target.state.chatMessages || [])
    setActiveBrainIdState(brainId)
    setLinkedBrains((prev) =>
      prev.map((b) => (b.id === brainId ? { ...b, lastActiveAt: new Date().toISOString() } : b)),
    )
    toast.success(`Cérebro ativo agora é: ${target.name}`)
  }

  const addBridge = (
    toBrainId: string,
    fromModuleId: string,
    toModuleId: string,
    purpose: string,
    label?: string,
  ) => {
    if (!linkedBrains.some((b) => b.id === toBrainId)) {
      toast.error('Pare um cérebro antes de criar uma ponte.')
      return
    }
    setBridges((prev) => [
      ...prev,
      buildBridge(activeBrainId, toBrainId, fromModuleId, toModuleId, purpose, label),
    ])
    toast.success('Ponte criada entre os cérebros!')
  }

  const removeBridge = (bridgeId: string) => {
    setBridges((prev) => prev.filter((b) => b.id !== bridgeId))
    toast.info('Ponte removida.')
  }

  // ---------- SUGESTÕES ----------
  const acceptSuggestion = (suggestionId: string) => {
    const sug = suggestions.find((s) => s.id === suggestionId)
    if (!sug) return

    const bundle: SuggestionBundle = {
      modules,
      learningTopics,
      setModules,
      setConnections,
      setDelegations,
      setLearningTopics,
      registerStudySession,
      completeLearningTopic,
    }
    applyAcceptedSuggestion(sug, bundle)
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

    const bundle: SuggestionBundle = {
      modules,
      learningTopics,
      setModules,
      setConnections,
      setDelegations,
      setLearningTopics,
      registerStudySession,
      completeLearningTopic,
    }
    applyEditedSuggestion(sug, customParams, bundle)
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

  // ---------- CONFIGURAÇÕES ----------
  const updateSettings = (newSettings: Partial<AgentSettings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }))
    toast.success('Configurações do agente salvas!')
  }

  const resetToDefault = () => {
    setModules(INITIAL_MODULES)
    setConnections(INITIAL_CONNECTIONS)
    setDelegations(INITIAL_DELEGATIONS)
    setLearningTopics(INITIAL_LEARNING_TOPICS)
    setSuggestions(INITIAL_SUGGESTIONS)
    setSettings(INITIAL_SETTINGS)
    setChatMessages(INITIAL_CHAT)
    ;(
      [
        STORAGE_KEYS.MODULES,
        STORAGE_KEYS.CONNECTIONS,
        STORAGE_KEYS.DELEGATIONS,
        STORAGE_KEYS.TOPICS,
        STORAGE_KEYS.SUGGESTIONS,
        STORAGE_KEYS.SETTINGS,
        STORAGE_KEYS.CHAT,
      ] as const
    ).forEach((k) => localStorage.removeItem(k))
    toast.success('Cérebro digital restaurado para o exemplo original!')
  }

  // ---------- CORREIO (cartas da IA carteiro) ----------
  // Executa um lote de cartas no estado atual. Usado pela página Correio
  // (processInbox) e pelo Motor (/motor), que precisa do estado resultante.
  const runMailbox = (text: string): MailboxResult => {
    const result = executeMailbox(
      text,
      getAllowedSenders(settings),
      { modules, connections, delegations, learningTopics, suggestions },
      settings,
    )
    setModules(result.state.modules)
    setConnections(result.state.connections)
    setDelegations(result.state.delegations)
    setLearningTopics(result.state.learningTopics)
    setSuggestions(result.state.suggestions)

    const executed = result.receipts.filter((r) => r.status === 'executado')
    if (executed.length > 0) {
      setMailMemory((prev) => [...executed, ...prev].slice(0, MAIL_MEMORY_LIMIT))
    }
    if (result.receipts.length === 0) {
      toast.info('Nenhuma carta encontrada no texto colado.')
    } else {
      const refused = result.receipts.length - executed.length
      toast.success(
        `${executed.length} carta(s) executada(s)${refused > 0 ? `, ${refused} recusada(s)` : ''}.`,
      )
    }
    return result
  }

  const processInbox = (text: string): MailReceipt[] => runMailbox(text).receipts

  // ---------- CORREIO REMOTO (cartas entregues por HTTP) ----------
  const syncCorreio = async (): Promise<MailReceipt[]> => {
    const estadoAtual: MailboxState = {
      modules,
      connections,
      delegations,
      learningTopics,
      suggestions,
    }
    const result = await syncRemoteMailbox(
      estadoAtual,
      settings,
      (next) => {
        setModules(next.modules)
        setConnections(next.connections)
        setDelegations(next.delegations)
        setLearningTopics(next.learningTopics)
        setSuggestions(next.suggestions)
      },
      (executed) => {
        setMailMemory((prev) => [...executed, ...prev].slice(0, MAIL_MEMORY_LIMIT))
      },
    )
    return result.receipts
  }

  // ---------- CHAT ----------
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
    await new Promise((resolve) => setTimeout(resolve, 600))

    const { replyText, newSuggestions } = analyzeBrainWithRules(
      promptText,
      modules,
      connections,
      delegations,
      settings,
      suggestions,
      learningTopics,
      mailMemory,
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
      'Por favor, analise meu cérebro e sugira temas de estudo, expansões e um plano de treinamento com o Cérebro Companheiro.',
    )
  }

  const value = useMemo(
    () => ({
      activeBrainId,
      activeBrainName,
      modules,
      connections,
      delegations,
      learningTopics,
      suggestions,
      settings,
      chatMessages,
      isAgentThinking,
      linkedBrains,
      bridges,
      addModule,
      updateModule,
      deleteModule,
      updateModulePosition,
      addConnection,
      deleteConnection,
      addDelegation,
      updateDelegation,
      deleteDelegation,
      addLearningTopic,
      registerStudySession,
      updateLearningTopic,
      completeLearningTopic,
      deleteLearningTopic,
      pairCompanionBrain,
      importBrainFromFile,
      exportActiveBrain,
      unpairBrain,
      setActiveBrain,
      addBridge,
      removeBridge,
      acceptSuggestion,
      rejectSuggestion,
      editAndAcceptSuggestion,
      updateSettings,
      resetToDefault,
      sendMessageToAgent,
      requestAgentSuggestions,
      mailMemory,
      processInbox,
      runMailbox,
      syncCorreio,
    }),
    [
      activeBrainId,
      modules,
      connections,
      delegations,
      learningTopics,
      suggestions,
      settings,
      chatMessages,
      isAgentThinking,
      linkedBrains,
      bridges,
      mailMemory,
    ],
  )

  return <BrainContext.Provider value={value}>{children}</BrainContext.Provider>
}

export function useBrain() {
  const context = useContext(BrainContext)
  if (!context) {
    throw new Error('useBrain deve ser utilizado dentro de um BrainProvider')
  }
  return context
}
