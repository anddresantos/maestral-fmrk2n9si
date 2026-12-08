import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bot, CircleStop, Send, Sparkles, User } from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { MailboxState } from '@/services/mailExecutor'
import { getAllowedSenders, splitLetters, validateLetter } from '@/services/mailCarrier'
import { MailReceipt } from '@/types/brain'
import ReceiptRow from '@/components/correio/ReceiptRow'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import {
  DEFAULT_MOTOR_CONFIG,
  MOTOR_MAX_CYCLES,
  MotorConfig,
  OllamaChatMessage,
  chatWithOllama,
  checkOllama,
  formatReceiptsForMotor,
  loadMotorConfig,
  saveMotorConfig,
  statusTextFromState,
  stripThinking,
} from '@/services/motorOllama'

type MotorMsgKind = 'user' | 'motor' | 'system' | 'receipts'

interface MotorMessage {
  id: string
  kind: MotorMsgKind
  /** Texto do balão (user/motor) ou aviso do sistema. */
  text: string
  /** Recibos anexados (kind=receipts). */
  receipts?: MailReceipt[]
  /** Mensagem enviada automaticamente pelo loop (não digitada pelo usuário). */
  auto?: boolean
  timestamp: number
}

const uid = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

const DICA_ORIGINS =
  'Para o navegador acessar o Ollama de um domínio externo, execute no terminal: launchctl setenv OLLAMA_ORIGINS "*" e reinicie o Ollama.'

export default function Motor() {
  const brain = useBrain()

  // ---------- configuração (localStorage, padrão cerebro_digital_*_v1) ----------
  const [config, setConfig] = useState<MotorConfig>(() => loadMotorConfig())
  const configRef = useRef(config)
  useEffect(() => {
    configRef.current = config
    saveMotorConfig(config)
  }, [config])

  // ---------- conexão ----------
  const [online, setOnline] = useState<boolean | null>(null)
  const [checking, setChecking] = useState(false)

  const testConnection = useCallback(async () => {
    setChecking(true)
    setOnline(await checkOllama(configRef.current.url))
    setChecking(false)
  }, [])
  useEffect(() => {
    testConnection()
  }, [testConnection])

  // ---------- conversa e loop ----------
  const [messages, setMessages] = useState<MotorMessage[]>([])
  const [input, setInput] = useState('')
  const [running, setRunning] = useState(false)
  const stopRef = useRef(false)
  const abortRef = useRef<AbortController | null>(null)
  const brainRef = useRef(brain)
  useEffect(() => {
    brainRef.current = brain
  })
  const scrollRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight })
  }, [messages])

  const pushMsg = useCallback((msg: MotorMessage) => {
    setMessages((prev) => [...prev, msg])
  }, [])

  const pushSystem = useCallback(
    (motivo: string) => {
      pushMsg({
        id: uid('sys'),
        kind: 'system',
        text: motivo,
        timestamp: Date.now(),
      })
    },
    [pushMsg],
  )

  const handleStop = useCallback(() => {
    stopRef.current = true
    abortRef.current?.abort()
  }, [])

  const runLoop = useCallback(
    async (seed: string) => {
      // Fatia de estado que o Correio usa (o resumo vem de buildBrainStatusText).
      let estado: MailboxState = {
        modules: brainRef.current.modules,
        connections: brainRef.current.connections,
        delegations: brainRef.current.delegations,
        learningTopics: brainRef.current.learningTopics,
        suggestions: brainRef.current.suggestions,
      }
      let recibosAnteriores: MailReceipt[] = []
      const historico: OllamaChatMessage[] = []
      const allowed = getAllowedSenders(brainRef.current.settings)
      stopRef.current = false
      setRunning(true)

      try {
        for (let cycle = 1; cycle <= MOTOR_MAX_CYCLES; cycle++) {
          const resumo = statusTextFromState(estado)
          const content =
            cycle === 1
              ? `${seed}\n\nESTADO ATUAL DO CÉREBRO:\n${resumo}`
              : `RECIBOS DA ÚLTIMA RODADA:\n${formatReceiptsForMotor(recibosAnteriores)}\n\nESTADO ATUAL DO CÉREBRO:\n${resumo}\n\n(Se não houver mais nada a fazer, responda apenas em texto, sem carta JSON.)`

          pushMsg({
            id: uid('usr'),
            kind: 'user',
            text: content,
            auto: cycle > 1,
            timestamp: Date.now(),
          })
          historico.push({ role: 'user', content })

          if (stopRef.current) {
            pushSystem('Loop interrompido: você clicou em Parar.')
            return
          }

          // Fala com o Ollama local (direto do navegador).
          const controller = new AbortController()
          abortRef.current = controller
          let raw: string
          try {
            raw = await chatWithOllama(
              configRef.current.url,
              configRef.current.model,
              historico,
              controller.signal,
            )
          } catch (err) {
            const abortado = err instanceof DOMException && err.name === 'AbortError'
            pushSystem(
              abortado
                ? 'Loop interrompido: você clicou em Parar.'
                : `Loop interrompido: falha na conexão com o Ollama (${
                    err instanceof Error ? err.message : String(err)
                  }). Verifique o status de conexão acima.`,
            )
            return
          } finally {
            abortRef.current = null
          }

          if (stopRef.current) {
            pushSystem('Loop interrompido: você clicou em Parar.')
            return
          }

          const resposta = stripThinking(raw)
          historico.push({ role: 'assistant', content: resposta.slice(0, 4000) })
          pushMsg({ id: uid('mot'), kind: 'motor', text: resposta, timestamp: Date.now() })

          // Mesma extração/validação do fluxo da Correio (sem duplicar lógica).
          const chunks = splitLetters(resposta)
          const validas = chunks.filter((c) => !c.parseError && validateLetter(c.value, allowed).ok)

          if (chunks.length > 0) {
            const result = brainRef.current.runMailbox(resposta)
            pushMsg({
              id: uid('rcp'),
              kind: 'receipts',
              text: '',
              receipts: result.receipts,
              timestamp: Date.now(),
            })
            recibosAnteriores = result.receipts
            estado = result.state
          }

          if (validas.length === 0) {
            pushSystem(
              chunks.length === 0
                ? 'Loop encerrado: o motor respondeu sem nenhuma carta JSON (provavelmente concluiu o objetivo). Digite uma nova mensagem para retomar.'
                : 'Loop encerrado: o motor respondeu, mas nenhuma carta JSON válida foi reconhecida. Digite uma nova mensagem para retomar.',
            )
            return
          }

          if (cycle === MOTOR_MAX_CYCLES) {
            pushSystem(
              `Loop pausado: limite de ${MOTOR_MAX_CYCLES} ciclos automáticos atingido. Digite uma mensagem para continuar.`,
            )
            return
          }
        }
      } finally {
        setRunning(false)
      }
    },
    [pushMsg, pushSystem],
  )

  const handleSend = useCallback(() => {
    const texto = input.trim()
    if (!texto || running) return
    setInput('')
    void runLoop(texto)
  }, [input, running, runLoop])

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      handleSend()
    }
  }

  const status = useMemo(() => {
    if (checking) return { dot: 'bg-amber-500', text: 'Verificando conexão…' }
    if (online === null) return { dot: 'bg-slate-400', text: 'Conexão não verificada' }
    return online
      ? { dot: 'bg-emerald-600', text: 'Conectado ao Ollama' }
      : { dot: 'bg-red-600', text: 'Offline (sem resposta do Ollama)' }
  }, [checking, online])

  return (
    <div className="space-y-4" aria-label="Motor de decisões com o Ollama">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Motor</h1>
          <p className="text-sm text-muted-foreground">
            Conversa direta com o seu Ollama local; ele decide e o Maestral executa.
          </p>
        </div>
        <div className="flex items-center gap-2" role="status">
          <span className={cn('h-2.5 w-2.5 rounded-full', status.dot)} aria-hidden="true" />
          <span className="text-sm text-muted-foreground">{status.text}</span>
        </div>
      </div>

      {online === false && (
        <div
          role="note"
          className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900"
        >
          <p className="font-semibold">Ollama não respondeu.</p>
          <p className="mt-1 text-muted-foreground">{DICA_ORIGINS}</p>
        </div>
      )}

      {/* Configuração — bloco recolhido (resumo primeiro, detalhe sob demanda) */}
      <details className="rounded-xl border border-slate-200 bg-white">
        <summary className="cursor-pointer select-none px-4 py-3 text-sm font-medium text-slate-900">
          Configuração do motor
        </summary>
        <div className="space-y-3 border-t border-slate-200 p-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="flex-1 space-y-1">
              <Label htmlFor="motor-url" className="text-xs text-muted-foreground">
                URL do Ollama
              </Label>
              <Input
                id="motor-url"
                type="url"
                value={config.url}
                onChange={(e) => setConfig((c) => ({ ...c, url: e.target.value }))}
                placeholder={DEFAULT_MOTOR_CONFIG.url}
                className="font-mono text-xs"
                autoComplete="off"
              />
            </div>
            <div className="flex-1 space-y-1">
              <Label htmlFor="motor-model" className="text-xs text-muted-foreground">
                Modelo
              </Label>
              <Input
                id="motor-model"
                value={config.model}
                onChange={(e) => setConfig((c) => ({ ...c, model: e.target.value }))}
                placeholder={DEFAULT_MOTOR_CONFIG.model}
                className="font-mono text-xs"
                autoComplete="off"
              />
            </div>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={testConnection}>
            {checking ? 'Testando…' : 'Testar conexão'}
          </Button>
        </div>
      </details>

      {/* CONVERSA */}
      <Card className="border-slate-200">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            Conversa com o motor
            <Badge variant="secondary">{config.model}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div
            ref={scrollRef}
            className="flex h-[55dvh] flex-col gap-3 overflow-y-auto rounded-xl bg-slate-50 p-3"
            aria-label="Mensagens da conversa"
            aria-live="polite"
          >
            {messages.length === 0 && (
              <div className="m-auto max-w-sm text-center text-sm text-muted-foreground">
                <Sparkles className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
                Digite o objetivo da sessão. O Maestral envia o estado do cérebro ao motor, executa
                as cartas que ele devolver e segue o loop até você parar.
              </div>
            )}
            {messages.map((msg) => {
              if (msg.kind === 'user') {
                return (
                  <div key={msg.id} className="flex flex-row-reverse items-end gap-2">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                      aria-hidden="true"
                    >
                      <User className="h-4 w-4" />
                    </span>
                    <div
                      className={cn(
                        'max-w-[80%] whitespace-pre-line break-words rounded-2xl rounded-br-sm bg-primary px-3.5 py-2 text-sm text-primary-foreground',
                        msg.auto && 'opacity-95',
                      )}
                    >
                      {msg.auto && (
                        <p className="mb-1 text-[11px] uppercase tracking-wide text-primary-foreground/80">
                          Enviado automaticamente (estado + recibos)
                        </p>
                      )}
                      {msg.text}
                    </div>
                  </div>
                )
              }
              if (msg.kind === 'motor') {
                return (
                  <div key={msg.id} className="flex items-end gap-2">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-900"
                      aria-hidden="true"
                    >
                      <Bot className="h-4 w-4" />
                    </span>
                    <div className="max-w-[80%] rounded-2xl rounded-bl-sm bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm">
                      <pre className="overflow-x-auto whitespace-pre-wrap break-words font-sans">
                        {msg.text}
                      </pre>
                    </div>
                  </div>
                )
              }
              if (msg.kind === 'receipts') {
                return (
                  <ul key={msg.id} role="list" className="ml-9 max-w-[85%] space-y-1.5">
                    {msg.receipts?.map((receipt) => (
                      <li
                        key={receipt.id}
                        className="rounded-lg border border-slate-200 bg-white p-2.5"
                      >
                        <ReceiptRow receipt={receipt} />
                      </li>
                    ))}
                  </ul>
                )
              }
              return (
                <p
                  key={msg.id}
                  className={cn(
                    'mx-auto max-w-md rounded-full px-3 py-1.5 text-center text-xs',
                    msg.text.startsWith('Loop interrompido')
                      ? 'bg-red-50 text-red-700'
                      : 'bg-slate-100 text-slate-700',
                  )}
                >
                  {msg.text}
                </p>
              )
            })}
          </div>

          {/* Digitação fixa embaixo */}
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label htmlFor="motor-input" className="sr-only">
                Mensagem para o motor
              </Label>
              <textarea
                id="motor-input"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1}
                maxLength={8000}
                disabled={running}
                placeholder={running ? 'O motor está trabalhando…' : 'Digite o objetivo da sessão…'}
                className="max-h-32 min-h-11 w-full resize-y rounded-2xl border border-input bg-background px-3.5 py-2.5 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70"
              />
            </div>
            {running ? (
              <Button
                type="button"
                variant="destructive"
                onClick={handleStop}
                className="min-h-11"
                aria-label="Parar o loop automático"
              >
                <CircleStop className="h-4 w-4 mr-1" aria-hidden="true" />
                Parar
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleSend}
                disabled={!input.trim()}
                className="min-h-11"
              >
                <Send className="h-4 w-4 mr-1" aria-hidden="true" />
                Enviar
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Enter envia · Shift+Enter quebra linha · até {MOTOR_MAX_CYCLES} ciclos automáticos por
            mensagem · remetentes permitidos da Correio valem aqui também
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
