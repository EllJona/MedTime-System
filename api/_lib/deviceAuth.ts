import type { VercelRequest } from '@vercel/node'
import { db, sha256 } from './admin'

export async function authenticateDevice(req: VercelRequest) {
  const deviceId = String(req.headers['x-device-id'] || '')
  const secret = String(req.headers['x-device-secret'] || '')
  if (!deviceId || !secret) return null
  const snap = await db().collection('devices').doc(deviceId).get()
  if (!snap.exists) return null
  const data = snap.data()!
  if (!data.is_active) return null
  if (data.device_secret_hash !== sha256(secret)) return null
  return { id: deviceId, ...data } as {
    id: string
    patient_id: string
    configuration_version: number
    is_active: boolean
    pending_command?: unknown
  }
}

export async function verifyUserToken(authHeader: string | undefined) {
  const { getAdmin } = await import('./admin')
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!token) return null
  return getAdmin().auth().verifyIdToken(token)
}

export async function verifyPatientUser(uid: string, patientId: string) {
  const link = await db().collection('patient_users').doc(`${patientId}_${uid}`).get()
  return link.exists && link.data()?.status === 'active'
}
