import { MailReceipt } from '@/types/brain'
import { buildBrainStatusText } from '@/services/mailStatus'
import { MailboxState } from '@/services/mailExecutor'

/** Limite de segurança de ciclos automáticos do loop Motor. */
export const MOTOR_MAX_CYCLES = 8

/** Chaves de configuração do Motor (padrão cerebro_digital_*_v1). */
export const MOTOR_STORAGE_KEYS = {
  CONFIG: 'cerebro_digital_motor_config_v1',
} as const

export interface MotorConfig {
  /** URL base da API local do Ollama. */
  url: string
  /** Nome do modelo criado via Modelfile (ex.: motor-maestral). */
  model: string
}

export const DEFAULT_MOTOR_CONFIG: MotorConfig = {
  url: 'http://localhost:11434',
  model: 'motor-maestral',
}

export function loadMotorConfig(): MotorConfig {
  try {
    const saved = localStorage.getItem(MOTOR_STORAGE_KEYS.CONFIG)
    if (!saved) return { ...DEFAULT_MOTOR_CONFIG }
    const parsed = JSON.parse(saved) as Partial<MotorConfig>
    return {
      url:
        typeof parsed.url === 'string' && parsed.url.trim()
          ? parsed.url.trim()
          : DEFAULT_MOTOR_CONFIG.url,
      model:
        typeof parsed.model === 'string' && parsed.model.trim()
          ? parsed.model.trim()
          : DEFAULT_MOTOR_CONFIG.model,
    }
  } catch {
    return { ...DEFAULT_MOTOR_CONFIG }
  }
}

export function saveMotorConfig(config: MotorConfig) {
  try {
    localStorage.setItem(MOTOR_STORAGE_KEYS.CONFIG, JSON.stringify(config))
  } catch {
    // storage indisponível: a configuração segue apenas em memória
  }
}

const normalizeBase = (url: string) => url.trim().replace(/\/+$/, '')

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

/**
 * Testa a conexão com o Ollama local (GET {url}/ — ele responde "Ollama is running").
 * Erro de CORS ou rede também chega aqui como falso (offline para o navegador).
 */
export async function checkOllama(url: string, timeoutMs = 5000): Promise<boolean> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    const res = await fetch(`${normalizeBase(url)}/`, { signal: controller.signal })
    clearTimeout(timer)
    return res.ok
  } catch {
    return false
  }
}

/** Uma rodada de conversa com o Ollama (não-streaming, simples e síncrona por ciclo). */
export async function chatWithOllama(
  url: string,
  model: string,
  messages: OllamaChatMessage[],
  signal?: AbortSignal,
): Promise<string> {
  const res = await fetch(`${normalizeBase(url)}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: false }),
    signal,
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`o Ollama respondeu ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ''}.`)
  }
  const data = (await res.json()) as { message?: { content?: unknown } }
  const content = data.message?.content
  if (typeof content !== 'string') {
    throw new Error('a resposta veio sem texto (campo message.content ausente).')
  }
  return content
}

/**
 * Descarta o bloco de raciocínio do modelo (qwen3.5 usa <think>…</think>),
 * deixando apenas o conteúdo com as cartas JSON.
 */
export function stripThinking(text: string): string {
  let out = text.replace(/<think>[\s\S]*?<\/think>/gi, '')
  const unclosed = out.toLowerCase().lastIndexOf('<think>')
  if (unclosed >= 0) out = out.slice(0, unclosed)
  return out.trim()
}

/** Bloco de texto com os recibos da última rodada, para a próxima mensagem ao motor. */
export function formatReceiptsForMotor(receipts: MailReceipt[]): string {
  if (receipts.length === 0) return '(nenhuma carta executada na rodada anterior).'
  return receipts
    .map((r) => {
      const status = r.status === 'executado' ? 'Executado' : 'Recusado'
      const primeira = r.resumo.split('\n')[0]
      return `- [${status}] ${r.acao}: ${primeira}`
    })
    .join('\n')
}

/** Monta o texto de estado do cérebro a partir da fatia usada pelo Correio. */
export function statusTextFromState(state: MailboxState): string {
  return buildBrainStatusText(state)
}
