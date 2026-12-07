import { BrainConnection, BrainDelegation, BrainModule, LearningTopic } from '@/types/brain'
import { MAIL_MAX_CHARS } from '@/services/mailCarrier'

export interface BrainStatusInput {
  modules: BrainModule[]
  connections: BrainConnection[]
  delegations: BrainDelegation[]
  learningTopics: LearningTopic[]
}

const STATUS_LABELS: Record<LearningTopic['status'], string> = {
  'em-andamento': 'em andamento',
  pausado: 'pausado',
  concluido: 'concluído',
}

/**
 * Resumo legível do estado do cérebro, em texto puro, para o usuário copiar
 * e colar de volta na conversa do Ollama. Respeita o limite de uma carta.
 */
export function buildBrainStatusText(state: BrainStatusInput): string {
  const nameOf = (id: string) => state.modules.find((m) => m.id === id)?.name ?? '(módulo removido)'
  const lines: string[] = []

  lines.push('Estado atual do cérebro digital:')

  lines.push(
    state.modules.length > 0
      ? `Módulos (${state.modules.length}): ${state.modules.map((m) => m.name).join(', ')}.`
      : 'Módulos (0): nenhum módulo no mapa.',
  )

  if (state.connections.length > 0) {
    lines.push(`Conexões (${state.connections.length}):`)
    for (const c of state.connections) {
      lines.push(`- ${nameOf(c.fromModuleId)} ↔ ${nameOf(c.toModuleId)}`)
    }
  } else {
    lines.push('Conexões (0): nenhuma conexão.')
  }

  if (state.delegations.length > 0) {
    lines.push(`Delegações (${state.delegations.length}):`)
    for (const d of state.delegations) {
      lines.push(
        `- ${d.taskName}: ${nameOf(d.fromModuleId)} → ${nameOf(d.toModuleId)} (${d.status})`,
      )
    }
  } else {
    lines.push('Delegações (0): nenhuma delegação.')
  }

  if (state.learningTopics.length > 0) {
    lines.push(`Temas de estudo (${state.learningTopics.length}):`)
    for (const t of state.learningTopics) {
      lines.push(
        `- ${t.title} (${nameOf(t.moduleId)}): progresso ${t.progress}%, ${STATUS_LABELS[t.status]}, ${t.sessions} sessão(ões)`,
      )
    }
  } else {
    lines.push('Temas de estudo (0): nenhum tema registrado.')
  }

  let text = lines.join('\n')
  if (text.length > MAIL_MAX_CHARS) {
    const aviso = '\n(resumo cortado pelo limite de caracteres.)'
    text = text.slice(0, MAIL_MAX_CHARS - aviso.length) + aviso
  }
  return text
}
