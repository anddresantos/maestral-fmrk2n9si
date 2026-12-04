import type { Dispatch, SetStateAction } from 'react'
import {
  AgentSuggestion,
  BrainConnection,
  BrainDelegation,
  BrainModule,
  LearningTopic,
} from '@/types/brain'
import { toast } from 'sonner'

/** Recursos de que a aplicação de uma sugestão precisa para mutar o cérebro. */
export interface SuggestionBundle {
  modules: BrainModule[]
  learningTopics: LearningTopic[]
  setModules: Dispatch<SetStateAction<BrainModule[]>>
  setConnections: Dispatch<SetStateAction<BrainConnection[]>>
  setDelegations: Dispatch<SetStateAction<BrainDelegation[]>>
  setLearningTopics: Dispatch<SetStateAction<LearningTopic[]>>
  registerStudySession: (topicId: string, increment?: number, ownerModuleId?: string) => void
  completeLearningTopic: (topicId: string, ownerModuleId?: string) => void
}

const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

function ensureConnection(
  setConnections: SuggestionBundle['setConnections'],
  fromModuleId: string,
  toModuleId: string,
  label: string,
) {
  setConnections((prev) => [
    ...prev,
    {
      id: uid('conn-auto'),
      fromModuleId,
      toModuleId,
      label,
      createdAt: new Date().toISOString(),
    },
  ])
}

/** Aplica uma sugestão aceita ao cérebro ativo (estudo, expansão, plano, conexão ou delegação). */
export function applyAcceptedSuggestion(sug: AgentSuggestion, bundle: SuggestionBundle) {
  if (sug.type === 'study') {
    const topicId = sug.studyTopicId
    const action = sug.studyAction || 'registrar'
    if (topicId) {
      const topic = bundle.learningTopics.find((t) => t.id === topicId)
      if (topic) {
        if (action === 'concluir') bundle.completeLearningTopic(topicId, topic.moduleId)
        else bundle.registerStudySession(topicId, 8, topic.moduleId)
      } else {
        // Tema não existe mais: cria na hora e já registra o estudo
        const newTopicId = uid('top')
        bundle.setLearningTopics((prev) => [
          ...prev,
          {
            id: newTopicId,
            moduleId: sug.fromModuleId,
            title: sug.title.replace(/^Retomar o tema "/, '').replace(/"$/, ''),
            level: 'iniciante',
            progress: 0,
            sessions: 0,
            lastStudiedAt: null,
            status: 'em-andamento',
            notes: '',
            createdAt: new Date().toISOString(),
          },
        ])
        bundle.registerStudySession(newTopicId, 8, sug.fromModuleId)
      }
    }
    toast.success(
      'Sessão de estudo registrada! Progresso do tema e da parte responsável atualizados.',
    )
    return
  }

  if (sug.type === 'expansion') {
    const em = sug.expansionModule
    if (em) {
      const newId = uid('mod')
      const base = bundle.modules.find((m) => m.id === sug.fromModuleId)
      bundle.setModules((prev) => [
        ...prev,
        {
          id: newId,
          name: em.name,
          functionName: em.functionName,
          description: em.description,
          tags: em.tags,
          color: em.color,
          position: {
            x: (base?.position.x ?? 300) + 120,
            y: (base?.position.y ?? 300) + 120,
          },
        },
      ])
      ensureConnection(
        bundle.setConnections,
        sug.fromModuleId,
        newId,
        'Expansão sugerida pelo agente',
      )
      toast.success(`Parte "${em.name}" criada e conectada ao mapa!`)
    }
    return
  }

  if (sug.type === 'training-plan') {
    const plan = sug.planTopics || []
    if (plan.length > 0) {
      const now = new Date().toISOString()
      const newTopics: LearningTopic[] = plan.map((p, i) => ({
        id: uid('top'),
        moduleId: p.moduleId,
        title: p.title,
        level: p.level || 'iniciante',
        progress: 0,
        sessions: 0,
        lastStudiedAt: null,
        status: 'em-andamento',
        notes: `Etapa ${i + 1} do plano de treinamento — ensaie com o Cérebro Companheiro via ponte.`,
        createdAt: now,
      }))
      bundle.setLearningTopics((prev) => [...prev, ...newTopics])
      toast.success(`Plano de treinamento aplicado: ${plan.length} tema(s) na fila de estudo.`)
    }
    return
  }

  if (sug.type === 'connection') {
    ensureConnection(
      bundle.setConnections,
      sug.fromModuleId,
      sug.toModuleId,
      sug.connectionLabel || 'Linha integrada',
    )
    toast.success('Sugestão aceita! Conexão aplicada automaticamente ao mapa.')
    return
  }

  // delegation
  bundle.setDelegations((prev) => [
    ...prev,
    {
      id: uid('del'),
      fromModuleId: sug.fromModuleId,
      toModuleId: sug.toModuleId,
      taskName: sug.taskName || sug.title,
      description: sug.taskDescription || sug.text,
      status: 'ativa',
      createdAt: new Date().toISOString(),
    },
  ])
  ensureConnection(
    bundle.setConnections,
    sug.fromModuleId,
    sug.toModuleId,
    `Delegação: ${sug.taskName || 'Nova tarefa'}`,
  )
  toast.success('Sugestão aceita! Delegação e linha aplicadas ao cérebro digital.')
}

/** Aplica uma sugestão ajustada pelo usuário antes de aceitar. */
export function applyEditedSuggestion(
  sug: AgentSuggestion,
  customParams: {
    title?: string
    fromModuleId?: string
    toModuleId?: string
    labelOrTask?: string
    description?: string
  },
  bundle: SuggestionBundle,
) {
  const effectiveFrom = customParams.fromModuleId || sug.fromModuleId
  const effectiveTo = customParams.toModuleId || sug.toModuleId

  if (sug.type === 'connection') {
    ensureConnection(
      bundle.setConnections,
      effectiveFrom,
      effectiveTo,
      customParams.labelOrTask || sug.connectionLabel || 'Conexão personalizada',
    )
    toast.success('Conexão ajustada e aplicada ao mapa!')
    return
  }

  if (sug.type === 'study') {
    const topicId = sug.studyTopicId
    if (topicId) {
      if (sug.studyAction === 'concluir') bundle.completeLearningTopic(topicId)
      else bundle.registerStudySession(topicId)
    }
    toast.success('Sessão de estudo ajustada e registrada!')
    return
  }

  if (sug.type === 'expansion') {
    const em = sug.expansionModule
    const newName = customParams.labelOrTask || em?.name || 'Nova Parte'
    const base = bundle.modules.find((m) => m.id === effectiveFrom)
    const newId = uid('mod')
    bundle.setModules((prev) => [
      ...prev,
      {
        id: newId,
        name: newName,
        functionName: customParams.description || em?.functionName || 'Função auxiliar',
        description:
          customParams.description ||
          em?.description ||
          'Parte criada a partir de uma sugestão ajustada.',
        tags: em?.tags || ['Expansão'],
        color: em?.color || '#4f46e5',
        position: {
          x: (base?.position.x ?? 300) + 140,
          y: (base?.position.y ?? 300) + 140,
        },
      },
    ])
    ensureConnection(bundle.setConnections, effectiveFrom, newId, 'Expansão ajustada')
    toast.success(`Parte "${newName}" criada a partir da sugestão ajustada!`)
    return
  }

  if (sug.type === 'training-plan') {
    const plan = sug.planTopics || []
    const now = new Date().toISOString()
    const newTopics: LearningTopic[] = plan.map((p, i) => ({
      id: uid('top'),
      moduleId: customParams.fromModuleId || p.moduleId,
      title: customParams.title ? `${customParams.title} — etapa ${i + 1}` : p.title,
      level: p.level || 'iniciante',
      progress: 0,
      sessions: 0,
      lastStudiedAt: null,
      status: 'em-andamento',
      notes: 'Etapa do plano ajustado antes de aplicar.',
      createdAt: now,
    }))
    if (newTopics.length > 0) {
      bundle.setLearningTopics((prev) => [...prev, ...newTopics])
      toast.success('Plano de treinamento ajustado e aplicado!')
    }
    return
  }

  // delegation
  bundle.setDelegations((prev) => [
    ...prev,
    {
      id: uid('del'),
      fromModuleId: effectiveFrom,
      toModuleId: effectiveTo,
      taskName: customParams.labelOrTask || sug.taskName || customParams.title || sug.title,
      description: customParams.description || sug.taskDescription || sug.text,
      status: 'ativa',
      createdAt: new Date().toISOString(),
    },
  ])
  ensureConnection(
    bundle.setConnections,
    effectiveFrom,
    effectiveTo,
    `Delegação: ${customParams.labelOrTask || 'Tarefa'}`,
  )
  toast.success('Delegação ajustada e aplicada com sucesso!')
}
