export type AgentStyle = 'detalhado' | 'direto'

export interface BrainModule {
  id: string
  name: string
  functionName: string // e.g. "Captura e Triagem de Ideias", "Processamento e Síntese", "Memória e Arquivo", "Ação e Execução"
  description: string
  tags: string[]
  color?: string
  /** Progresso agregado (0–100) derivado dos temas de estudo vinculados. */
  progress?: number
  position: {
    x: number
    y: number
  }
}

export interface BrainConnection {
  id: string
  fromModuleId: string
  toModuleId: string
  label?: string
  createdAt: string
}

export interface BrainDelegation {
  id: string
  fromModuleId: string
  toModuleId: string
  taskName: string
  description: string
  status: 'ativa' | 'pausada'
  createdAt: string
}

export type SuggestionType = 'connection' | 'delegation' | 'study' | 'expansion' | 'training-plan'

export interface AgentSuggestion {
  id: string
  type: SuggestionType
  title: string
  text: string
  status: 'pendente' | 'aceita' | 'recusada'
  fromModuleId: string
  toModuleId: string
  // For delegation:
  taskName?: string
  taskDescription?: string
  // For connection:
  connectionLabel?: string
  // For study suggestions:
  studyTopicId?: string
  studyAction?: 'registrar' | 'concluir'
  // For expansion suggestions (new part to create):
  expansionModule?: {
    name: string
    functionName: string
    description: string
    tags: string[]
    color?: string
  }
  // For training plans (topics to create in the indicated modules):
  planTopics?: { moduleId: string; title: string; level: LearningLevel }[]
  createdAt: string
}

// ---------- Aprendizado ----------

export type LearningLevel = 'iniciante' | 'basico' | 'intermediario' | 'avancado'

export type LearningStatus = 'em-andamento' | 'pausado' | 'concluido'

export interface LearningTopic {
  id: string
  moduleId: string
  title: string
  level: LearningLevel
  progress: number // 0 a 100
  sessions: number
  lastStudiedAt: string | null
  status: LearningStatus
  notes?: string
  createdAt: string
}

// ---------- Conexão entre cérebros ----------

export interface BrainSnapshot {
  modules: BrainModule[]
  connections: BrainConnection[]
  delegations: BrainDelegation[]
  learningTopics: LearningTopic[]
  // Campos opcionais preservados em export/import e troca de cérebro ativo
  suggestions?: AgentSuggestion[]
  settings?: AgentSettings
  chatMessages?: ChatMessage[]
}

export type LinkedBrainKind = 'companheiro' | 'importado'

export interface LinkedBrain {
  id: string
  name: string
  description: string
  kind: LinkedBrainKind
  origin: 'companheiro' | 'importado'
  pairedAt: string
  lastActiveAt?: string
  state: BrainSnapshot
}

export interface CrossBrainBridge {
  id: string
  fromBrainId: string // 'main' (cérebro principal) ou id de um cérebro conectado
  fromModuleId: string
  toBrainId: string
  toModuleId: string
  purpose: string // ex.: 'ensaio' (treinar um tema com o companheiro), 'expansao'
  label?: string
  taskName?: string
  description?: string
  status: 'ativa' | 'pausada'
  createdAt: string
  lastExchangeAt?: string
  exchanges?: number
}

export interface AgentSettings {
  style: AgentStyle
  autoAnalyzeOnOpen: boolean
  suggestionSensitivity: 'alta' | 'media' | 'baixa'
  /** Remetentes permitidos no Correio (minúsculas). Padrão: ['ollama']. */
  allowedSenders?: string[]
}

export interface ChatMessage {
  id: string
  sender: 'user' | 'agent'
  text: string
  timestamp: string
  suggestionIds?: string[]
}

// ---------- Correio (cartas da IA carteiro) ----------

/** Recibo de uma carta. Só as cartas executadas viram memória do agente. */
export interface MailReceipt {
  id: string
  createdAt: string
  remetente: string
  acao: string
  status: 'executado' | 'recusado'
  resumo: string
  aprendizado: string
}
