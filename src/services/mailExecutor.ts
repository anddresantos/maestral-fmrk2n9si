import {
  AgentSettings,
  AgentSuggestion,
  BrainConnection,
  BrainDelegation,
  BrainModule,
  LearningTopic,
  MailReceipt,
} from '@/types/brain'
import { analyzeBrainWithRules } from '@/services/aiAgent'
import { buildBrainStatusText } from '@/services/mailStatus'
import {
  MAIL_MAX_CHARS,
  ParsedLetter,
  isPlainObject,
  splitLetters,
  validateLetter,
} from '@/services/mailCarrier'

/** Quantidade máxima de recibos executados guardados como memória do agente. */
export const MAIL_MEMORY_LIMIT = 200

export interface MailboxState {
  modules: BrainModule[]
  connections: BrainConnection[]
  delegations: BrainDelegation[]
  learningTopics: LearningTopic[]
  suggestions: AgentSuggestion[]
}

export interface MailboxResult {
  state: MailboxState
  receipts: MailReceipt[]
}

interface ActionOutcome {
  ok: boolean
  state?: MailboxState
  resumo?: string
  aprendizado?: string
  motivo?: string
}

const newId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`

const norm = (value: string) => value.trim().toLowerCase()

const findModule = (modules: BrainModule[], ref: string) => {
  const r = norm(ref)
  return modules.find((m) => m.id === ref || norm(m.name) === r)
}

const appendNotes = (prev: string | undefined, add: string | undefined) => {
  if (!add) return prev
  return prev ? `${prev}\n${add}` : add
}

function criarModulo(state: MailboxState, p: ParsedLetter['parametros']): ActionOutcome {
  if (state.modules.some((m) => norm(m.name) === norm(p.nome))) {
    return { ok: false, motivo: `já existe um módulo chamado "${p.nome}".` }
  }
  const idx = state.modules.length
  const modulo: BrainModule = {
    id: newId('mod'),
    name: p.nome,
    functionName: p.funcao,
    description: p.descricao ?? '',
    tags: [],
    position: { x: 80 + (idx % 4) * 240, y: 80 + Math.floor(idx / 4) * 180 },
  }
  return {
    ok: true,
    state: { ...state, modules: [...state.modules, modulo] },
    resumo: `Módulo "${p.nome}" criado no mapa (função: ${p.funcao}).`,
    aprendizado: `Registrei o pedido de criar o módulo "${p.nome}" para a função "${p.funcao}".`,
  }
}

function conectar(state: MailboxState, p: ParsedLetter['parametros']): ActionOutcome {
  const origem = findModule(state.modules, p.moduloOrigem)
  if (!origem) return { ok: false, motivo: `módulo de origem "${p.moduloOrigem}" não encontrado.` }
  const destino = findModule(state.modules, p.moduloDestino)
  if (!destino)
    return { ok: false, motivo: `módulo de destino "${p.moduloDestino}" não encontrado.` }
  if (origem.id === destino.id) {
    return { ok: false, motivo: 'origem e destino são o mesmo módulo.' }
  }
  const aprendizado = `Registrei a ligação entre "${origem.name}" e "${destino.name}".`
  const existe = state.connections.some(
    (c) =>
      (c.fromModuleId === origem.id && c.toModuleId === destino.id) ||
      (c.fromModuleId === destino.id && c.toModuleId === origem.id),
  )
  if (existe) {
    return {
      ok: true,
      state,
      resumo: `"${origem.name}" e "${destino.name}" já estavam conectados; nada foi alterado.`,
      aprendizado,
    }
  }
  const conexao: BrainConnection = {
    id: newId('conn'),
    fromModuleId: origem.id,
    toModuleId: destino.id,
    label: p.rotulo,
    createdAt: new Date().toISOString(),
  }
  return {
    ok: true,
    state: { ...state, connections: [...state.connections, conexao] },
    resumo: `Conexão criada: "${origem.name}" → "${destino.name}".`,
    aprendizado,
  }
}

function delegar(
  state: MailboxState,
  p: ParsedLetter['parametros'],
  remetente: string,
): ActionOutcome {
  const origem = findModule(state.modules, p.moduloOrigem)
  if (!origem) return { ok: false, motivo: `módulo de origem "${p.moduloOrigem}" não encontrado.` }
  const destino = findModule(state.modules, p.moduloDestino)
  if (!destino)
    return { ok: false, motivo: `módulo de destino "${p.moduloDestino}" não encontrado.` }
  const aprendizado = `Registrei a delegação "${p.funcao}" de "${origem.name}" para "${destino.name}".`
  const existe = state.delegations.some(
    (d) => d.fromModuleId === origem.id && d.toModuleId === destino.id && d.taskName === p.funcao,
  )
  if (existe) {
    return {
      ok: true,
      state,
      resumo: `A delegação "${p.funcao}" já existia; nada foi alterado.`,
      aprendizado,
    }
  }
  const delegacao: BrainDelegation = {
    id: newId('del'),
    fromModuleId: origem.id,
    toModuleId: destino.id,
    taskName: p.funcao,
    description: `Delegada pelo Correio (remetente: ${remetente}).`,
    status: 'ativa',
    createdAt: new Date().toISOString(),
  }
  return {
    ok: true,
    state: { ...state, delegations: [...state.delegations, delegacao] },
    resumo: `Delegação criada: "${p.funcao}" de "${origem.name}" para "${destino.name}".`,
    aprendizado,
  }
}

function registrarEstudo(state: MailboxState, p: ParsedLetter['parametros']): ActionOutcome {
  let moduleId: string
  if (p.modulo) {
    const m = findModule(state.modules, p.modulo)
    if (!m) return { ok: false, motivo: `módulo "${p.modulo}" não encontrado.` }
    moduleId = m.id
  } else {
    const primeiro = state.modules[0]
    if (!primeiro) {
      return {
        ok: false,
        motivo: 'não há módulo no mapa para vincular o tema. Crie um módulo antes.',
      }
    }
    moduleId = primeiro.id
  }

  const agora = new Date().toISOString()
  const existente = state.learningTopics.find((t) => norm(t.title) === norm(p.topico))
  let learningTopics: LearningTopic[]
  let resumo: string

  if (existente) {
    const progress = Math.min(100, existente.progress + 10)
    const atualizado: LearningTopic = {
      ...existente,
      sessions: existente.sessions + 1,
      lastStudiedAt: agora,
      progress,
      status: progress >= 100 ? 'concluido' : existente.status,
      notes: appendNotes(existente.notes, p.conteudo),
    }
    learningTopics = state.learningTopics.map((t) => (t.id === existente.id ? atualizado : t))
    resumo = `Sessão registrada em "${p.topico}" (${atualizado.sessions} sessões, progresso ${progress}%).`
  } else {
    const criado: LearningTopic = {
      id: newId('topic'),
      moduleId,
      title: p.topico,
      level: 'iniciante',
      progress: 10,
      sessions: 1,
      lastStudiedAt: agora,
      status: 'em-andamento',
      notes: p.conteudo || undefined,
      createdAt: agora,
    }
    learningTopics = [...state.learningTopics, criado]
    resumo = `Tema "${p.topico}" criado em Aprendizado, com a primeira sessão registrada.`
  }

  return {
    ok: true,
    state: { ...state, learningTopics },
    resumo,
    aprendizado: p.conteudo
      ? `Registrei o estudo de "${p.topico}": ${p.conteudo}`
      : `Registrei uma sessão de estudo de "${p.topico}".`,
  }
}

function pedirSugestao(
  state: MailboxState,
  p: ParsedLetter['parametros'],
  settings: AgentSettings,
): ActionOutcome {
  const { newSuggestions } = analyzeBrainWithRules(
    p.assunto,
    state.modules,
    state.connections,
    state.delegations,
    settings,
    state.suggestions,
    state.learningTopics,
    [],
  )
  return {
    ok: true,
    state: { ...state, suggestions: [...newSuggestions, ...state.suggestions] },
    resumo:
      newSuggestions.length > 0
        ? `${newSuggestions.length} sugestão(ões) gerada(s) sobre "${p.assunto}" e enviada(s) para Sugestões.`
        : `Nenhuma sugestão nova sobre "${p.assunto}" no momento.`,
    aprendizado: `Registrei o pedido de sugestão sobre "${p.assunto}".`,
  }
}

/** Não altera o estado: o recibo traz um resumo copiável do cérebro. */
function consultarEstado(state: MailboxState): ActionOutcome {
  const resumo = buildBrainStatusText(state)
  return {
    ok: true,
    resumo,
    aprendizado: 'Consultei o estado atual do cérebro para o carteiro; nada foi alterado.',
  }
}

function runAction(
  letter: ParsedLetter,
  state: MailboxState,
  settings: AgentSettings,
): ActionOutcome {
  const p = letter.parametros
  switch (letter.acao) {
    case 'criar_modulo':
      return criarModulo(state, p)
    case 'conectar':
      return conectar(state, p)
    case 'delegar':
      return delegar(state, p, letter.remetente)
    case 'registrar_estudo':
      return registrarEstudo(state, p)
    case 'pedir_sugestao':
      return pedirSugestao(state, p, settings)
    case 'consultar_estado':
      return consultarEstado(state)
  }
}

const readField = (value: unknown, key: string): string => {
  if (!isPlainObject(value)) return '—'
  const v = value[key]
  return typeof v === 'string' && v.trim() ? v.trim() : '—'
}

/**
 * Lê o texto colado, valida cada carta e executa as válidas em sequência.
 * Cartas inválidas geram recibo "recusado" e não alteram o estado.
 */
export function executeMailbox(
  text: string,
  allowedSenders: string[],
  initial: MailboxState,
  settings: AgentSettings,
): MailboxResult {
  let state = initial
  const receipts: MailReceipt[] = []

  for (const chunk of splitLetters(text)) {
    const base = {
      id: newId('mail'),
      createdAt: new Date().toISOString(),
    }
    const refuse = (motivo: string, remetente = '—', acao = '—') => {
      receipts.push({
        ...base,
        remetente,
        acao,
        status: 'recusado',
        resumo: `Carta recusada: ${motivo}`,
        aprendizado: 'Nada foi executado, então nada foi aprendido com esta carta.',
      })
    }

    if (chunk.parseError) {
      refuse(chunk.parseError)
      continue
    }
    if (chunk.raw.length > MAIL_MAX_CHARS) {
      refuse(`a carta tem ${chunk.raw.length} caracteres; o limite é ${MAIL_MAX_CHARS}.`)
      continue
    }

    const check = validateLetter(chunk.value, allowedSenders)
    const letter = check.letter
    if (!check.ok || !letter) {
      refuse(
        check.motivo ?? 'carta inválida.',
        readField(chunk.value, 'remetente'),
        readField(chunk.value, 'acao'),
      )
      continue
    }

    let outcome: ActionOutcome
    try {
      outcome = runAction(letter, state, settings)
    } catch (error) {
      const detalhe = error instanceof Error ? error.message : String(error)
      outcome = {
        ok: false,
        motivo: `erro interno ao executar a ação: ${detalhe || '(sem mensagem)'}.`,
      }
    }
    if (!outcome.ok) {
      // Ações de leitura (ex.: consultar_estado) não mudam o estado: `state`
      // ausente aqui é normal e NÃO significa recusa.
      refuse(
        outcome.motivo ?? 'motivo não informado pela ação (provável erro interno).',
        letter.remetente,
        letter.acao,
      )
      continue
    }

    if (outcome.state) state = outcome.state
    receipts.push({
      ...base,
      remetente: letter.remetente,
      acao: letter.acao,
      status: 'executado',
      resumo: outcome.resumo ?? '',
      aprendizado: outcome.aprendizado ?? '',
    })
  }

  return { state, receipts }
}
