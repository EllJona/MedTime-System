import type { IoTPayload } from '../types'

interface IoTTerminalProps {
  payload: IoTPayload
}

export function IoTTerminal({ payload }: IoTTerminalProps) {
  return (
    <section className="mt-8 bg-slate-900 rounded-2xl p-4 sm:p-6 text-slate-100 shadow-xl border border-slate-800">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
          <h4 className="text-xs sm:text-sm font-mono font-bold text-slate-200 uppercase tracking-wider">
            IoT Payload Monitor (ESP8266 / Firestore)
          </h4>
        </div>
      </div>
      <pre className="bg-slate-950 p-4 rounded-xl text-xs font-mono text-emerald-400 overflow-x-auto custom-scrollbar border border-slate-800/80 max-h-60">
        {JSON.stringify(payload, null, 2)}
      </pre>
    </section>
  )
}
