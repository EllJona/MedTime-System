import { getAuth } from 'firebase/auth'
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore'
import { db } from '../lib/firebase'

const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '')

export interface DeviceInfo {
  id: string
  patient_id: string
  configuration_version: number
  is_active: boolean
  last_seen_at?: Date | null
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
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

/** Registra caixa no Firestore (app logado). API Vercel é fallback. */
export async function registerDevice(input: {
  patientId: string
  deviceIdentifier: string
  deviceSecret: string
  firmwareInfo?: string
}): Promise<void> {
  const user = getAuth().currentUser
  if (!user) throw new Error('Usuário não autenticado')

  const hash = await sha256Hex(input.deviceSecret)
  try {
    await setDoc(
      doc(db, 'devices', input.deviceIdentifier),
      {
        patient_id: input.patientId,
        device_identifier: input.deviceIdentifier,
        device_secret_hash: hash,
        is_active: true,
        configuration_version: 1,
        firmware_info: input.firmwareInfo || 'esp8266+mega2560-1wheel',
        pending_command: null,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      },
      { merge: true },
    )
    return
  } catch (firestoreErr) {
    // Fallback API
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
      const apiMsg = (body as { error?: string }).error || `Register failed (${res.status})`
      throw new Error(
        `${apiMsg} (Firestore: ${firestoreErr instanceof Error ? firestoreErr.message : 'erro'})`,
      )
    }
  }
}
