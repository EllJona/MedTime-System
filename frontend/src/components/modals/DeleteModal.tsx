import { AlertTriangle } from 'lucide-react'
import type { Medication } from '../../types'
import { useMedStore } from '../../store/useMedStore'

interface DeleteModalProps {
  open: boolean
  medication: Medication | null
  onClose: () => void
}

export function DeleteModal({ open, medication, onClose }: DeleteModalProps) {
  const deleteMedication = useMedStore((s) => s.deleteMedication)

  if (!open) return null

  async function confirm() {
    if (medication) await deleteMedication(medication)
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden p-6 text-center">
        <div className="w-12 h-12 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertTriangle className="w-6 h-6 text-rose-600" />
        </div>
        <h3 className="text-lg font-bold text-slate-800 mb-2">Excluir Tratamento?</h3>
        <p className="text-sm text-slate-500 mb-6">
          Removerá <strong>{medication?.name}</strong> da agenda. O histórico de doses será mantido no Firestore.
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg flex-1"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void confirm()}
            className="px-4 py-2 text-sm font-medium text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow flex-1"
          >
            Sim, Excluir
          </button>
        </div>
      </div>
    </div>
  )
}
