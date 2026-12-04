import { Bell } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useMedStore } from '../store/useMedStore'
import { listDoseLogs } from '../services/doseService'

/** Banner + Notification API quando há dose na janela do horário */
export function DoseAlertBanner() {
  const user = useMedStore((s) => s.user)
  const medications = useMedStore((s) => s.medications)
  const [dueLabel, setDueLabel] = useState<string | null>(null)

  const medNames = useMemo(() => new Map(medications.map((m) => [m.id, m.name])), [medications])

  useEffect(() => {
    if (!user) return
    let cancelled = false

    async function tick() {
      try {
        const doses = await listDoseLogs(user!.patientId)
        const now = new Date()
        const minutes = now.getHours() * 60 + now.getMinutes()
        const due = doses.find((d) => {
          if (d.status !== 'scheduled') return false
          const s = d.scheduled_at
          const sameDay =
            s.getFullYear() === now.getFullYear() &&
            s.getMonth() === now.getMonth() &&
            s.getDate() === now.getDate()
          if (!sameDay) return false
          const m = s.getHours() * 60 + s.getMinutes()
          return minutes >= m && minutes <= m + 30
        })
        if (cancelled) return
        if (due) {
          const name = due.medication_name_snapshot || medNames.get(due.medication_id || '') || 'Remédio'
          const label = `${name} — segure o botão da caixa por 3 segundos`
          setDueLabel(label)
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification('MedTime — hora do remédio', { body: label })
          } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
            void Notification.requestPermission()
          }
        } else {
          setDueLabel(null)
        }
      } catch {
        /* ignore */
      }
    }

    void tick()
    const id = window.setInterval(() => void tick(), 30000)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [user, medNames])

  if (!dueLabel) return null

  return (
    <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 flex items-start gap-3 shadow-sm">
      <Bell className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 animate-pulse" />
      <div>
        <div className="text-sm font-semibold">Hora de tomar o remédio</div>
        <div className="text-xs mt-0.5">{dueLabel}</div>
      </div>
    </div>
  )
}
