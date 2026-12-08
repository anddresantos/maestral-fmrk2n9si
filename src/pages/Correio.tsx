import { ChangeEvent, useEffect, useState } from 'react'
import { Mail, Trash2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { useBrain } from '@/context/BrainContext'
import { MailReceipt } from '@/types/brain'
import { EXAMPLE_INBOX, getAllowedSenders } from '@/services/mailCarrier'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import LetterFormatGuide from '@/components/correio/LetterFormatGuide'
import MailMemoryList from '@/components/correio/MailMemoryList'
import ReceiptRow from '@/components/correio/ReceiptRow'

export default function Correio() {
  const { processInbox, mailMemory, settings } = useBrain()
  const [inboxText, setInboxText] = useState('')
  const [receipts, setReceipts] = useState<MailReceipt[]>([])

  useEffect(() => {
    document.title = 'Correio | Agente de Integração Cerebral'
  }, [])

  const handleProcess = () => {
    if (!inboxText.trim()) {
      toast.error('Cole o conteúdo de uma carta antes de processar.')
      return
    }
    setReceipts(processInbox(inboxText))
  }

  const handleClear = () => {
    setInboxText('')
    setReceipts([])
  }

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      setInboxText(await file.text())
      toast.success(`Arquivo "${file.name}" carregado na caixa de entrada.`)
    } catch {
      toast.error('Não foi possível ler o arquivo.')
    }
  }

  const executedCount = receipts.filter((r) => r.status === 'executado').length
  const refusedCount = receipts.length - executedCount

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
      <div className="flex items-center gap-2">
        <div className="p-2 rounded-xl bg-indigo-50 text-indigo-600">
          <Mail className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Correio</h1>
          <p className="text-xs text-slate-500">
            A IA carteiro (Ollama, neste computador) escreve cartas em JSON. Aqui elas são lidas,
            validadas e executadas no seu cérebro.
          </p>
        </div>
      </div>

      {/* Caixa de entrada */}
      <Card className="border-slate-200 shadow-xs">
        <CardHeader className="p-6 pb-4">
          <CardTitle className="text-base font-bold text-slate-900">Caixa de entrada</CardTitle>
          <CardDescription className="text-xs text-slate-500">
            Cole uma carta, um array JSON ou uma carta por linha. Remetentes permitidos:{' '}
            {getAllowedSenders(settings).join(', ')}.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 pt-0 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mail-inbox">Cartas em JSON</Label>
            <Textarea
              id="mail-inbox"
              value={inboxText}
              onChange={(e) => setInboxText(e.target.value)}
              rows={6}
              spellCheck={false}
              placeholder='{ "remetente": "ollama", "acao": "criar_modulo", "parametros": { ... } }'
              className="font-mono text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={handleProcess}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Mail className="h-4 w-4 mr-1.5" aria-hidden="true" />
              Processar
            </Button>
            <Button type="button" variant="outline" onClick={handleClear}>
              <Trash2 className="h-4 w-4 mr-1.5" aria-hidden="true" />
              Limpar
            </Button>
          </div>

          <details className="group rounded-lg border border-slate-200 px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium text-slate-700 select-none rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              Mais opções: arquivo .json e exemplo
            </summary>
            <div className="mt-3 space-y-3">
              <div className="space-y-2">
                <Label htmlFor="mail-file">Carregar de um arquivo .json</Label>
                <Input
                  id="mail-file"
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFile}
                  className="text-xs"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setInboxText(EXAMPLE_INBOX)}
              >
                <Sparkles className="h-4 w-4 mr-1.5" aria-hidden="true" />
                Preencher exemplo
              </Button>
            </div>
          </details>
        </CardContent>
      </Card>

      {/* Recibos */}
      {receipts.length > 0 && (
        <Card className="border-slate-200 shadow-xs">
          <CardHeader className="p-6 pb-4">
            <CardTitle className="text-base font-bold text-slate-900">Recibos</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              {`${executedCount} executada(s) e ${refusedCount} recusada(s). Use Detalhes para ver a carta completa.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 pt-0">
            <ol className="space-y-2" aria-label="Recibos do processamento" aria-live="polite">
              {receipts.map((r) => (
                <ReceiptRow key={r.id} receipt={r} />
              ))}
            </ol>
          </CardContent>
        </Card>
      )}

      <MailMemoryList memory={mailMemory} />

      <LetterFormatGuide />
    </div>
  )
}
