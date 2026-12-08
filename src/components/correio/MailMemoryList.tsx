import { useState } from 'react'
import { BrainCircuit } from 'lucide-react'
import { MailReceipt } from '@/types/brain'
import { actionLabel, describeMailHabits } from '@/services/mailCarrier'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const PREVIEW_COUNT = 3

interface MailMemoryListProps {
  memory: MailReceipt[]
}

export default function MailMemoryList({ memory }: MailMemoryListProps) {
  const [showAll, setShowAll] = useState(false)
  const habit = describeMailHabits(memory)
  const visible = showAll ? memory : memory.slice(0, PREVIEW_COUNT)

  return (
    <Card className="border-slate-200 shadow-xs">
      <CardHeader className="p-6 pb-4">
        <div className="flex items-center gap-2">
          <BrainCircuit className="h-5 w-5 text-indigo-600" aria-hidden="true" />
          <CardTitle className="text-base font-bold text-slate-900">
            Memória do agente pelo Correio
          </CardTitle>
        </div>
        <CardDescription className="text-xs text-slate-500">
          Cada carta executada vira uma lembrança do agente. Total: {memory.length} carta(s)
          executada(s).
        </CardDescription>
      </CardHeader>

      <CardContent className="p-6 pt-0 space-y-4">
        {habit && (
          <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-700">{habit}</p>
        )}

        {memory.length === 0 ? (
          <p className="text-xs text-slate-500">Nenhuma carta executada ainda.</p>
        ) : (
          <>
            <ul
              id="mail-memory-list"
              className="space-y-2"
              aria-label="Cartas executadas na memória"
            >
              {visible.map((r) => (
                <li key={r.id} className="rounded-xl border border-slate-200 p-3 space-y-1">
                  <p className="text-xs text-slate-500">
                    <time dateTime={r.createdAt}>
                      {new Date(r.createdAt).toLocaleString('pt-BR')}
                    </time>{' '}
                    · {actionLabel(r.acao)} · de {r.remetente}
                  </p>
                  <p className="text-sm text-slate-900 truncate">{r.resumo.split('\n')[0]}</p>
                  {showAll && (
                    <>
                      <p className="text-sm text-slate-900 whitespace-pre-line break-words">
                        {r.resumo}
                      </p>
                      <p className="text-xs text-slate-500">{r.aprendizado}</p>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {memory.length > PREVIEW_COUNT && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                aria-expanded={showAll}
                aria-controls="mail-memory-list"
                onClick={() => setShowAll((v) => !v)}
              >
                {showAll ? 'Mostrar menos' : `Ver todas (${memory.length})`}
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
