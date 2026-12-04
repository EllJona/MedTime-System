import { Pill } from 'lucide-react'
import type { Medication } from '../types'
import { useMedStore } from '../store/useMedStore'
import { MedicationCard } from './MedicationCard'

interface TreatmentsViewProps {
  onEdit: (med: Medication) => void
  onAskDelete: (med: Medication) => void
}

export function TreatmentsView({ onEdit, onAskDelete }: TreatmentsViewProps) {
  const medications = useMedStore((s) => s.medications)

  if (medications.length === 0) {
    return (
      <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-200">
        <Pill className="w-12 h-12 text-slate-300 mx-auto mb-3" />
        <p className="text-slate-600 font-medium text-sm">Nenhum tratamento ativo.</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {medications.map((med) => (
        <MedicationCard
          key={med.id}
          medication={med}
          onEdit={onEdit}
          onDelete={() => onAskDelete(med)}
        />
      ))}
    </div>
  )
}
