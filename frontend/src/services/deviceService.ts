import { getAuth } from 'firebase/auth'
import {
  collection,
  getDocs,
  query,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'

/** Mesmo domínio na Vercel (`/api/...`). Override: VITE_API_BASE */
const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

export interface DeviceInfo {
  id: string
  patient_id: string
  configuration_version: number
  is_active: boolean
  last_seen_at?: Date | null
}

export async function listDevices(patientId: string): Promise<DeviceInfo[]> {
  const snap = await getDocs(
    query(collection(db, 'devices'), where('patient_id', '==', patientId)),
  )
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      id: d.id,
      patient_id: data.patient_id as string,
      configuration_version: Number(data.configuration_version || 1),
      is_active: Boolean(data.is_active),
      last_seen_at: data.last_seen_at?.toDate?.() ?? null,
    }
  })
}

/** Registra caixa via Cloud Function (requer usuário logado) */
export async function registerDevice(input: {
  patientId: string
  deviceIdentifier: string
  deviceSecret: string
  firmwareInfo?: string
}): Promise<void> {
  const user = getAuth().currentUser
  if (!user) throw new Error('Usuário não autenticado')
  const token = await user.getIdToken()
  const res = await fetch(`${API_BASE}/api/deviceRegister`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      patient_id: input.patientId,
      device_identifier: input.deviceIdentifier,
      device_secret: input.deviceSecret,
      firmware_info: input.firmwareInfo || 'esp8266+mega2560',
    }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error((body as { error?: string }).error || `Register failed (${res.status})`)
  }
}
