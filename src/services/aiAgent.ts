import {
  BrainModule,
  BrainConnection,
  BrainDelegation,
  AgentSuggestion,
  AgentSettings,
  LearningTopic,
  LearningLevel,
  MailReceipt,
} from '@/types/brain'
import { describeMailHabits } from '@/services/mailCarrier'

interface RuleAnalysisResult {
  replyText: string
  newSuggestions: AgentSuggestion[]
}

/** Limite de dias sem estudo para considerar um tema estagnado. */
export const STAGNATION_DAYS_LIMIT = 7

const daysBetween = (iso: string | null) => {
  if (!iso) return Infinity
  return (Date.now() - new Date(iso).getTime()) / (24 * 60 * 60 * 1000)
}

const uid = (prefix: string) => `sug-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`

const LEVEL_LABELS: Record<LearningLevel, string> = {
  iniciante: 'iniciante',
  basico: 'básico',
  intermediario: 'intermediário',
  avancado: 'avançado',
}

/**
 * Motor de IA local baseado em regras heurísticas para analisar a topologia
 * do Cérebro Digital e formular sugestões plausíveis de conexão, delegação,
 * gerenciamento de aprendizado, expansão e plano de treinamento.
 */
export function analyzeBrainWithRules(
  prompt: string,
  modules: BrainModule[],
  connections: BrainConnection[],
  delegations: BrainDelegation[],
  settings: AgentSettings,
  existingSuggestions: AgentSuggestion[],
  learningTopics: LearningTopic[] = [],
  mailMemory: MailReceipt[] = [],
): RuleAnalysisResult {
  const isDirect = settings.style === 'direto'
  const lowerPrompt = prompt.toLowerCase()
  const newSuggestions: AgentSuggestion[] = []

  // Helpers to detect existing links
  const hasConnection = (m1: string, m2: string) =>
    connections.some(
      (c) =>
        (c.fromModuleId === m1 && c.toModuleId === m2) ||
        (c.fromModuleId === m2 && c.toModuleId === m1),
    )

  const hasDelegation = (from: string, to: string) =>
    delegations.some((d) => d.fromModuleId === from && d.toModuleId === to)

  const isAlreadySuggested = (from: string, to: string, type: 'connection' | 'delegation') =>
    existingSuggestions.some(
      (s) =>
        s.fromModuleId === from &&
        s.toModuleId === to &&
        s.type === type &&
        s.status === 'pendente',
    ) ||
    newSuggestions.some(
      (s) =>
        s.fromModuleId === from &&
        s.toModuleId === to &&
        s.type === type &&
        s.status === 'pendente',
    )

  const countConnections = (modId: string) =>
    connections.filter((c) => c.fromModuleId === modId || c.toModuleId === modId).length

  const hasPendingSuggestionOfType = (type: string, key: string) =>
    existingSuggestions.some(
      (s) => s.type === type && s.status === 'pendente' && (s.studyTopicId === key || s.id === key),
    ) || newSuggestions.some((s) => s.type === type && (s.studyTopicId === key || s.id === key))

  // ---------- SUGESTÕES DE APRENDIZADO ----------
  const wantsLearning = /aprend|estud|tema|trein|revis|mat[eé]ria|conhecimento|progresso/i.test(
    lowerPrompt,
  )

  if (learningTopics.length > 0) {
    // Tema estagnado (sem estudo recente) ou nunca estudado
    const stagnant = learningTopics
      .filter((t) => t.status === 'em-andamento')
      .filter((t) => t.sessions === 0 || daysBetween(t.lastStudiedAt) > STAGNATION_DAYS_LIMIT)
      .sort((a, b) => daysBetween(b.lastStudiedAt) - daysBetween(a.lastStudiedAt))

    for (const topic of stagnant.slice(0, wantsLearning ? 2 : 1)) {
      if (hasPendingSuggestionOfType('study', topic.id)) continue
      const owner = modules.find((m) => m.id === topic.moduleId)
      const daysIdle = topic.lastStudiedAt ? Math.floor(daysBetween(topic.lastStudiedAt)) : null

      newSuggestions.push({
        id: uid('study'),
        type: 'study',
        title: `Retomar o tema "${topic.title}"`,
        text: isDirect
          ? `Tema parado há ${daysIdle === null ? 'várias semanas (nunca estudado)' : `${daysIdle} dia(s)`}. Registre uma sessão de estudo agora: ${owner?.name || 'a parte responsável'} cuida deste tema.`
          : `Detectei que o tema "${topic.title}" (nível ${LEVEL_LABELS[topic.level]}, ${topic.progress}% concluído) está estagnado${daysIdle === null ? ' e nunca teve uma sessão registrada' : ` — a última sessão foi há ${daysIdle} dia(s)`}. Sugiro uma sessão de estudo de 25 minutos conduzida pela parte "${owner?.name || 'responsável não encontrado'}", com o Cérebro Companheiro preparando perguntas de revisão para fixar o conteúdo.`,
        status: 'pendente',
        fromModuleId: topic.moduleId,
        toModuleId: topic.moduleId,
        studyTopicId: topic.id,
        studyAction: topic.progress >= 90 ? 'concluir' : 'registrar',
        createdAt: new Date().toISOString(),
      })
    }
  }

  // ---------- SUGESTÕES DE EXPANSÃO ----------
  // Parte sobrecarregada: concentra muitas delegações/conexões/temas
  const loadOf = (modId: string) => {
    const conns = countConnections(modId)
    const dels = delegations.filter(
      (d) => d.fromModuleId === modId || d.toModuleId === modId,
    ).length
    const topics = learningTopics.filter((t) => t.moduleId === modId).length
    return conns + dels + topics
  }

  const MAX_LOAD = 6
  const overloaded = modules
    .map((m) => ({ mod: m, load: loadOf(m.id) }))
    .filter((x) => x.load > MAX_LOAD)
    .sort((a, b) => b.load - a.load)

  for (const { mod, load } of overloaded.slice(0, wantsLearning ? 1 : 2)) {
    if (hasPendingSuggestionOfType('expansion', mod.id)) continue
    const name = `Auxiliar de ${mod.name}`
    newSuggestions.push({
      id: uid('exp'),
      type: 'expansion',
      title: `Expandir: criar "${name}" para dividir a função`,
      text: isDirect
        ? `"${mod.name}" concentra ${load} vínculos (conexões + delegações + temas). Criar uma parte auxiliar divide a carga.`
        : `A parte "${mod.name}" está sobrecarregada: concentra ${load} vínculos entre conexões, delegações e temas de aprendizado. Para expandir o cérebro com equilíbrio, sugiro criar uma nova parte "${name}" que assuma parte do ${mod.functionName.toLowerCase()}, mantendo o mapa escalável e sem gargalo cognitivo.`,
      status: 'pendente',
      fromModuleId: mod.id,
      toModuleId: mod.id,
      expansionModule: {
        name,
        functionName: `Suporte a: ${mod.functionName}`,
        description: `Parte nova sugerida pelo agente para dividir a função "${mod.functionName}" hoje concentrada em ${mod.name}, distribuindo conexões, delegações e temas de aprendizado.`,
        tags: ['Expansão', 'Suporte'],
        color: '#4f46e5',
      },
      createdAt: new Date().toISOString(),
    })
  }

  // Parte isolada (sem conexões) também indica oportunidade de expansão via ponte
  if (newSuggestions.length < 6) {
    const isolated = modules.filter((mod) => countConnections(mod.id) === 0)
    for (const mod of isolated.slice(0, 2)) {
      if (hasPendingSuggestionOfType('expansion', mod.id)) continue
      newSuggestions.push({
        id: uid('exp-iso'),
        type: 'expansion',
        title: `Integrar a parte isolada "${mod.name}"`,
        text: isDirect
          ? `"${mod.name}" está sem nenhuma conexão. Crie um canal no mapa ou use uma ponte com o Cérebro Companheiro.`
          : `A parte "${mod.name}" (${mod.functionName}) está isolada no mapa, sem nenhum canal de comunicação. Sugiro conectá-la a um nó central ou, se houver um Cérebro Companheiro pareado, criar uma ponte de treinamento para que ela receba apoio na sua função.`,
        status: 'pendente',
        fromModuleId: mod.id,
        toModuleId: mod.id,
        expansionModule: {
          name: `Canal de ${mod.name}`,
          functionName: `Integração de ${mod.functionName}`,
          description: `Parte nova para receber e distribuir o fluxo hoje isolado em ${mod.name}, conectando-a ao restante do cérebro.`,
          tags: ['Integração'],
          color: '#0891b2',
        },
        createdAt: new Date().toISOString(),
      })
    }
  }

  // ---------- PLANO DE TREINAMENTO ----------
  if (wantsLearning && learningTopics.length > 1) {
    const ordered = [...learningTopics]
      .filter((t) => t.status !== 'concluido')
      .sort((a, b) => {
        // Prioriza estagnados e com menor progresso
        const stagA = daysBetween(a.lastStudiedAt)
        const stagB = daysBetween(b.lastStudiedAt)
        if (stagA !== stagB) return stagB - stagA
        return a.progress - b.progress
      })
      .slice(0, 3)

    if (ordered.length >= 2 && !hasPendingSuggestionOfType('training-plan', ordered[0].id)) {
      newSuggestions.push({
        id: uid('plan'),
        type: 'training-plan',
        title: `Plano de treinamento: ${ordered.length} temas em sequência`,
        text: isDirect
          ? `Ordem sugerida: ${ordered.map((t, i) => `${i + 1}. ${t.title}`).join('; ')}. O Cérebro Companheiro ajuda a treinar cada etapa via ponte.`
          : `Montei um plano de treinamento considerando estagnação e progresso de cada tema. A ordem sugerida é: ${ordered
              .map(
                (t, i) => `${i + 1}. "${t.title}" (nível ${LEVEL_LABELS[t.level]}, ${t.progress}%)`,
              )
              .join(
                '; ',
              )}. Cada etapa pode ser ensaiada com o Cérebro Companheiro através de uma ponte de treinamento, que prepara perguntas e revisões antes de você avançar.`,
        status: 'pendente',
        fromModuleId: ordered[0].moduleId,
        toModuleId: ordered[ordered.length - 1].moduleId,
        planTopics: ordered.map((t) => ({ moduleId: t.moduleId, title: t.title, level: t.level })),
        createdAt: new Date().toISOString(),
      })
    }
  }

  // ---------- CONEXÕES (comportamento original) ----------
  // Procurar oportunidades de conexão
  for (const modA of modules) {
    for (const modB of modules) {
      if (modA.id === modB.id) continue
      if (hasConnection(modA.id, modB.id)) continue
      if (isAlreadySuggested(modA.id, modB.id, 'connection')) continue

      // Regra 1: Módulo com baixa conectividade com um nó central (ex: percepção, análise ou memória)
      const aCount = countConnections(modA.id)
      const bCount = countConnections(modB.id)

      const aIsInput = /captura|radar|percep|entrada|ideia/i.test(modA.name + modA.functionName)
      const aIsProc = /analise|racional|process|síntese|decis/i.test(modA.name + modA.functionName)
      const bIsProc = /analise|racional|process|síntese|decis/i.test(modB.name + modB.functionName)
      const aIsMemory = /mem[oó]ria|arquivo|base|refer/i.test(modA.name + modA.functionName)
      const bIsExec = /execu|bra[çc]o|a[çc][aã]o|entrega/i.test(modB.name + modB.functionName)
      const aIsCreative = /cria|inova|brainstorm|incub/i.test(modA.name + modA.functionName)

      let shouldSuggestConn = false
      let connTitle = ''
      let connText = ''
      let connLabel = 'Canal de comunicação'

      if (aIsInput && bIsProc) {
        shouldSuggestConn = true
        connTitle = `Ligar ${modA.name} ao ${modB.name}`
        connText = `O módulo "${modA.name}" coleta informações brutas e precisa descarregar de forma direta no "${modB.name}" para evitar sobrecarga.`
        connLabel = 'Fluxo de dados e triagem'
      } else if (aIsProc && bIsExec) {
        shouldSuggestConn = true
        connTitle = `Conectar ${modA.name} com ${modB.name}`
        connText = `Recomendado estabelecer ponte direta para que conclusões do "${modA.name}" virem ordens práticas no "${modB.name}".`
        connLabel = 'Diretrizes de execução'
      } else if (aIsCreative && (bIsProc || aIsMemory)) {
        shouldSuggestConn = true
        connTitle = `Integrar ${modA.name} ao ${modB.name}`
        connText = `A inteligência criativa de "${modA.name}" ganha muito ao dialogar com a base do "${modB.name}".`
        connLabel = 'Validação e intercâmbio de insights'
      } else if ((aCount === 0 || bCount === 0) && newSuggestions.length < 6) {
        shouldSuggestConn = true
        connTitle = `Conectar parte isolada (${modA.name} ↔ ${modB.name})`
        connText = `O módulo "${aCount === 0 ? modA.name : modB.name}" está isolado na rede. Recomendo criar este vínculo para mantê-lo integrado ao fluxo de pensamento.`
        connLabel = 'Integração de nó isolado'
      }

      if (shouldSuggestConn && newSuggestions.length < 6) {
        newSuggestions.push({
          id: uid('conn'),
          type: 'connection',
          title: connTitle,
          text: connText,
          status: 'pendente',
          fromModuleId: modA.id,
          toModuleId: modB.id,
          connectionLabel: connLabel,
          createdAt: new Date().toISOString(),
        })
      }
    }
  }

  // Procurar oportunidades de delegação
  for (const conn of connections) {
    const fromMod = modules.find((m) => m.id === conn.fromModuleId)
    const toMod = modules.find((m) => m.id === conn.toModuleId)
    if (!fromMod || !toMod) continue

    if (
      !hasDelegation(fromMod.id, toMod.id) &&
      !isAlreadySuggested(fromMod.id, toMod.id, 'delegation')
    ) {
      if (newSuggestions.filter((s) => s.type === 'delegation').length < 2) {
        const taskTitle = `Delegar rotina de ${fromMod.name} para ${toMod.name}`
        const taskDesc = `Transferir a responsabilidade de ${toMod.functionName.toLowerCase()} referente aos insumos de ${fromMod.name}.`

        newSuggestions.push({
          id: uid('del'),
          type: 'delegation',
          title: taskTitle,
          text: `Como "${fromMod.name}" já está conectado com "${toMod.name}", formalizar a delegação de "${taskTitle}" garantirá clareza operacional sem duplicidade de esforços.`,
          status: 'pendente',
          fromModuleId: fromMod.id,
          toModuleId: toMod.id,
          taskName: `Repasse de ${fromMod.name}`,
          taskDescription: taskDesc,
          createdAt: new Date().toISOString(),
        })
      }
    }
  }

  // ---------- RESPOSTA DO CHAT ----------
  let replyText = ''

  const isAskingDelegation = /deleg|passar|repassar|tarefa|fun[çc][aã]o/i.test(lowerPrompt)
  const isAskingConnection = /conect|ligar|linha|conectar|link|unir/i.test(lowerPrompt)
  const isAskingReview = /revis|analis|opini|como est|diagn/i.test(lowerPrompt)
  const isAskingLearning = /aprend|estud|trein|tema|plano/i.test(lowerPrompt)
  const isAskingExpansion = /expans|cresc|nova parte|criar parte|ampliar/i.test(lowerPrompt)

  const typeLabel = (type: AgentSuggestion['type']) =>
    type === 'connection'
      ? 'Conexão'
      : type === 'delegation'
        ? 'Delegação'
        : type === 'study'
          ? 'Estudo'
          : type === 'expansion'
            ? 'Expansão'
            : 'Plano de Treinamento'

  if (isDirect) {
    // Estilo DIRETO: Respostas curtas, objetivas e em tópicos rápidos
    if (newSuggestions.length === 0) {
      replyText = `Mapa equilibrado: ${modules.length} módulos, ${connections.length} conexões e ${delegations.length} delegações. Nenhuma lacuna urgente detectada no momento.`
    } else {
      const bulletList = newSuggestions
        .map((s, idx) => `${idx + 1}. [${typeLabel(s.type)}] ${s.title}`)
        .join('\n')

      replyText = `Diagnóstico rápido:\n${bulletList}\n\nEnviei ${newSuggestions.length} sugestão(ões) para a sua aba de Sugestões. Você pode aceitá-las com 1 clique para aplicar ao mapa.`
    }
  } else {
    // Estilo DETALHADO: Explicação aprofundada dos impactos cognitivos e organizacionais
    if (newSuggestions.length === 0) {
      replyText = `Examinando a topologia do seu cérebro digital com ${modules.length} partes ativas, as vias neurais estão bem distribuídas. As ${connections.length} conexões existentes suportam o tráfego atual das ${delegations.length} delegações registradas sem criar gargalos óbvios. Recomendo criar novos módulos caso queira expandir uma área específica de estudo ou projeto.`
    } else {
      let analysisOpening = 'Fiz uma análise completa da arquitetura do seu cérebro digital.'
      if (isAskingLearning) {
        analysisOpening =
          'Analisando o gerenciamento do seu aprendizado: temas, níveis, sessões e possíveis planos de treinamento com apoio do Cérebro Companheiro:'
      } else if (isAskingExpansion) {
        analysisOpening =
          'Avaliando oportunidades de expansão: partes sobrecarregadas, áreas isoladas e onde uma parte nova dividiria bem a função:'
      } else if (isAskingDelegation) {
        analysisOpening =
          'Focando no fluxo de delegação de responsabilidades entre os seus módulos:'
      } else if (isAskingConnection) {
        analysisOpening = 'Avaliando as linhas de transmissão e nós com menor densidade de ligação:'
      } else if (isAskingReview) {
        analysisOpening =
          'Aqui está a auditoria das funções e sinergias do seu ecossistema cerebral:'
      }

      const explanations = newSuggestions
        .map((s) => {
          const fromName = modules.find((m) => m.id === s.fromModuleId)?.name ?? 'Parte A'
          const toName = modules.find((m) => m.id === s.toModuleId)?.name ?? 'Parte B'
          if (s.type === 'connection') {
            return `• Conexão sugerida (${fromName} ➔ ${toName}): ${s.text} Isso cria um canal contínuo e evita que o nó fique descompassado.`
          }
          if (s.type === 'delegation') {
            return `• Delegação proposta (${fromName} ➔ ${toName}): ${s.text} Reduz a carga cognitiva liberando ${fromName} para focar estritamente em sua função primária.`
          }
          if (s.type === 'study') {
            const topic = learningTopics.find((t) => t.id === s.studyTopicId)
            return `• Sessão de estudo (${topic?.title ?? 'tema'}): ${s.text} Ao aceitar, a sessão é registrada agora e o progresso da parte responsável avança.`
          }
          if (s.type === 'expansion') {
            return `• Expansão proposta em "${fromName}": ${s.text} Ao aceitar, a parte nova entra no mapa imediatamente.`
          }
          return `• Plano de treinamento: ${s.text} Ao aceitar, os temas do plano são criados/registrados e ficam prontos para ensaio com o Cérebro Companheiro.`
        })
        .join('\n\n')

      replyText = `${analysisOpening}\n\n${explanations}\n\nAdicionei essas recomendações na sua fila de Sugestões. Lá você pode aceitar cada uma para aplicar na hora, ou personalizar os detalhes antes de aplicar.`
    }
  }

  // Memória do Correio: o agente menciona o padrão de pedidos feitos pela IA carteiro
  const mailHabit = describeMailHabits(mailMemory)
  if (mailHabit) {
    replyText = `${replyText}\n\n${mailHabit}`
  }

  return {
    replyText,
    newSuggestions,
  }
}
