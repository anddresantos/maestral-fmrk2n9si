import { useState } from 'react'
import { ChevronDown, Copy } from 'lucide-react'
import { toast } from 'sonner'
import { MailReceipt } from '@/types/brain'
import { actionLabel } from '@/services/mailCarrier'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

interface ReceiptRowProps {
  receipt: MailReceipt
}

export default function ReceiptRow({ receipt: r }: ReceiptRowProps) {
  const [open, setOpen] = useState(false)
  const panelId = `receipt-detail-${r.id}`
  const label = actionLabel(r.acao)
  const firstLine = r.resumo.split('\n')[0]

  const copyStatus = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Resumo do cérebro copiado. Cole na conversa com o Ollama.')
    } catch {
      toast.error('Não foi possível copiar. Selecione o texto e copie manualmente.')
    }
  }

  return (
    <li className="rounded-xl border border-slate-200">
      <div className="flex items-center gap-3 p-3">
        <Badge
          className={cn(
            'shrink-0',
            r.status === 'executado'
              ? 'bg-emerald-600 text-white hover:bg-emerald-600'
              : 'bg-red-600 text-white hover:bg-red-600',
          )}
        >
          {r.status === 'executado' ? 'Executado' : 'Recusado'}
        </Badge>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-slate-900">{firstLine}</p>
          <p className="truncate text-xs text-slate-500">
            {label} · de {r.remetente}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 text-xs"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`${open ? 'Ocultar' : 'Ver'} detalhes de ${label}`}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Ocultar' : 'Detalhes'}
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 ml-1 transition-transform motion-reduce:transition-none',
              open && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </Button>
      </div>

      {open && (
        <div id={panelId} className="border-t border-slate-200 p-3 space-y-2">
          <p className="text-xs text-slate-500">
            {r.status === 'executado' ? 'Resultado' : 'Motivo da recusa e detalhes'}
          </p>
          <p className="text-sm text-slate-900 whitespace-pre-line break-words">{r.resumo}</p>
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
            <span className="font-semibold text-slate-700">Aprendizado:</span> {r.aprendizado}
          </p>
        </div>
      )}
    </li>
  )
}
