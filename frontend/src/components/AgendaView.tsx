import { AlertTriangle, ShieldCheck, Sun } from 'lucide-react'
import { useMemo } from 'react'
import { useMedStore } from '../store/useMedStore'
import { buildTimelineGroups } from '../utils/schedule'
import { TimelineItem } from './TimelineItem'

export function AgendaView() {
  const user = useMedStore((s) => s.user)
  const medications = useMedStore((s) => s.medications)

  const { groups, hasOverload, hourLoads } = useMemo(
    () => buildTimelineGroups(medications, user?.maxPills ?? 5),
    [medications, user?.maxPills],
  )

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 shadow-sm">
        <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
            <Sun className="w-5 h-5 text-amber-500" /> Programação para Hoje
          </h3>
          <div
            className={`text-xs px-3 py-2 rounded-lg border flex items-center gap-1.5 font-medium ${
              hasOverload
                ? 'bg-amber-50 border-amber-200 text-amber-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
            }`}
          >
            {hasOverload ? (
              <>
                <AlertTriangle className="w-4 h-4" /> Risco de Sobrecarga Hoje
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4" /> Segurança OK
              </>
            )}
          </div>
        </div>

        <div className="space-y-0 relative">
          {groups.length === 0 ? (
            <p className="text-sm text-slate-500 italic p-4 text-center">
              Nenhum medicamento agendado para hoje.
            </p>
          ) : (
            groups.map((group) => (
              <TimelineItem
                key={group.time}
                group={group}
                hourLoad={hourLoads[group.hourGroup] || 0}
              />
            ))
          )}
        </div>
      </div>
    </section>
  )
}
