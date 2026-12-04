import { Clock, Edit2, Info, Pill, Trash2 } from 'lucide-react'
import type { Medication } from '../types'

interface MedicationCardProps {
  medication: Medication
  onEdit: (med: Medication) => void
  onDelete: () => void
}

export function MedicationCard({ medication, onEdit, onDelete }: MedicationCardProps) {
  return (
    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm relative overflow-hidden flex flex-col">
      <div className="absolute top-0 left-0 w-1 h-full bg-teal-500" />
      <div className="flex justify-between items-start mb-2 pl-2">
        <h4 className="font-bold text-slate-800">{medication.name}</h4>
        <div className="flex gap-1">
          <button type="button" onClick={() => onEdit(medication)} className="text-slate-300 hover:text-teal-600 p-1">
            <Edit2 className="w-4 h-4" />
          </button>
          <button type="button" onClick={onDelete} className="text-slate-300 hover:text-rose-500 p-1">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="pl-2 space-y-1 mb-2 flex-grow">
        <p className="text-xs text-slate-500 flex items-center gap-1">
          <Pill className="w-3.5 h-3.5" /> {medication.dosage} {medication.unit === 'capsule' ? 'cáps.' : 'comp.'} / dose
        </p>
        <p className="text-xs text-slate-500 flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" /> De {medication.interval} em {medication.interval}h (Início: {medication.startTime})
        </p>
        {medication.obs && (
          <div className="mt-2 bg-slate-50 p-2 rounded border border-slate-100 text-[11px] text-slate-500 italic flex gap-1 items-start">
            <Info className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
            {medication.obs}
          </div>
        )}
      </div>
    </div>
  )
}
