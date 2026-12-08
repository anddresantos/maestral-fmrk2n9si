import { useState } from 'react'
import { ChevronDown, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import {
  MAIL_ACTIONS,
  MAIL_ACTION_LABELS,
  MAIL_EXAMPLES,
  MAIL_FIELDS,
  MAIL_MAX_CHARS,
  MailAction,
} from '@/services/mailCarrier'

const FORMAT_SKELETON = `{
  "remetente": "ollama",
  "acao": "nome_da_acao",
  "parametros": { ... }
}`

export default function LetterFormatGuide() {
  const [open, setOpen] = useState(false)

  const copyExample = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`Exemplo "${label}" copiado.`)
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.')
    }
  }

  return (
    <Card className="border-slate-200 shadow-xs">
      <CardHeader className="p-6">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="letter-format-body"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="block">
            <span className="block text-base font-bold text-slate-900">Formato da carta</span>
            <span className="block text-xs text-slate-500 mt-1">
              Campos, ações e exemplos prontos para copiar.
            </span>
          </span>
          <ChevronDown
            className={cn(
              'h-5 w-5 shrink-0 text-slate-500 transition-transform motion-reduce:transition-none',
              open && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </button>
      </CardHeader>

      {open && (
        <CardContent id="letter-format-body" className="p-6 pt-0 space-y-6">
          <p className="text-xs text-slate-500">
            Cada carta é um objeto JSON com três campos. Limite de {MAIL_MAX_CHARS} caracteres por
            carta. Uma carta inválida não executa nada e mostra o motivo no recibo.
          </p>
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
            <p className="font-semibold">Entrega por HTTP (IA correio)</p>
            <p className="mt-1 leading-relaxed">
              Além de colar aqui, a sua IA correio pode entregar cada carta com{' '}
              <code className="rounded bg-white px-1 py-0.5">POST</code> JSON para o endereço
              destacado no topo desta página (<code>POST /backend/v1/correio</code>). O remetente
              continua precisando estar na lista de remetentes permitidos (padrão:{' '}
              <code>ollama</code>, configurável em Configurações). Para ler a resposta, consulte{' '}
              <code>GET /backend/v1/correio/recibos</code> — sempre as mais recentes primeiro.
            </p>
          </div>
          <pre
            aria-label="Estrutura da carta"
            className="overflow-x-auto rounded-xl bg-slate-100 p-4 text-xs text-slate-800"
          >
            <code>{FORMAT_SKELETON}</code>
          </pre>

          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Ações e campos</h3>
            <ul className="space-y-1.5 text-xs text-slate-600">
              {MAIL_ACTIONS.map((acao) => {
                const fields = MAIL_FIELDS[acao]
                return (
                  <li key={acao}>
                    <strong className="text-slate-800">{MAIL_ACTION_LABELS[acao]}</strong> (
                    <code>{acao}</code>): obrigatórios{' '}
                    {fields.required.map((f) => (
                      <code key={f} className="mr-1">
                        {f}
                      </code>
                    ))}
                    {fields.optional.length > 0 && (
                      <>
                        , opcionais{' '}
                        {fields.optional.map((f) => (
                          <code key={f} className="mr-1">
                            {f}
                          </code>
                        ))}
                      </>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Exemplos prontos para copiar</h3>
            {MAIL_ACTIONS.map((acao: MailAction) => {
              const text = JSON.stringify(MAIL_EXAMPLES[acao], null, 2)
              const label = MAIL_ACTION_LABELS[acao]
              return (
                <div key={acao} className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">{label}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      aria-label={`Copiar exemplo: ${label}`}
                      onClick={() => copyExample(text, label)}
                    >
                      <Copy className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                      Copiar
                    </Button>
                  </div>
                  <pre
                    aria-label={`Exemplo: ${label}`}
                    className="overflow-x-auto rounded-xl bg-slate-100 p-4 text-xs text-slate-800"
                  >
                    <code>{text}</code>
                  </pre>
                </div>
              )
            })}
          </div>
        </CardContent>
      )}
    </Card>
  )
}
