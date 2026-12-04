import { useMedStore } from '../store/useMedStore'

export function HistoryView() {
  const historyLog = useMedStore((s) => s.historyLog)

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            <th className="px-4 py-3 font-semibold">Horário</th>
            <th className="px-4 py-3 font-semibold">Medicamento</th>
            <th className="px-4 py-3 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 bg-white">
          {historyLog.map((log) => (
            <tr key={log.id} className="hover:bg-slate-50">
              <td className="px-4 py-3 text-slate-700 font-medium">{log.time}</td>
              <td className="px-4 py-3 text-slate-600">{log.medName}</td>
              <td className="px-4 py-3">
                <span
                  className={`px-2 py-1 rounded text-xs font-semibold ${
                    log.status === 'taken'
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {log.status === 'taken' ? 'Tomado' : 'Pulado'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {historyLog.length === 0 && (
        <div className="text-center py-8 text-slate-500 text-sm">
          Nenhum registro no histórico de hoje.
        </div>
      )}
    </div>
  )
}
