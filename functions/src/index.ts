import * as crypto from 'crypto'
import cors from 'cors'
import * as admin from 'firebase-admin'
import { onRequest } from 'firebase-functions/v2/https'

admin.initializeApp()
const db = admin.firestore()
const corsHandler = cors({ origin: true })

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex')
}

function unauthorized(res: { status: (c: number) => { json: (b: unknown) => void } }, msg = 'Unauthorized') {
  res.status(401).json({ error: msg })
}

async function authenticateDevice(req: { get: (h: string) => string | undefined }) {
  const deviceId = req.get('x-device-id') || ''
  const secret = req.get('x-device-secret') || ''
  if (!deviceId || !secret) return null
  const snap = await db.collection('devices').doc(deviceId).get()
  if (!snap.exists) return null
  const data = snap.data()!
  if (!data.is_active) return null
  if (data.device_secret_hash !== sha256(secret)) return null
  return { id: deviceId, ...data } as {
    id: string
    patient_id: string
    configuration_version: number
    is_active: boolean
    pending_command?: { type: string; count?: number } | null
  }
}

async function verifyPatientUser(uid: string, patientId: string) {
  const link = await db.collection('patient_users').doc(`${patientId}_${uid}`).get()
  return link.exists && link.data()?.status === 'active'
}

function wrap(handler: (req: any, res: any) => Promise<void>) {
  return onRequest({ cors: true }, (req, res) => {
    corsHandler(req, res, () => {
      void handler(req, res).catch((err) => {
        console.error(err)
        res.status(500).json({ error: err instanceof Error ? err.message : 'Internal error' })
      })
    })
  })
}

export const deviceRegister = wrap(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' })
    return
  }
  const authHeader = req.get('authorization') || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!token) {
    unauthorized(res, 'Missing user token')
    return
  }
  const decoded = await admin.auth().verifyIdToken(token)
  const { patient_id, device_identifier, device_secret, firmware_info } = req.body || {}
  if (!patient_id || !device_identifier || !device_secret) {
    res.status(400).json({ error: 'patient_id, device_identifier, device_secret required' })
    return
  }
  if (!(await verifyPatientUser(decoded.uid, patient_id))) {
    res.status(403).json({ error: 'No patient access' })
    return
  }

  const now = admin.firestore.FieldValue.serverTimestamp()
  await db.collection('devices').doc(device_identifier).set({
    patient_id,
    device_identifier,
    device_secret_hash: sha256(String(device_secret)),
    is_active: true,
    configuration_version: 1,
    firmware_info: firmware_info || 'esp8266+mega2560-1wheel',
    pending_command: null,
    created_at: now,
    updated_at: now,
  })
  res.json({ ok: true, device_id: device_identifier })
})

/** Abastecimento: start / ack_slot / end */
export const supplySession = wrap(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' })
    return
  }
  const authHeader = req.get('authorization') || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!token) {
    unauthorized(res, 'Missing user token')
    return
  }
  const decoded = await admin.auth().verifyIdToken(token)
  const { patient_id, device_id, action, count, slot_index, dose_id } = req.body || {}
  if (!patient_id || !device_id || !action) {
    res.status(400).json({ error: 'patient_id, device_id, action required' })
    return
  }
  if (!(await verifyPatientUser(decoded.uid, patient_id))) {
    res.status(403).json({ error: 'No patient access' })
    return
  }

  const deviceRef = db.collection('devices').doc(device_id)
  const deviceSnap = await deviceRef.get()
  if (!deviceSnap.exists || deviceSnap.data()?.patient_id !== patient_id) {
    res.status(404).json({ error: 'Device not found for patient' })
    return
  }

  const now = admin.firestore.FieldValue.serverTimestamp()

  if (action === 'start') {
    const n = Math.min(30, Math.max(1, Number(count) || 12))
    const snap = await db
      .collection('dose_logs')
      .where('patient_id', '==', patient_id)
      .where('status', '==', 'scheduled')
      .get()
    const upcoming = snap.docs
      .map((d) => ({ id: d.id, t: d.data().scheduled_at?.toDate?.()?.getTime?.() || 0, data: d.data() }))
      .filter((d) => d.t >= Date.now() - 5 * 60 * 1000)
      .sort((a, b) => a.t - b.t)
      .slice(0, n)

    const sessionRef = db.collection('supply_sessions').doc()
    await sessionRef.set({
      patient_id,
      device_id,
      count: n,
      filled: 0,
      dose_ids: upcoming.map((d) => d.id),
      status: 'active',
      created_by: decoded.uid,
      created_at: now,
      updated_at: now,
    })

    await deviceRef.update({
      pending_command: { type: 'SUPPLY_START', count: n, session_id: sessionRef.id },
      configuration_version: admin.firestore.FieldValue.increment(1),
      updated_at: now,
    })

    res.json({
      ok: true,
      session_id: sessionRef.id,
      count: n,
      doses: upcoming.map((d, i) => ({
        dose_id: d.id,
        slot_index: i,
        medication_name: d.data.medication_name_snapshot,
        scheduled_at: d.data.scheduled_at?.toDate?.()?.toISOString?.() || null,
      })),
    })
    return
  }

  if (action === 'ack_slot') {
    const slot = Number(slot_index)
    if (!dose_id || Number.isNaN(slot)) {
      res.status(400).json({ error: 'dose_id and slot_index required' })
      return
    }
    await db.collection('dose_logs').doc(String(dose_id)).update({
      slot_index: slot,
      loaded_at: now,
    })
    res.json({ ok: true, dose_id, slot_index: slot })
    return
  }

  if (action === 'end') {
    await deviceRef.update({
      pending_command: { type: 'SUPPLY_END' },
      configuration_version: admin.firestore.FieldValue.increment(1),
      updated_at: now,
    })
    res.json({ ok: true })
    return
  }

  res.status(400).json({ error: 'Unknown action' })
})

export const deviceSync = wrap(async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'GET only' })
    return
  }
  const device = await authenticateDevice(req)
  if (!device) {
    unauthorized(res)
    return
  }
  const known = Number(req.query.known_version ?? -1)
  const fresh = await db.collection('devices').doc(device.id).get()
  const data = fresh.data()!
  const version = Number(data.configuration_version || 1)
  const pending = data.pending_command || null

  await db.collection('devices').doc(device.id).update({
    last_seen_at: admin.firestore.FieldValue.serverTimestamp(),
    last_sync_at: admin.firestore.FieldValue.serverTimestamp(),
  })

  const now = new Date()
  const snap = await db
    .collection('dose_logs')
    .where('patient_id', '==', device.patient_id)
    .where('status', '==', 'scheduled')
    .get()

  const doses = snap.docs
    .map((d) => {
      const row = d.data()
      const scheduled = row.scheduled_at?.toDate?.() as Date
      return {
        dose_id: d.id,
        medication_id: row.medication_id || null,
        medication_name: row.medication_name_snapshot,
        scheduled_at: scheduled?.toISOString?.() || null,
        quantity: Number(row.quantity),
        unit: row.unit,
        schedule_id: row.schedule_id || null,
        slot_index: row.slot_index ?? null,
        _t: scheduled?.getTime?.() || 0,
      }
    })
    .filter((d) => d._t >= now.getTime() - 5 * 60 * 1000)
    .sort((a, b) => a._t - b._t)
    .slice(0, 100)
    .map(({ _t, ...rest }) => rest)

  // Sempre devolve pending_command; schedule se versão mudou ou known=0
  const needsUpdate = known < version || known === 0
  res.json({
    configuration_version: version,
    needs_update: needsUpdate,
    pending_command: pending,
    schedule: needsUpdate
      ? {
          device_id: device.id,
          configuration_version: version,
          generated_at: now.toISOString(),
          doses,
          pending_command: pending,
        }
      : pending
        ? { device_id: device.id, doses: [], pending_command: pending }
        : null,
  })

  // Limpa comando one-shot após entrega
  if (pending) {
    await db.collection('devices').doc(device.id).update({ pending_command: null })
  }
})

export const deviceEvents = wrap(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' })
    return
  }
  const device = await authenticateDevice(req)
  if (!device) {
    unauthorized(res)
    return
  }
  const { event_id, dose_id, event_type, occurred_at, payload } = req.body || {}
  if (!event_id || !event_type || !occurred_at) {
    res.status(400).json({ error: 'event_id, event_type, occurred_at required' })
    return
  }

  const eventDocId = `${device.id}_${event_id}`
  const existing = await db.collection('device_events').doc(eventDocId).get()
  if (existing.exists) {
    res.json({ accepted: true, duplicate: true, processing_status: existing.data()?.processing_status })
    return
  }

  let doseRef: admin.firestore.DocumentReference | null = null
  if (dose_id) {
    doseRef = db.collection('dose_logs').doc(String(dose_id))
    const doseSnap = await doseRef.get()
    if (!doseSnap.exists || doseSnap.data()?.patient_id !== device.patient_id) {
      res.status(400).json({ error: 'Dose does not belong to device patient' })
      return
    }
  }

  await db.collection('device_events').doc(eventDocId).set({
    device_id: device.id,
    dose_log_id: dose_id || null,
    external_event_id: event_id,
    event_type,
    occurred_at: admin.firestore.Timestamp.fromDate(new Date(occurred_at)),
    received_at: admin.firestore.FieldValue.serverTimestamp(),
    payload: payload ? JSON.stringify(payload) : null,
    processing_status: 'processed',
  })

  if (doseRef && event_type === 'dose_released') {
    const doseSnap = await doseRef.get()
    const st = doseSnap.data()?.status
    if (st === 'scheduled' || st === 'awaiting_confirmation') {
      // Hold 3s = dispensação + confirmação
      await doseRef.update({
        status: 'taken',
        released_at: admin.firestore.Timestamp.fromDate(new Date(occurred_at)),
        confirmed_at: admin.firestore.FieldValue.serverTimestamp(),
        notes: '[device_button_3s]',
      })
    }
  } else if (event_type === 'slot_loaded' && payload?.slot_index != null) {
    // opcional: só registra evento
  }

  await db.collection('devices').doc(device.id).update({
    last_seen_at: admin.firestore.FieldValue.serverTimestamp(),
  })

  res.json({ accepted: true, duplicate: false, processing_status: 'processed' })
})

export const deviceHeartbeat = wrap(async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' })
    return
  }
  const device = await authenticateDevice(req)
  if (!device) {
    unauthorized(res)
    return
  }
  await db.collection('devices').doc(device.id).update({
    last_seen_at: admin.firestore.FieldValue.serverTimestamp(),
  })
  res.json({
    ok: true,
    device_id: device.id,
    configuration_version: device.configuration_version,
  })
})
