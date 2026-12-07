import { Copy } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
      <CardHeader className="p-6 pb-4">
        <CardTitle className="text-base font-bold text-slate-900">Formato da carta</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Cada carta é um objeto JSON com três campos. Limite de {MAIL_MAX_CHARS} caracteres por
          carta. Uma carta inválida não executa nada e mostra o motivo no recibo.
        </CardDescription>
      </CardHeader>

      <CardContent className="p-6 pt-0 space-y-6">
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
    </Card>
  )
}
