import { AgentSettings, MailReceipt } from '@/types/brain'

/** Tamanho máximo de uma carta (caracteres do JSON). */
export const MAIL_MAX_CHARS = 10000

/** Remetentes aceitos quando nada foi configurado em Configurações. */
export const DEFAULT_ALLOWED_SENDERS = ['ollama']

export const MAIL_ACTIONS = [
  'criar_modulo',
  'conectar',
  'delegar',
  'registrar_estudo',
  'pedir_sugestao',
  'consultar_estado',
] as const

export type MailAction = (typeof MAIL_ACTIONS)[number]

export const MAIL_ACTION_LABELS: Record<MailAction, string> = {
  criar_modulo: 'Criar módulo',
  conectar: 'Conectar módulos',
  delegar: 'Delegar tarefa',
  registrar_estudo: 'Registrar estudo',
  pedir_sugestao: 'Pedir sugestão',
  consultar_estado: 'Consultar estado',
}

/** Campos de "parametros" por ação. */
export const MAIL_FIELDS: Record<MailAction, { required: string[]; optional: string[] }> = {
  criar_modulo: { required: ['nome', 'funcao'], optional: ['descricao'] },
  conectar: { required: ['moduloOrigem', 'moduloDestino'], optional: ['rotulo'] },
  delegar: { required: ['moduloOrigem', 'moduloDestino', 'funcao'], optional: [] },
  registrar_estudo: { required: ['topico'], optional: ['conteudo', 'modulo'] },
  pedir_sugestao: { required: ['assunto'], optional: [] },
  consultar_estado: { required: [], optional: [] },
}

export const MAIL_EXAMPLES: Record<MailAction, object> = {
  criar_modulo: {
    remetente: 'ollama',
    acao: 'criar_modulo',
    parametros: {
      nome: 'Estudo de Inglês',
      funcao: 'Captura e Triagem de Ideias',
      descricao: 'Módulo para organizar vocabulário e rotinas de inglês.',
    },
  },
  conectar: {
    remetente: 'ollama',
    acao: 'conectar',
    parametros: {
      moduloOrigem: 'Estudo de Inglês',
      moduloDestino: 'Memória e Arquivo',
      rotulo: 'alimenta',
    },
  },
  delegar: {
    remetente: 'ollama',
    acao: 'delegar',
    parametros: {
      moduloOrigem: 'Estudo de Inglês',
      moduloDestino: 'Ação e Execução',
      funcao: 'Revisar vocabulário semanal',
    },
  },
  registrar_estudo: {
    remetente: 'ollama',
    acao: 'registrar_estudo',
    parametros: {
      topico: 'Vocabulário básico',
      conteudo: 'Revisei 20 palavras novas.',
    },
  },
  pedir_sugestao: {
    remetente: 'ollama',
    acao: 'pedir_sugestao',
    parametros: {
      assunto: 'Como organizar minha rotina de estudos?',
    },
  },
  consultar_estado: {
    remetente: 'ollama',
    acao: 'consultar_estado',
    parametros: {},
  },
}

/** Caixa de entrada de exemplo: duas cartas que funcionam em qualquer cérebro. */
export const EXAMPLE_INBOX = JSON.stringify(
  [MAIL_EXAMPLES.criar_modulo, MAIL_EXAMPLES.pedir_sugestao],
  null,
  2,
)

export const isMailAction = (value: string): value is MailAction =>
  (MAIL_ACTIONS as readonly string[]).includes(value)

export const actionLabel = (acao: string) => (isMailAction(acao) ? MAIL_ACTION_LABELS[acao] : acao)

const normalizeSender = (value: string) => value.trim().toLowerCase()

/** Lista de remetentes permitidos (minúsculas), com o padrão "ollama". */
export function getAllowedSenders(settings: Pick<AgentSettings, 'allowedSenders'>): string[] {
  const list = (settings.allowedSenders ?? []).map(normalizeSender).filter(Boolean)
  return list.length > 0 ? Array.from(new Set(list)) : DEFAULT_ALLOWED_SENDERS
}

/** Converte o texto digitado ("ollama, outro") em lista normalizada. */
export function parseSenderList(text: string): string[] {
  return Array.from(
    new Set(
      text
        .split(/[,;\n]/)
        .map(normalizeSender)
        .filter(Boolean),
    ),
  )
}

export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export interface ParsedLetter {
  remetente: string
  acao: MailAction
  parametros: Record<string, string>
}

export interface LetterCheck {
  ok: boolean
  letter?: ParsedLetter
  motivo?: string
}

/** Valida uma carta já parseada. Não executa nada. */
export function validateLetter(value: unknown, allowedSenders: string[]): LetterCheck {
  const fail = (motivo: string): LetterCheck => ({ ok: false, motivo })
  const pass = (letter: ParsedLetter): LetterCheck => ({ ok: true, letter })
  if (!isPlainObject(value)) {
    return fail('a carta não é um objeto JSON com "remetente", "acao" e "parametros".')
  }

  const remetenteRaw = value.remetente
  const remetente = typeof remetenteRaw === 'string' ? normalizeSender(remetenteRaw) : ''
  if (!remetente) return fail('campo "remetente" ausente ou vazio.')
  if (!allowedSenders.includes(remetente)) {
    return fail(
      `remetente "${remetente}" não está na lista de remetentes permitidos (${allowedSenders.join(', ')}). Ajuste em Configurações, se necessário.`,
    )
  }

  const acaoRaw = value.acao
  const acao = typeof acaoRaw === 'string' ? acaoRaw.trim() : ''
  if (!acao) return fail('campo "acao" ausente.')
  if (!isMailAction(acao)) {
    return fail(`ação "${acao}" desconhecida. Ações válidas: ${MAIL_ACTIONS.join(', ')}.`)
  }

  const spec = MAIL_FIELDS[acao]
  // Ações sem campos obrigatórios aceitam "parametros" omitido ou vazio.
  const paramsRaw =
    spec.required.length === 0 && (value.parametros === undefined || value.parametros === null)
      ? {}
      : value.parametros
  if (!isPlainObject(paramsRaw)) {
    return fail('campo "parametros" ausente ou não é um objeto JSON.')
  }

  const parametros: Record<string, string> = {}
  for (const campo of spec.required) {
    const v = paramsRaw[campo]
    if (typeof v !== 'string' || !v.trim()) {
      return fail(`campo obrigatório "${campo}" ausente em "parametros" (ação ${acao}).`)
    }
    parametros[campo] = v.trim()
  }
  for (const campo of spec.optional) {
    const v = paramsRaw[campo]
    if (v === undefined || v === null) continue
    if (typeof v !== 'string') return fail(`campo "${campo}" deve ser texto.`)
    if (v.trim()) parametros[campo] = v.trim()
  }

  return pass({ remetente, acao, parametros })
}

export interface LetterChunk {
  raw: string
  value?: unknown
  parseError?: string
}

/**
 * Separa o texto colado em cartas: um JSON único (objeto ou array), vários
 * objetos/arrays em sequência (uma carta por linha ou bloco) ou um array.
 */
export function splitLetters(text: string): LetterChunk[] {
  const trimmed = text.trim()
  if (!trimmed) return []

  try {
    const whole: unknown = JSON.parse(trimmed)
    const items = Array.isArray(whole) ? whole : [whole]
    return items.map((value) => ({ raw: JSON.stringify(value), value }))
  } catch {
    // Não é um JSON único: procura blocos de nível superior.
  }

  const chunks: LetterChunk[] = []
  const pushBlock = (block: string) => {
    try {
      const parsed: unknown = JSON.parse(block)
      const items = Array.isArray(parsed) ? parsed : [parsed]
      items.forEach((value) => chunks.push({ raw: JSON.stringify(value), value }))
    } catch {
      chunks.push({ raw: block, parseError: 'JSON inválido (sintaxe quebrada nesta carta).' })
    }
  }

  let depth = 0
  let start = -1
  let inString = false
  let escaped = false
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"' && depth > 0) {
      inString = true
    } else if (ch === '{' || ch === '[') {
      if (depth === 0) start = i
      depth++
    } else if (ch === '}' || ch === ']') {
      if (depth > 0) {
        depth--
        if (depth === 0 && start >= 0) {
          pushBlock(trimmed.slice(start, i + 1))
          start = -1
        }
      }
    }
  }
  if (depth > 0 && start >= 0) {
    chunks.push({
      raw: trimmed.slice(start),
      parseError: 'JSON incompleto (chave ou colchete sem fechamento).',
    })
  }

  return chunks
}

/** Memória do agente: lembra quais ações o Correio mais executou. */
export function describeMailHabits(memory: MailReceipt[]): string | null {
  const counts = new Map<string, number>()
  for (const r of memory) {
    if (r.status !== 'executado') continue
    counts.set(r.acao, (counts.get(r.acao) ?? 0) + 1)
  }

  let best: { acao: string; n: number } | null = null
  for (const [acao, n] of counts) {
    if (!best || n > best.n) best = { acao, n }
  }
  if (!best || best.n < 2) return null

  return `Pelo Correio, o pedido mais frequente até agora é "${actionLabel(best.acao).toLowerCase()}" (${best.n} vezes).`
}
