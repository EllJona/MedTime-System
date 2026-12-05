import { getAuth } from 'firebase/auth'
import {
  collection,
  doc,
  getDocs,
  increment,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { listDevices } from './deviceService'

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

export const MAX_SLOTS = 30

export interface SupplyDoseItem {
  dose_id: string
  slot_index: number
  medication_name: string
  scheduled_at: string | null
}

export interface SupplySessionState {
  sessionId: string
  patientId: string
  deviceId: string
  count: number
  filled: number
  doses: SupplyDoseItem[]
  viaFunctions: boolean
}

async function authHeader(): Promise<HeadersInit> {
  const user = getAuth().currentUser
  if (!user) throw new Error('Faça login')
  const token = await user.getIdToken()
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  }
}

/** Próximas N doses scheduled (ordem cronológica) */
export async function listUpcomingDoses(patientId: string, count: number): Promise<SupplyDoseItem[]> {
  const snap = await getDocs(
    query(collection(db, 'dose_logs'), where('patient_id', '==', patientId), where('status', '==', 'scheduled')),
  )
  const now = Date.now() - 5 * 60 * 1000
  return snap.docs
    .map((d) => {
      const data = d.data()
      const scheduled = data.scheduled_at?.toDate?.() as Date | undefined
      return {
        dose_id: d.id,
        slot_index: -1,
        medication_name: (data.medication_name_snapshot as string) || 'Remédio',
        scheduled_at: scheduled?.toISOString() || null,
        _t: scheduled?.getTime() || 0,
      }
    })
    .filter((d) => d._t >= now)
    .sort((a, b) => a._t - b._t)
    .slice(0, Math.min(MAX_SLOTS, count))
    .map(({ _t, ...rest }, i) => ({ ...rest, slot_index: i }))
}

async function startViaFunctions(
  patientId: string,
  deviceId: string,
  count: number,
): Promise<SupplySessionState | null> {
  try {
    const res = await fetch(`${API_BASE}/api/supplySession`, {
      method: 'POST',
      headers: await authHeader(),
      body: JSON.stringify({ patient_id: patientId, device_id: deviceId, action: 'start', count }),
    })
    if (!res.ok) return null
    const body = (await res.json()) as {
      session_id: string
      count: number
      doses: SupplyDoseItem[]
    }
    return {
      sessionId: body.session_id,
      patientId,
      deviceId,
      count: body.count,
      filled: 0,
      doses: body.doses,
      viaFunctions: true,
    }
  } catch {
    return null
  }
}

/** Inicia abastecimento (Functions se Blaze; senão Firestore direto) */
export async function startSupplySession(
  patientId: string,
  count: number,
  deviceId?: string,
): Promise<SupplySessionState> {
  const n = Math.min(MAX_SLOTS, Math.max(1, count))
  const devices = await listDevices(patientId)
  const device = deviceId
    ? devices.find((d) => d.id === deviceId)
    : devices.find((d) => d.is_active) || devices[0]

  if (device) {
    const viaFn = await startViaFunctions(patientId, device.id, n)
    if (viaFn) return viaFn
  }

  const doses = await listUpcomingDoses(patientId, n)
  if (doses.length === 0) {
    throw new Error('Não há doses futuras para abastecer. Cadastre remédios/horários primeiro.')
  }

  const sessionId = doc(collection(db, 'supply_sessions')).id
  await setDoc(doc(db, 'supply_sessions', sessionId), {
    patient_id: patientId,
    device_id: device?.id || null,
    count: doses.length,
    filled: 0,
    dose_ids: doses.map((d) => d.dose_id),
    status: 'active',
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  })

  if (device) {
    await updateDoc(doc(db, 'devices', device.id), {
      pending_command: { type: 'SUPPLY_START', count: doses.length, session_id: sessionId },
      configuration_version: increment(1),
      updated_at: serverTimestamp(),
    })
  }

  return {
    sessionId,
    patientId,
    deviceId: device?.id || '',
    count: doses.length,
    filled: 0,
    doses,
    viaFunctions: false,
  }
}

/** Confirma uma cunha (botão físico ou clique no app) */
export async function ackSupplySlot(
  session: SupplySessionState,
  slotIndex: number,
): Promise<SupplySessionState> {
  const dose = session.doses[slotIndex]
  if (!dose) throw new Error('Cunha inválida')

  let sentToDevice = false
  if (session.viaFunctions && session.deviceId) {
    try {
      const res = await fetch(`${API_BASE}/api/supplySession`, {
        method: 'POST',
        headers: await authHeader(),
        body: JSON.stringify({
          patient_id: session.patientId,
          device_id: session.deviceId,
          action: 'ack_slot',
          slot_index: slotIndex,
          dose_id: dose.dose_id,
        }),
      })
      sentToDevice = res.ok
    } catch {
      /* fallback abaixo */
    }
  }

  await updateDoc(doc(db, 'dose_logs', dose.dose_id), {
    slot_index: slotIndex,
    loaded_at: serverTimestamp(),
  })

  // Confirmar no app também manda a caixa avançar a cunha
  if (session.deviceId && !sentToDevice) {
    await updateDoc(doc(db, 'devices', session.deviceId), {
      pending_command: { type: 'SUPPLY_ACK', slot_index: slotIndex },
      configuration_version: increment(1),
      updated_at: serverTimestamp(),
    }).catch(() => undefined)
  }

  const filled = slotIndex + 1
  await updateDoc(doc(db, 'supply_sessions', session.sessionId), {
    filled,
    updated_at: serverTimestamp(),
    ...(filled >= session.count ? { status: 'done' } : {}),
  })

  return { ...session, filled }
}

export async function endSupplySession(session: SupplySessionState, patientId: string): Promise<void> {
  if (session.deviceId) {
    if (session.viaFunctions) {
      try {
        await fetch(`${API_BASE}/api/supplySession`, {
          method: 'POST',
          headers: await authHeader(),
          body: JSON.stringify({
            patient_id: patientId,
            device_id: session.deviceId,
            action: 'end',
          }),
        })
      } catch {
        /* ignore */
      }
    }
    await updateDoc(doc(db, 'devices', session.deviceId), {
      pending_command: { type: 'SUPPLY_END' },
      configuration_version: increment(1),
      updated_at: serverTimestamp(),
    }).catch(() => undefined)
  }
  await updateDoc(doc(db, 'supply_sessions', session.sessionId), {
    status: 'done',
    updated_at: serverTimestamp(),
  })
}
