import { useCallback, useEffect, useMemo, useState } from 'react'
import { useBrain } from '@/context/BrainContext'
import { CORREIO_ENDPOINT } from '@/services/correioRemoto'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import MailMemoryList from '@/components/correio/MailMemoryList'
import LetterFormatGuide from '@/components/correio/LetterFormatGuide'
import ReceiptRow from '@/components/correio/ReceiptRow'
import { toast } from 'sonner'
import { MailReceipt } from '@/types/brain'

const SYNC_INTERVAL_MS = 10_000

const exemploCurl = `curl -X POST ${CORREIO_ENDPOINT} \\
  -H "Content-Type: application/json" \\
  -d '{"remetente":"ollama","acao":"status_report","parametros":{}}'`

export default function Correio() {
  const { mailMemory, processInbox, syncCorreio } = useBrain()

  const [letterText, setLetterText] = useState('')
  const [receipts, setReceipts] = useState<MailReceipt[]>([])
  const [syncing, setSyncing] = useState(false)
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null)

  const handleSync = useCallback(async () => {
    setSyncing(true)
    try {
      const novos = await syncCorreio()
      if (novos.length > 0) {
        setReceipts((prev) => [...novos, ...prev])
        toast.success(
          novos.length === 1
            ? '1 carta sincronizada do Correio'
            : `${novos.length} cartas sincronizadas do Correio`,
        )
      }
      setLastSyncAt(new Date())
    } catch (err) {
      toast.error('Falha ao sincronizar com o Correio', {
        description: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setSyncing(false)
    }
  }, [syncCorreio])

  // Poll: busca cartas pendentes a cada ~10s (pausa quando a aba está oculta).
  useEffect(() => {
    handleSync()
    const id = setInterval(() => {
      if (!document.hidden) handleSync()
    }, SYNC_INTERVAL_MS)
    return () => clearInterval(id)
  }, [handleSync])

  const handleManual = () => {
    const text = letterText.trim()
    if (!text) {
      toast.error('Cole uma carta ou lote de cartas (uma por linha) antes de processar.')
      return
    }
    const novos = processInbox(text)
    if (novos.length > 0) setReceipts((prev) => [...novos, ...prev])
    setLetterText('')
  }

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label} copiado!`)
    } catch {
      toast.error('Não foi possível copiar automaticamente; selecione e copie manualmente.')
    }
  }

  return (
    <div className="space-y-6" aria-label="Correio do cérebro digital">
      {/* ENDEREÇO DE ENTREGA — destaque no topo */}
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader className="pb-2">
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            Endereço de entrega para a sua IA correio
            <Badge variant="secondary">HTTP</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1">
              <Label htmlFor="endereco-entrega" className="text-xs text-muted-foreground">
                A IA correio entrega as cartas aqui (POST JSON)
              </Label>
              <Input
                id="endereco-entrega"
                readOnly
                value={CORREIO_ENDPOINT}
                onFocus={(e) => e.target.select()}
                className="font-mono text-xs"
              />
            </div>
            <Button onClick={() => handleCopy(CORREIO_ENDPOINT, 'Endereço')} className="sm:mb-0.5">
              Copiar endereço
            </Button>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-muted-foreground">Exemplo para o carteiro (curl):</p>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs leading-relaxed">
              <code>{exemploCurl}</code>
            </pre>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleCopy(exemploCurl, 'Exemplo curl')}
              className="mt-1"
            >
              Copiar exemplo
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* SINCRONIZAÇÃO */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-muted-foreground">
          {syncing
            ? 'Sincronizando…'
            : lastSyncAt
              ? `Última sincronização: ${lastSyncAt.toLocaleTimeString('pt-BR')}`
              : 'Ainda não sincronizou'}
          {' · '}
          <span className="hidden sm:inline">busca automática a cada 10s</span>
        </div>
        <Button onClick={handleSync} disabled={syncing} variant="outline">
          {syncing ? 'Sincronizando…' : 'Sincronizar agora'}
        </Button>
      </div>

      {/* RECIBOS */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Recibos</CardTitle>
        </CardHeader>
        <CardContent>
          {receipts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma carta processada ainda. Cole uma carta abaixo ou aguarde uma entrega via
              endereço acima.
            </p>
          ) : (
            <ul className="space-y-2">
              {receipts.map((receipt) => (
                <ReceiptRow key={receipt.id} receipt={receipt} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* CARTA MANUAL — fluxo antigo intacto */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Colar carta manualmente</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="carta-manual" className="text-xs text-muted-foreground">
              Uma carta JSON por linha, ou um lote
            </Label>
            <textarea
              id="carta-manual"
              value={letterText}
              onChange={(e) => setLetterText(e.target.value)}
              rows={5}
              maxLength={20000}
              placeholder='{"remetente":"ollama","acao":"criar_modulo","parametros":{"nome":"...","funcao":"..."}}'
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-mono shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <Button onClick={handleManual}>Processar caixa</Button>
        </CardContent>
      </Card>

      <LetterFormatGuide />
      <MailMemoryList memory={mailMemory} />

      {/* Respiro visual no fim da página */}
      <div className="h-2" aria-hidden="true" />
    </div>
  )
}
