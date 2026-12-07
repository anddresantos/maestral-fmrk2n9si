import {
  BrainModule,
  BrainConnection,
  BrainDelegation,
  LearningTopic,
  BrainSnapshot,
  LinkedBrain,
  LinkedBrainKind,
  CrossBrainBridge,
  AgentSuggestion,
  ChatMessage,
  AgentSettings,
} from '@/types/brain'

export const STORAGE_KEYS = {
  MODULES: 'cerebro_digital_modules_v1',
  CONNECTIONS: 'cerebro_digital_connections_v1',
  DELEGATIONS: 'cerebro_digital_delegations_v1',
  SUGGESTIONS: 'cerebro_digital_suggestions_v1',
  SETTINGS: 'cerebro_digital_settings_v1',
  CHAT: 'cerebro_digital_chat_v1',
  TOPICS: 'cerebro_digital_learning_topics_v1',
  LINKED_BRAINS: 'cerebro_digital_linked_brains_v1',
  BRIDGES: 'cerebro_digital_cross_bridges_v1',
  ACTIVE_BRAIN: 'cerebro_digital_active_brain_id_v1',
  MAIL_MEMORY: 'cerebro_digital_mail_memory_v1',
}

export const ACTIVE_BRAIN_ID = 'main'
export const MAIN_BRAIN_NAME = 'Meu Cérebro Digital'

/** Estado completo do cérebro ATIVO (o que as telas mostram e editam). */
export interface ActiveBrainState {
  modules: BrainModule[]
  connections: BrainConnection[]
  delegations: BrainDelegation[]
  learningTopics: LearningTopic[]
  suggestions: AgentSuggestion[]
  settings: AgentSettings
  chatMessages: ChatMessage[]
}

/** Formato do arquivo .json de exportação/importação de um cérebro. */
export interface BrainFile {
  app: 'cerebro-digital'
  brainId: string
  name: string
  exportedAt: string
  version: number
  state: BrainSnapshot
}

export function buildBrainFile(state: ActiveBrainState, brainId: string, name: string): BrainFile {
  return {
    app: 'cerebro-digital',
    brainId,
    name,
    exportedAt: new Date().toISOString(),
    version: 1,
    state: {
      modules: state.modules,
      connections: state.connections,
      delegations: state.delegations,
      learningTopics: state.learningTopics,
      suggestions: state.suggestions,
      settings: state.settings,
      chatMessages: state.chatMessages,
    },
  }
}

/** Converte o estado ativo em um LinkedBrain (usado ao parear/importar). */
export function brainFileToLinkedBrain(file: BrainFile, kind: LinkedBrainKind): LinkedBrain {
  return {
    id: file.brainId || `brain-${Date.now()}`,
    name: file.name,
    description:
      kind === 'companheiro'
        ? 'Cérebro companheiro — auxilia no gerenciamento do aprendizado, na revisão e no treinamento do cérebro principal via pontes.'
        : 'Cérebro pareado por importação — traz seu próprio mapa, temas e histórico para troca via pontes.',
    kind,
    origin: kind,
    pairedAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    state: file.state,
  }
}

/**
 * Normaliza um JSON lido de arquivo para um BrainFile válido.
 * Lança erro com mensagem amigável quando o arquivo não é um cérebro exportado.
 */
export function parseBrainFileJson(json: unknown): BrainFile {
  if (!json || typeof json !== 'object') {
    throw new Error('O arquivo não contém um JSON válido de cérebro digital.')
  }
  const obj = json as Record<string, unknown>
  const state = obj.state as BrainSnapshot | undefined
  if (!state || !Array.isArray(state.modules)) {
    throw new Error('Arquivo inválido: não parece ser um cérebro exportado do Cérebro Digital.')
  }
  return {
    app: 'cerebro-digital',
    brainId:
      typeof obj.brainId === 'string' && obj.brainId ? obj.brainId : `brain-import-${Date.now()}`,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Cérebro Importado',
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    version: typeof obj.version === 'number' ? obj.version : 1,
    state: {
      modules: (state.modules || []) as BrainModule[],
      connections: (state.connections || []) as BrainConnection[],
      delegations: (state.delegations || []) as BrainDelegation[],
      learningTopics: (state.learningTopics || []) as LearningTopic[],
      suggestions: (state.suggestions || []) as AgentSuggestion[],
      settings: (state.settings || undefined) as AgentSettings | undefined,
      chatMessages: (state.chatMessages || []) as ChatMessage[],
    },
  }
}

/** Baixa o cérebro como arquivo .json (sem dependências externas). */
export function downloadBrainFile(file: BrainFile, fileName?: string) {
  const safeName =
    fileName ||
    `cerebro-${file.name.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-${new Date()
      .toISOString()
      .slice(0, 10)}.json`
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = safeName
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

/** Lê um arquivo .json do disco e devolve o cérebro validado. */
export function readBrainFile(file: File): Promise<BrainFile> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        resolve(parseBrainFileJson(JSON.parse(String(reader.result))))
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Falha ao ler o arquivo JSON.'))
      }
    }
    reader.onerror = () => reject(new Error('Falha ao ler o arquivo.'))
    reader.readAsText(file)
  })
}

/**
 * Garante que os ids de um cérebro importado não colidam com os do cérebro
 * principal (prefixa com o id do cérebro vinculado).
 */
export function namespaceBrainFile(file: BrainFile, linkedId: string): BrainFile {
  const p = (id: string) => (id.startsWith(`${linkedId}__`) ? id : `${linkedId}__${id}`)
  const state = file.state
  return {
    ...file,
    state: {
      ...state,
      modules: state.modules.map((m) => ({ ...m, id: p(m.id) })),
      connections: state.connections.map((c) => ({
        ...c,
        id: p(c.id),
        fromModuleId: p(c.fromModuleId),
        toModuleId: p(c.toModuleId),
      })),
      delegations: (state.delegations || []).map((d) => ({
        ...d,
        id: p(d.id),
        fromModuleId: p(d.fromModuleId),
        toModuleId: p(d.toModuleId),
      })),
      learningTopics: (state.learningTopics || []).map((t) => ({
        ...t,
        id: p(t.id),
        moduleId: p(t.moduleId),
      })),
    },
  }
}

// ---------- Funções usadas pelo BrainContext ----------

/**
 * Monta um BrainSnapshot a partir do estado ativo do cérebro.
 * (Nome antigo do formato era "BrainFile"; o snapshot é a fatia de estado pura.)
 */
export function buildSnapshot(
  state: ActiveBrainState,
  brainId: string,
  name: string,
): BrainSnapshot {
  return {
    modules: state.modules,
    connections: state.connections,
    delegations: state.delegations,
    learningTopics: state.learningTopics,
    suggestions: state.suggestions,
    settings: state.settings,
    chatMessages: state.chatMessages,
  }
}

/** Baixa o snapshot do cérebro como arquivo .json. */
export function downloadSnapshot(snapshot: BrainSnapshot, fileName?: string) {
  const file: BrainFile = {
    app: 'cerebro-digital',
    brainId: ACTIVE_BRAIN_ID,
    name: MAIN_BRAIN_NAME,
    exportedAt: new Date().toISOString(),
    version: 1,
    state: snapshot,
  }
  downloadBrainFile(file, fileName)
}

/**
 * Lê um arquivo .json do disco e devolve apenas a fatia de estado (BrainSnapshot)
 * validada — é o que o pareamento/importação precisa.
 */
export async function readSnapshotFile(file: File): Promise<BrainSnapshot> {
  const brainFile = await readBrainFile(file)
  return brainFile.state
}

/** Converte um snapshot em um LinkedBrain pronto para entrar na rede local. */
export function snapshotToLinkedBrain(
  snapshot: BrainSnapshot,
  kind: LinkedBrainKind,
  origin: LinkedBrainKind,
): LinkedBrain {
  return {
    id: `brain-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    name: kind === 'companheiro' ? 'Cérebro Companheiro' : 'Cérebro Importado',
    description:
      kind === 'companheiro'
        ? 'Cérebro companheiro — auxilia no gerenciamento do aprendizado, na revisão e no treinamento do cérebro principal via pontes.'
        : 'Cérebro pareado por importação — traz seu próprio mapa, temas e histórico para troca via pontes.',
    kind,
    origin,
    pairedAt: new Date().toISOString(),
    lastActiveAt: new Date().toISOString(),
    state: snapshot,
  }
}

/**
 * Garante que os ids de um snapshot importado não colidam com os já existentes
 * no cérebro principal (prefixa todos os ids com o identificador do cérebro).
 */
export function namespaceSnapshotState(snapshot: BrainSnapshot, linkedId: string): BrainSnapshot {
  const p = (id: string) => (id.startsWith(`${linkedId}__`) ? id : `${linkedId}__${id}`)
  return {
    modules: snapshot.modules.map((m) => ({ ...m, id: p(m.id) })),
    connections: snapshot.connections.map((c) => ({
      ...c,
      id: p(c.id),
      fromModuleId: p(c.fromModuleId),
      toModuleId: p(c.toModuleId),
    })),
    delegations: (snapshot.delegations || []).map((d) => ({
      ...d,
      id: p(d.id),
      fromModuleId: p(d.fromModuleId),
      toModuleId: p(d.toModuleId),
    })),
    learningTopics: (snapshot.learningTopics || []).map((t) => ({
      ...t,
      id: p(t.id),
      moduleId: p(t.moduleId),
    })),
    suggestions: snapshot.suggestions || [],
    settings: snapshot.settings,
    chatMessages: snapshot.chatMessages || [],
  }
}

/** Cria uma ponte entre dois cérebros (ex.: "ensaio com o companheiro"). */
export function buildBridge(
  fromBrainId: string,
  toBrainId: string,
  fromModuleId: string,
  toModuleId: string,
  purpose: string,
  label?: string,
): CrossBrainBridge {
  const now = new Date().toISOString()
  return {
    id: `bridge-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    fromBrainId,
    toBrainId,
    fromModuleId,
    toModuleId,
    purpose,
    label: label?.trim() || undefined,
    status: 'ativa',
    createdAt: now,
    lastExchangeAt: now,
    exchanges: 0,
  }
}
