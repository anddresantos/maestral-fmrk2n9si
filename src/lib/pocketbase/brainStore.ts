import pb from './client'
import type {
  AgentSettings,
  AgentSuggestion,
  BrainConnection,
  BrainDelegation,
  BrainModule,
  ChatMessage,
  CrossBrainBridge,
  LearningTopic,
  LinkedBrain,
  MailReceipt,
} from '@/types/brain'

/**
 * Persistência do cérebro no PocketBase.
 *
 * Uso pessoal: um único registro na coleção `cerebro_estado` guarda o cérebro
 * inteiro num campo JSON. Simples de propósito — um usuário, sem merge, sem
 * conflito. O `localStorage` continua existindo como cache local: o app abre
 * na hora e funciona mesmo se o backend estiver fora do ar.
 */

export const ESTADO_COLLECTION = 'cerebro_estado'
const RECORD_ID_KEY = 'cerebro_digital_remoto_id_v1'

/** Tudo o que o BrainContext mantém. */
export interface EstadoCompleto {
  activeBrainId: string
  modules: BrainModule[]
  connections: BrainConnection[]
  delegations: BrainDelegation[]
  learningTopics: LearningTopic[]
  suggestions: AgentSuggestion[]
  settings: AgentSettings
  chatMessages: ChatMessage[]
  linkedBrains: LinkedBrain[]
  bridges: CrossBrainBridge[]
  mailMemory: MailReceipt[]
}

export interface EstadoRemoto {
  estado: EstadoCompleto
  salvadoEm: string
}

function idSalvo(): string | null {
  try {
    return localStorage.getItem(RECORD_ID_KEY)
  } catch {
    return null
  }
}

function guardarId(id: string) {
  try {
    localStorage.setItem(RECORD_ID_KEY, id)
  } catch {
    // storage indisponível: seguimos buscando o registro pela coleção
  }
}

/**
 * Lê o cérebro gravado no backend. Devolve null quando o backend está vazio,
 * fora do ar ou responde em formato inesperado — quem chama continua com o
 * estado local, sem quebrar.
 */
export async function carregarEstado(): Promise<EstadoRemoto | null> {
  try {
    const registros = await pb.collection(ESTADO_COLLECTION).getFullList<{
      id: string
      estado?: EstadoCompleto
      updated?: string
    }>({ sort: '-updated', requestKey: 'estado-carregar' })

    const registro = registros.find((r) => r.estado && Array.isArray(r.estado.modules))
    if (!registro) return null

    guardarId(registro.id)
    return {
      estado: registro.estado as EstadoCompleto,
      salvadoEm: registro.updated ?? '',
    }
  } catch {
    return null
  }
}

/**
 * Grava o cérebro inteiro. Atualiza o registro conhecido ou cria o primeiro.
 * Se o registro guardado não existir mais no backend (banco recriado), cria um
 * novo em vez de falhar.
 */
export async function salvarEstado(estado: EstadoCompleto): Promise<boolean> {
  const corpo = { estado }
  const id = idSalvo()

  try {
    if (id) {
      try {
        await pb.collection(ESTADO_COLLECTION).update(id, corpo)
        return true
      } catch (erro) {
        // 404 = registro sumiu (banco recriado): cai para o create abaixo.
        const status = (erro as { status?: number })?.status
        if (status !== 404) return false
      }
    }

    const criado = await pb.collection(ESTADO_COLLECTION).create<{ id: string }>(corpo)
    guardarId(criado.id)
    return true
  } catch {
    return false
  }
}

/** True quando o backend responde — usado para avisar o usuário na tela. */
export async function backendDisponivel(): Promise<boolean> {
  try {
    await pb.health.check()
    return true
  } catch {
    return false
  }
}
