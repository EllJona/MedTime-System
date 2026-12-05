import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Medication, MedicationFormValues } from '../../types'
import { useMedStore } from '../../store/useMedStore'

interface MedicationModalProps {
  open: boolean
  medication?: Medication | null
  onClose: () => void
}

const INTERVALS: Medication['interval'][] = [4, 6, 8, 12, 24]

function nowTime(): string {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function MedicationModal({ open, medication, onClose }: MedicationModalProps) {
  const upsertMedication = useMedStore((s) => s.upsertMedication)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [values, setValues] = useState<MedicationFormValues>({
    name: '',
    dosage: 1,
    interval: 8,
    startTime: nowTime(),
    obs: '',
  })

  useEffect(() => {
    if (!open) return
    if (medication) {
      setValues({
        name: medication.name,
        dosage: medication.dosage,
        interval: medication.interval,
        startTime: medication.startTime,
        obs: medication.obs || '',
      })
    } else {
      setValues({
        name: '',
        dosage: 1,
        interval: 8,
        startTime: nowTime(),
        obs: '',
      })
    }
  }, [open, medication])

  if (!open) return null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await upsertMedication(values, medication || null)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar remédio')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="bg-teal-600 px-5 py-4 flex justify-between items-center">
          <h3 className="text-white font-bold">
            {medication ? 'Editar Medicamento' : 'Adicionar Medicamento'}
          </h3>
          <button type="button" onClick={onClose} className="text-teal-100 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Nome do Remédio *</label>
            <input
              required
              value={values.name}
              onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 outline-none"
              placeholder="Ex: Losartana 50mg"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Qtd (Comprimidos) *</label>
              <input
                type="number"
                min={1}
                max={10}
                required
                value={values.dosage}
                onChange={(e) => setValues((v) => ({ ...v, dosage: Number(e.target.value) }))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Frequência *</label>
              <select
                required
                value={values.interval}
                onChange={(e) =>
                  setValues((v) => ({
                    ...v,
                    interval: Number(e.target.value) as Medication['interval'],
                  }))
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-teal-500 outline-none"
              >
                {INTERVALS.map((h) => (
                  <option key={h} value={h}>
                    De {h} em {h} horas
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Horário da 1ª Dose *
              </label>
              <input
                type="time"
                required
                value={values.startTime}
                onChange={(e) => setValues((v) => ({ ...v, startTime: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Observação (Opcional)
              </label>
              <input
                value={values.obs || ''}
                onChange={(e) => setValues((v) => ({ ...v, obs: e.target.value }))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-teal-500"
                placeholder="Ex: Após o almoço"
              />
            </div>
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow disabled:opacity-50"
            >
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
