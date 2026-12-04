import { Cpu, Package, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Medication } from '../types'
import { useMedStore } from '../store/useMedStore'
import { buildIoTPayload, buildTimelineGroups } from '../utils/schedule'
import { AgendaView } from './AgendaView'
import { DoseAlertBanner } from './DoseAlertBanner'
import { HistoryView } from './HistoryView'
import { IoTTerminal } from './IoTTerminal'
import { Tabs } from './Tabs'
import { TreatmentsView } from './TreatmentsView'
import { DeleteModal } from './modals/DeleteModal'
import { MedicationModal } from './modals/MedicationModal'
import { RegisterDeviceModal } from './modals/RegisterDeviceModal'
import { SupplyModal } from './modals/SupplyModal'

interface DashboardProps {
  onOpenProfile: () => void
}

export function Dashboard({ onOpenProfile }: DashboardProps) {
  const user = useMedStore((s) => s.user)!
  const medications = useMedStore((s) => s.medications)
  const historyLog = useMedStore((s) => s.historyLog)
  const activeTab = useMedStore((s) => s.activeTab)

  const [medModalOpen, setMedModalOpen] = useState(false)
  const [supplyOpen, setSupplyOpen] = useState(false)
  const [registerOpen, setRegisterOpen] = useState(false)
  const [editingMed, setEditingMed] = useState<Medication | null>(null)
  const [deleteMed, setDeleteMed] = useState<Medication | null>(null)

  const { hasOverload } = useMemo(
    () => buildTimelineGroups(medications, user.maxPills),
    [medications, user.maxPills],
  )

  const iotPayload = useMemo(
    () => buildIoTPayload(user, medications, historyLog, hasOverload),
    [user, medications, historyLog, hasOverload],
  )

  return (
    <div className="space-y-6">
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-xl font-display font-bold text-slate-800">Visão Geral</h2>
          <p className="text-xs text-slate-500 mt-1">
            Limite Máximo: {user.maxPills} comp/60min.
            {user.reason ? ` Motivo: ${user.reason}` : ''}
            <button type="button" onClick={onOpenProfile} className="ml-2 text-teal-700 hover:underline font-medium">
              Editar perfil
            </button>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setRegisterOpen(true)}
            className="bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium text-xs sm:text-sm px-4 py-2 rounded-lg flex items-center gap-2"
          >
            <Cpu className="w-4 h-4" />
            <span>Registrar caixa</span>
          </button>
          <button
            type="button"
            onClick={() => setSupplyOpen(true)}
            className="bg-white border border-teal-600 text-teal-800 hover:bg-teal-50 font-medium text-xs sm:text-sm px-4 py-2 rounded-lg flex items-center gap-2"
          >
            <Package className="w-4 h-4" />
            <span>Abastecer caixa</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingMed(null)
              setMedModalOpen(true)
            }}
            className="bg-teal-600 hover:bg-teal-700 text-white font-medium text-xs sm:text-sm px-4 py-2 rounded-lg shadow flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Remédio</span>
          </button>
        </div>
      </div>

      <DoseAlertBanner />

      <Tabs />

      {activeTab === 'agenda' && <AgendaView />}
      {activeTab === 'grid' && (
        <TreatmentsView
          onEdit={(med) => {
            setEditingMed(med)
            setMedModalOpen(true)
          }}
          onAskDelete={(med) => setDeleteMed(med)}
        />
      )}
      {activeTab === 'historico' && <HistoryView />}

      <IoTTerminal payload={iotPayload} />

      <MedicationModal
        open={medModalOpen}
        medication={editingMed}
        onClose={() => {
          setMedModalOpen(false)
          setEditingMed(null)
        }}
      />
      <DeleteModal open={deleteMed != null} medication={deleteMed} onClose={() => setDeleteMed(null)} />
      <SupplyModal open={supplyOpen} onClose={() => setSupplyOpen(false)} />
      <RegisterDeviceModal open={registerOpen} onClose={() => setRegisterOpen(false)} />
    </div>
  )
}
