import { AlertTriangle, CheckCircle2, Circle, Lightbulb, XCircle } from 'lucide-react'
import type { HistoryLog, TimeGroup } from '../types'
import { useMedStore } from '../store/useMedStore'

interface TimelineItemProps {
  group: TimeGroup
  hourLoad: number
}

export function TimelineItem({ group, hourLoad }: TimelineItemProps) {
  const historyLog = useMedStore((s) => s.historyLog)
  const logDose = useMedStore((s) => s.logDose)

  const statuses = group.items.map((dose) =>
    historyLog.find((h) => h.medId === dose.med.id && h.time === dose.time),
  )
  const allTaken = statuses.length > 0 && statuses.every((s) => s?.status === 'taken')
  const anyMissed = statuses.some((s) => s?.status === 'missed')

  let Icon = Circle
  let iconColor = 'text-slate-300'
  if (allTaken) {
    Icon = CheckCircle2
    iconColor = 'text-emerald-500'
  } else if (anyMissed) {
    Icon = XCircle
    iconColor = 'text-rose-500'
  }

  return (
    <div className="timeline-item relative flex gap-4 pb-6">
      <div className="timeline-line relative flex flex-col items-center z-10">
        <div className="w-10 h-10 rounded-full bg-white border-2 border-slate-100 flex items-center justify-center shadow-sm">
          <Icon className={`w-5 h-5 ${iconColor}`} />
        </div>
      </div>

      <div className="flex-grow pt-1 space-y-2">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="font-bold text-lg text-slate-800">{group.time}</span>
          {group.isOverloaded && (
            <span className="text-[10px] bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full flex items-center gap-1 font-semibold">
              <AlertTriangle className="w-3 h-3" /> Risco ({hourLoad} comp/h)
            </span>
          )}
        </div>

        {group.isOverloaded && group.suggestion && (
          <div className="mt-2 mb-2 bg-teal-50 border border-teal-100 rounded-lg p-2.5 flex items-start gap-2 shadow-sm">
            <Lightbulb className="w-4 h-4 text-teal-600 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-teal-800">Sugestão Inteligente</p>
              <p className="text-[11px] text-teal-700 leading-tight mt-0.5">
                Para evitar sobrecarga, considere reagendar um destes remédios para as{' '}
                <b>{group.suggestion}</b>.
              </p>
            </div>
          </div>
        )}

        {group.items.map((dose) => {
          const actionTaken: HistoryLog | undefined = historyLog.find(
            (h) => h.medId === dose.med.id && h.time === dose.time,
          )

          return (
            <div
              key={`${dose.med.id}-${dose.time}`}
              className={`bg-slate-50 border border-slate-100 p-3 rounded-xl flex justify-between items-center gap-2 ${
                group.isOverloaded ? 'border-amber-200 bg-amber-50/50' : ''
              }`}
            >
              <div>
                <p className="font-semibold text-sm text-slate-700">{dose.med.name}</p>
                <div className="flex items-center gap-2 mt-0.5">
                  <p className="text-xs text-slate-500">{dose.med.dosage} Comprimido(s)</p>
                  {dose.med.obs && (
                    <span className="text-[10px] bg-slate-200 text-slate-600 px-1.5 rounded">
                      {dose.med.obs}
                    </span>
                  )}
                </div>
              </div>

              {actionTaken ? (
                <span
                  className={`text-xs font-semibold ${
                    actionTaken.status === 'taken' ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {actionTaken.status === 'taken' ? '✔ Tomado' : '✖ Pulado'}
                </span>
              ) : (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => logDose(dose.med.id, dose.time, 'taken')}
                    className="text-[10px] bg-emerald-100 hover:bg-emerald-200 text-emerald-700 px-2 py-1 rounded font-medium transition-colors"
                  >
                    Tomar
                  </button>
                  <button
                    type="button"
                    onClick={() => logDose(dose.med.id, dose.time, 'missed')}
                    className="text-[10px] bg-rose-100 hover:bg-rose-200 text-rose-700 px-2 py-1 rounded font-medium transition-colors"
                  >
                    Pular
                  </button>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
