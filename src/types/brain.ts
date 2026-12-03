export type AgentStyle = 'detalhado' | 'direto'

export interface BrainModule {
  id: string
  name: string
  functionName: string // e.g. "Captura e Triagem de Ideias", "Processamento e Síntese", "Memória e Arquivo", "Ação e Execução"
  description: string
  tags: string[]
  color?: string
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

export type SuggestionType = 'connection' | 'delegation'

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
  createdAt: string
}

export interface AgentSettings {
  style: AgentStyle
  autoAnalyzeOnOpen: boolean
  suggestionSensitivity: 'alta' | 'media' | 'baixa'
}

export interface ChatMessage {
  id: string
  sender: 'user' | 'agent'
  text: string
  timestamp: string
  suggestionIds?: string[]
}
