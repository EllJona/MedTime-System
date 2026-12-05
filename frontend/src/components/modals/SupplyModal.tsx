import { useState } from 'react'
import { Package } from 'lucide-react'
import {
  ackSupplySlot,
  endSupplySession,
  MAX_SLOTS,
  startSupplySession,
  type SupplySessionState,
} from '../../services/supplyService'
import { useMedStore } from '../../store/useMedStore'

interface SupplyModalProps {
  open: boolean
  onClose: () => void
}

export function SupplyModal({ open, onClose }: SupplyModalProps) {
  const user = useMedStore((s) => s.user)
  const refreshData = useMedStore((s) => s.refreshData)
  const [count, setCount] = useState(12)
  const [session, setSession] = useState<SupplySessionState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!open || !user) return null

  const current = session ? session.doses[session.filled] : null
  const done = session != null && session.filled >= session.count

  async function handleStart() {
    setBusy(true)
    setError(null)
    try {
      const s = await startSupplySession(user!.patientId, count)
      setSession(s)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao iniciar abastecimento')
    } finally {
      setBusy(false)
    }
  }

  async function handleAck() {
    if (!session || done) return
    setBusy(true)
    setError(null)
    try {
      const next = await ackSupplySlot(session, session.filled)
      setSession(next)
      if (next.filled >= next.count) {
        await endSupplySession(next, user!.patientId)
        await refreshData()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao confirmar cunha')
    } finally {
      setBusy(false)
    }
  }

  async function handleClose() {
    if (session && !done && user) {
      try {
        await endSupplySession(session, user.patientId)
      } catch {
        /* ignore */
      }
    }
    setSession(null)
    setError(null)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Package className="w-5 h-5 text-teal-700" />
          <h3 className="text-lg font-display font-bold text-slate-800">Abastecer caixa</h3>
        </div>

        {!session ? (
          <>
            <p className="text-sm text-slate-600">
              Informe quantos comprimidos da cartela vai colocar (máx. {MAX_SLOTS}). A tampa abre na
              caixa; a cada cunha, coloque o remédio e confirme no botão físico ou aqui.
            </p>
            <label className="block text-xs font-medium text-slate-600">
              Quantidade
              <input
                type="number"
                min={1}
                max={MAX_SLOTS}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
                className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
              />
            </label>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={handleClose} className="px-3 py-2 text-sm text-slate-600">
                Cancelar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleStart()}
                className="bg-teal-600 hover:bg-teal-700 text-white text-sm px-4 py-2 rounded-lg disabled:opacity-50"
              >
                Iniciar
              </button>
            </div>
          </>
        ) : done ? (
          <>
            <p className="text-sm text-emerald-700 font-medium">
              Abastecimento concluído ({session.count} cunhas).
            </p>
            <button
              type="button"
              onClick={() => void handleClose()}
              className="w-full bg-teal-600 text-white text-sm py-2 rounded-lg"
            >
              Fechar
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-600">
              Cunha <strong>{session.filled + 1}</strong> de <strong>{session.count}</strong>
            </p>
            {session.deviceId ? (
              <p className="text-xs text-teal-800 bg-teal-50 rounded-lg px-3 py-2">
                Comando enviado à caixa. A tampa deve abrir em até ~5 s (Wi‑Fi). Se não abrir, reinicie
                a caixa e clique em Encerrar → Abastecer de novo.
              </p>
            ) : null}
            {current && (
              <div className="bg-slate-50 rounded-xl p-3 text-sm space-y-1">
                <div className="font-medium text-slate-800">{current.medication_name}</div>
                <div className="text-xs text-slate-500">
                  {current.scheduled_at
                    ? new Date(current.scheduled_at).toLocaleString('pt-BR')
                    : 'Horário —'}
                </div>
                <div className="text-xs text-teal-700">Coloque na abertura de cima e confirme.</div>
              </div>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={() => void handleClose()} className="flex-1 px-3 py-2 text-sm border rounded-lg">
                Encerrar
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAck()}
                className="flex-1 bg-teal-600 hover:bg-teal-700 text-white text-sm py-2 rounded-lg disabled:opacity-50"
              >
                Confirmar cunha
              </button>
            </div>
          </>
        )}

        {error && <p className="text-xs text-red-600">{error}</p>}
        {session && !session.deviceId && (
          <p className="text-[11px] text-amber-700">
            Nenhum device registrado — abastecimento só no app (registre a caixa depois para o servo
            abrir a tampa).
          </p>
        )}
      </div>
    </div>
  )
}
