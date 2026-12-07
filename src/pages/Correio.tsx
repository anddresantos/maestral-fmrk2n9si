import { ChangeEvent, useEffect, useState } from 'react'
import { Copy, Mail, Trash2, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { useBrain } from '@/context/BrainContext'
import { MailReceipt } from '@/types/brain'
import { EXAMPLE_INBOX, actionLabel, getAllowedSenders } from '@/services/mailCarrier'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import LetterFormatGuide from '@/components/correio/LetterFormatGuide'
import MailMemoryList from '@/components/correio/MailMemoryList'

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

  const copyStatus = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Resumo do cérebro copiado. Cole na conversa com o Ollama.')
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.')
    }
  }

  const executedCount = receipts.filter((r) => r.status === 'executado').length
  const refusedCount = receipts.length - executedCount

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-8">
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
            Cole uma carta, várias cartas em um array JSON ou uma carta por linha. Remetentes
            permitidos: {getAllowedSenders(settings).join(', ')}.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-6 pt-0 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="mail-inbox">Cartas em JSON</Label>
            <Textarea
              id="mail-inbox"
              value={inboxText}
              onChange={(e) => setInboxText(e.target.value)}
              rows={10}
              spellCheck={false}
              placeholder='{ "remetente": "ollama", "acao": "criar_modulo", "parametros": { ... } }'
              className="font-mono text-xs"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="mail-file">Ou carregar de um arquivo .json</Label>
            <Input
              id="mail-file"
              type="file"
              accept=".json,application/json"
              onChange={handleFile}
              className="text-xs"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={handleProcess}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              <Mail className="h-4 w-4 mr-1.5" aria-hidden="true" />
              Processar caixa de entrada
            </Button>
            <Button type="button" variant="outline" onClick={() => setInboxText(EXAMPLE_INBOX)}>
              <Sparkles className="h-4 w-4 mr-1.5" aria-hidden="true" />
              Preencher exemplo
            </Button>
            <Button type="button" variant="outline" onClick={handleClear}>
              <Trash2 className="h-4 w-4 mr-1.5" aria-hidden="true" />
              Limpar
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Recibos */}
      <Card className="border-slate-200 shadow-xs">
        <CardHeader className="p-6 pb-4">
          <CardTitle className="text-base font-bold text-slate-900">Recibos</CardTitle>
          <CardDescription className="text-xs text-slate-500">
            {receipts.length === 0
              ? 'Os recibos de cada carta aparecem aqui após o processamento.'
              : `${executedCount} executada(s) e ${refusedCount} recusada(s) neste processamento.`}
          </CardDescription>
        </CardHeader>
        {receipts.length > 0 && (
          <CardContent className="p-6 pt-0">
            <ol className="space-y-3" aria-label="Recibos do processamento" aria-live="polite">
              {receipts.map((r) => (
                <li key={r.id} className="rounded-xl border border-slate-200 p-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      className={
                        r.status === 'executado'
                          ? 'bg-emerald-600 text-white hover:bg-emerald-600'
                          : 'bg-red-600 text-white hover:bg-red-600'
                      }
                    >
                      {r.status === 'executado' ? 'Executado' : 'Recusado'}
                    </Badge>
                    <span className="text-xs text-slate-500">
                      remetente: {r.remetente} · ação: {actionLabel(r.acao)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-900 whitespace-pre-line">{r.resumo}</p>
                  {r.status === 'executado' && r.acao === 'consultar_estado' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      aria-label="Copiar resumo do cérebro"
                      onClick={() => copyStatus(r.resumo)}
                    >
                      <Copy className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                      Copiar resumo
                    </Button>
                  )}
                  <p className="text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">Aprendizado:</span>{' '}
                    {r.aprendizado}
                  </p>
                </li>
              ))}
            </ol>
          </CardContent>
        )}
      </Card>

      <MailMemoryList memory={mailMemory} />

      <LetterFormatGuide />
    </div>
  )
}
