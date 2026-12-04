import { CalendarClock, History, LayoutGrid } from 'lucide-react'
import type { AppTab } from '../types'
import { useMedStore } from '../store/useMedStore'

const TABS: Array<{ id: AppTab; label: string; icon: typeof CalendarClock }> = [
  { id: 'agenda', label: 'Agenda do Dia', icon: CalendarClock },
  { id: 'grid', label: 'Meus Tratamentos', icon: LayoutGrid },
  { id: 'historico', label: 'Histórico', icon: History },
]

export function Tabs() {
  const activeTab = useMedStore((s) => s.activeTab)
  const setActiveTab = useMedStore((s) => s.setActiveTab)

  return (
    <div className="flex border-b border-slate-200 overflow-x-auto">
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = activeTab === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`flex-shrink-0 px-4 py-3 text-sm border-b-2 flex items-center gap-2 transition-colors ${
              active
                ? 'font-semibold text-teal-600 border-teal-600'
                : 'font-medium text-slate-500 border-transparent hover:text-slate-700'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        )
      })}
    </div>
  )
}
