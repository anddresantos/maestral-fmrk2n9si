import { AgentSettings, MailReceipt } from '@/types/brain'
import pb from '@/lib/pocketbase/client'
import { executeMailbox, MailboxState } from '@/services/mailExecutor'
import { getAllowedSenders } from '@/services/mailCarrier'

/**
 * Sincronização com o backend: cartas entregues por HTTP em
 * POST {VITE_POCKETBASE_URL}/backend/v1/correio ficam pendentes na collection
 * cerebro_cartas; o app busca, executa contra o cérebro (executeMailbox — a
 * MESMA lógica do fluxo manual) e grava o recibo de volta em
 * POST /backend/v1/correio/recibos para a IA correio ler.
 */

export const CORREIO_ENDPOINT = `${import.meta.env.VITE_POCKETBASE_URL}/backend/v1/correio`

interface CartaRemota {
  id: string
  remetente: string
  acao: string
  parametros?: unknown
}

export interface SyncResult {
  receipts: MailReceipt[]
  /** Ids das cartas que foram executadas/recusadas com sucesso. */
  processedIds: string[]
  error?: string
}

const toReceipt = (
  carta: CartaRemota,
  receipt: Omit<MailReceipt, 'id' | 'createdAt'>,
): MailReceipt => ({
  ...receipt,
  id: `mail-${carta.id}`,
  createdAt: new Date().toISOString(),
})

/** Grava o recibo de uma carta processada de volta no backend. */
async function postReceipt(cartaId: string, receipt: MailReceipt): Promise<void> {
  const response = await fetch(`${CORREIO_ENDPOINT}/recibos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      carta: cartaId,
      status: receipt.status,
      resumo: receipt.resumo,
      aprendizado: receipt.aprendizado,
      processada_em: receipt.createdAt,
    }),
  })
  if (!response.ok) {
    throw new Error(`recibo de ${cartaId}: HTTP ${response.status}`)
  }
}

/**
 * Busca cartas pendentes, executa cada uma contra o cérebro e devolve os
 * recibos (mesmos do fluxo manual) + ids processados.
 */
export async function syncRemoteMailbox(
  state: MailboxState,
  settings: AgentSettings,
  applyState: (next: MailboxState) => void,
  pushMemory: (executed: MailReceipt[]) => void,
): Promise<SyncResult> {
  const pendentes = (await pb
    .collection('cerebro_cartas')
    .getFullList<CartaRemota>({ filter: "status = 'pendente'", sort: '-created' })) as CartaRemota[]

  if (pendentes.length === 0) return { receipts: [], processedIds: [] }

  // Uma carta por linha no mesmo formato do fluxo manual — o executor existente
  // valida (remetente, ação, campos) e devolve recibo "recusado" se inválida.
  const text = pendentes
    .map((c) =>
      JSON.stringify({ remetente: c.remetente, acao: c.acao, parametros: c.parametros ?? {} }),
    )
    .join('\n')

  const result = executeMailbox(text, getAllowedSenders(settings), state, settings)

  applyState(result.state)
  const executed = result.receipts.filter((r) => r.status === 'executado')
  if (executed.length > 0) pushMemory(executed)

  // Marca cada carta como processada no backend, na ordem dos recibos.
  const processedIds: string[] = []
  for (let i = 0; i < pendentes.length && i < result.receipts.length; i++) {
    const receipt = result.receipts[i]
    const carta = pendentes[i]
    try {
      await postReceipt(carta.id, receipt)
      processedIds.push(carta.id)
    } catch {
      // Sem recibo gravado a carta continua pendente: será reprocessada na
      // próxima sincronização.
    }
  }

  return { receipts: result.receipts, processedIds, error: undefined }
}
