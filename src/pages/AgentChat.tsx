import React, { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Send,
  Sparkles,
  Bot,
  User,
  ArrowRight,
  RefreshCw,
  HelpCircle,
  Lightbulb,
  CheckCircle2,
  Sliders,
} from 'lucide-react'
import { useBrain } from '@/context/BrainContext'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'

export default function AgentChat() {
  const {
    chatMessages,
    sendMessageToAgent,
    isAgentThinking,
    settings,
    modules,
    suggestions,
    acceptSuggestion,
  } = useBrain()

  const [inputPrompt, setInputPrompt] = useState('')
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    document.title = 'Chat com o Agente | Agente de Integração Cerebral'
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [chatMessages, isAgentThinking])

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!inputPrompt.trim() || isAgentThinking) return

    const text = inputPrompt
    setInputPrompt('')
    await sendMessageToAgent(text)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (e.nativeEvent.isComposing || e.keyCode === 229) return
      handleSendMessage()
    }
  }

  const quickPrompts = [
    'Quais partes do meu cérebro digital deveriam se conectar?',
    'Sugira funções para delegar de um módulo para outro.',
    'Analise se existe algum módulo isolado ou sobrecarregado.',
    'Como posso integrar a Incubadora Criativa com o restante?',
  ]

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 w-full flex-1 flex flex-col h-[calc(100dvh-4rem)]">
      {/* Header do Chat */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-indigo-600 text-white shadow-sm">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-900">Agente de Integração Cerebral</h1>
              <Badge
                variant="outline"
                className="text-[11px] capitalize border-indigo-200 bg-indigo-50/50 text-indigo-700"
              >
                Estilo: {settings.style === 'direto' ? 'Direto & Prático' : 'Detalhado & Analítico'}
              </Badge>
            </div>
            <p className="text-xs text-slate-500">
              Pergunte sobre conexões cognitivas, fluxos de informação e delegação de funções.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm" className="text-xs">
            <Link to="/configuracoes">
              <Sliders className="h-3.5 w-3.5 mr-1" />
              Mudar Estilo
            </Link>
          </Button>
          <Button
            asChild
            variant="secondary"
            size="sm"
            className="text-xs bg-indigo-50 text-indigo-700"
          >
            <Link to="/sugestoes">
              <Sparkles className="h-3.5 w-3.5 mr-1 text-indigo-600" />
              Ver Fila de Sugestões
            </Link>
          </Button>
        </div>
      </div>

      {/* Área de Mensagens com rolagem suave */}
      <div
        className="flex-1 overflow-y-auto py-6 space-y-4 px-1"
        role="region"
        aria-label="Mensagens da conversa"
      >
        {chatMessages.map((msg) => {
          const isAgent = msg.sender === 'agent'
          // Localizar sugestões geradas nesta mensagem se houver
          const messageSuggestions = msg.suggestionIds
            ? suggestions.filter((s) => msg.suggestionIds?.includes(s.id))
            : []

          return (
            <div
              key={msg.id}
              className={`flex gap-3 max-w-3xl ${isAgent ? 'mr-auto' : 'ml-auto flex-row-reverse'}`}
            >
              {/* Avatar */}
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  isAgent
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-800 text-white shadow-xs'
                }`}
                aria-hidden="true"
              >
                {isAgent ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
              </div>

              {/* Balão da Mensagem */}
              <div
                className={`space-y-3 rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  isAgent
                    ? 'bg-white border border-slate-200/80 text-slate-800 shadow-xs'
                    : 'bg-indigo-600 text-white shadow-xs'
                }`}
              >
                <div className="whitespace-pre-line">{msg.text}</div>

                {/* Bloco de sugestões anexadas à resposta do agente */}
                {isAgent && messageSuggestions.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <p className="text-[11px] font-semibold text-indigo-900 uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="h-3 w-3 text-indigo-600" />
                      Sugestões geradas nesta análise:
                    </p>
                    <div className="space-y-2">
                      {messageSuggestions.map((sug) => {
                        const isAccepted = sug.status === 'aceita'
                        const isRejected = sug.status === 'recusada'

                        return (
                          <div
                            key={sug.id}
                            className="p-2.5 bg-slate-50 border border-slate-200/90 rounded-xl text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900">{sug.title}</span>
                              <Badge
                                variant={sug.type === 'connection' ? 'secondary' : 'default'}
                                className="text-[10px] shrink-0"
                              >
                                {sug.type === 'connection' ? 'Conexão' : 'Delegação'}
                              </Badge>
                            </div>

                            <p className="text-[11px] text-slate-600">{sug.text}</p>

                            <div className="pt-1 flex items-center justify-between">
                              <span className="text-[10px] text-slate-400">
                                Status:{' '}
                                <strong
                                  className={
                                    isAccepted
                                      ? 'text-emerald-600'
                                      : isRejected
                                        ? 'text-red-500'
                                        : 'text-amber-600'
                                  }
                                >
                                  {sug.status}
                                </strong>
                              </span>

                              {sug.status === 'pendente' && (
                                <Button
                                  size="sm"
                                  onClick={() => acceptSuggestion(sug.id)}
                                  className="h-6 text-[11px] px-2.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                                >
                                  Aceitar e Aplicar
                                </Button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div
                  className={`text-[10px] text-right ${
                    isAgent ? 'text-slate-400' : 'text-indigo-200'
                  }`}
                >
                  {new Date(msg.timestamp).toLocaleTimeString('pt-BR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>
            </div>
          )
        })}

        {/* Indicador de pensamento do agente */}
        {isAgentThinking && (
          <div className="flex gap-3 max-w-xl mr-auto">
            <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Bot className="h-4 w-4" />
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 shadow-xs flex items-center gap-2 text-xs text-slate-500">
              <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-600" />
              <span>O Agente está correlacionando seus módulos e analisando a topologia...</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Prompts Rápidos */}
      <div className="pt-2 pb-3 overflow-x-auto flex gap-2 no-scrollbar">
        {quickPrompts.map((qp, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => {
              setInputPrompt(qp)
              textareaRef.current?.focus()
            }}
            className="text-xs bg-slate-100/90 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 border border-slate-200 px-3 py-1.5 rounded-full shrink-0 transition-colors flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Lightbulb className="h-3 w-3 text-amber-500" />
            <span>{qp}</span>
          </button>
        ))}
      </div>

      {/* Barra de entrada de texto */}
      <form onSubmit={handleSendMessage} className="relative pt-1">
        <div className="relative rounded-2xl bg-white border border-slate-300 shadow-sm focus-within:border-indigo-600 focus-within:ring-2 focus-within:ring-indigo-100 transition-all p-2 flex items-end gap-2">
          <Textarea
            ref={textareaRef}
            rows={1}
            value={inputPrompt}
            onChange={(e) => setInputPrompt(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Pergunte ao agente: 'Quais conexões faltam?' ou 'Como delegar funções?'..."
            className="border-0 focus-visible:ring-0 shadow-none resize-none p-1.5 text-sm min-h-[40px] max-h-32 text-slate-800 placeholder:text-slate-400"
          />

          <Button
            type="submit"
            size="sm"
            disabled={!inputPrompt.trim() || isAgentThinking}
            aria-label="Enviar mensagem ao agente"
            className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl h-9 px-3 shrink-0"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </form>
    </div>
  )
}
