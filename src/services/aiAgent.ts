import {
  BrainModule,
  BrainConnection,
  BrainDelegation,
  AgentSuggestion,
  AgentSettings,
} from '@/types/brain'

interface RuleAnalysisResult {
  replyText: string
  newSuggestions: AgentSuggestion[]
}

/**
 * Motor de IA local baseado em regras heurísticas para analisar a topologia
 * do Cérebro Digital e formular sugestões plausíveis de conexão e delegação.
 */
export function analyzeBrainWithRules(
  prompt: string,
  modules: BrainModule[],
  connections: BrainConnection[],
  delegations: BrainDelegation[],
  settings: AgentSettings,
  existingSuggestions: AgentSuggestion[],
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

  // 1. Identificar módulos isolados ou com apenas 1 conexão
  const connectionCounts = new Map<string, number>()
  modules.forEach((m) => connectionCounts.set(m.id, 0))
  connections.forEach((c) => {
    connectionCounts.set(c.fromModuleId, (connectionCounts.get(c.fromModuleId) || 0) + 1)
    connectionCounts.set(c.toModuleId, (connectionCounts.get(c.toModuleId) || 0) + 1)
  })

  // Procurar oportunidades de conexão
  for (const modA of modules) {
    for (const modB of modules) {
      if (modA.id === modB.id) continue
      if (hasConnection(modA.id, modB.id)) continue
      if (isAlreadySuggested(modA.id, modB.id, 'connection')) continue

      // Regra 1: Módulo com baixa conectividade com um nó central (ex: percepção, análise ou memória)
      const aCount = connectionCounts.get(modA.id) || 0
      const bCount = connectionCounts.get(modB.id) || 0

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

      if (aIsInput && bIsProc && !hasConnection(modA.id, modB.id)) {
        shouldSuggestConn = true
        connTitle = `Ligar ${modA.name} ao ${modB.name}`
        connText = `O módulo "${modA.name}" coleta informações brutas e precisa descarregar de forma direta no "${modB.name}" para evitar sobrecarga.`
        connLabel = 'Fluxo de dados e triagem'
      } else if (aIsProc && bIsExec && !hasConnection(modA.id, modB.id)) {
        shouldSuggestConn = true
        connTitle = `Conectar ${modA.name} com ${modB.name}`
        connText = `Recomendado estabelecer ponte direta para que conclusões do "${modA.name}" virem ordens práticas no "${modB.name}".`
        connLabel = 'Diretrizes de execução'
      } else if (aIsCreative && (bIsProc || aIsMemory) && !hasConnection(modA.id, modB.id)) {
        shouldSuggestConn = true
        connTitle = `Integrar ${modA.name} ao ${modB.name}`
        connText = `A inteligência criativa de "${modA.name}" ganha muito ao dialogar com a base do "${modB.name}".`
        connLabel = 'Validação e intercâmbio de insights'
      } else if ((aCount === 0 || bCount === 0) && newSuggestions.length < 2) {
        shouldSuggestConn = true
        connTitle = `Conectar parte isolada (${modA.name} ↔ ${modB.name})`
        connText = `O módulo "${aCount === 0 ? modA.name : modB.name}" está isolado na rede. Recomendo criar este vínculo para mantê-lo integrado ao fluxo de pensamento.`
        connLabel = 'Integração de nó isolado'
      }

      if (shouldSuggestConn && newSuggestions.length < 2) {
        newSuggestions.push({
          id: `sug-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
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
          id: `sug-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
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

  // Montar resposta do Chat baseada no estilo configurado
  let replyText = ''

  const isAskingDelegation = /deleg|passar|repassar|tarefa|fun[çc][aã]o/i.test(lowerPrompt)
  const isAskingConnection = /conect|ligar|linha|conectar|link|unir/i.test(lowerPrompt)
  const isAskingReview = /revis|analis|opini|como est|diagn/i.test(lowerPrompt)

  if (isDirect) {
    // Estilo DIRETO: Respostas curtas, objetivas e em tópicos rápidos
    if (newSuggestions.length === 0) {
      replyText = `Mapa equilibrado: ${modules.length} módulos, ${connections.length} conexões e ${delegations.length} delegações. Nenhuma lacuna urgente detectada no momento.`
    } else {
      const bulletList = newSuggestions
        .map(
          (s, idx) =>
            `${idx + 1}. [${s.type === 'connection' ? 'Conexão' : 'Delegação'}] ${s.title}`,
        )
        .join('\n')

      replyText = `Diagnóstico rápido:\n${bulletList}\n\nEnviei ${newSuggestions.length} sugestão(ões) para a sua aba de Sugestões. Você pode aceitá-las com 1 clique para aplicar ao mapa.`
    }
  } else {
    // Estilo DETALHADO: Explicação aprofundada dos impactos cognitivos e organizacionais
    if (newSuggestions.length === 0) {
      replyText = `Examinando a topologia do seu cérebro digital com ${modules.length} partes ativas, as vias neurais estão bem distribuídas. As ${connections.length} conexões existentes suportam o tráfego atual das ${delegations.length} delegações registradas sem criar gargalos óbvios. Recomendo criar novos módulos caso queira expandir uma área específica de estudo ou projeto.`
    } else {
      let analysisOpening = 'Fiz uma análise completa da arquitetura do seu cérebro digital.'
      if (isAskingDelegation) {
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
          return `• Delegação proposta (${fromName} ➔ ${toName}): ${s.text} Reduz a carga cognitiva liberando ${fromName} para focar estritamente em sua função primária.`
        })
        .join('\n\n')

      replyText = `${analysisOpening}\n\n${explanations}\n\nAdicionei essas recomendações na sua fila de Sugestões. Lá você pode aceitar cada uma para atualizar o mapa na hora, ou personalizar os detalhes antes de aplicar.`
    }
  }

  return {
    replyText,
    newSuggestions,
  }
}
