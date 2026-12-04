import type { VercelRequest, VercelResponse } from '@vercel/node'
import { db, getAdmin } from './_lib/admin'
import { verifyPatientUser, verifyUserToken } from './_lib/deviceAuth'
import { handleOptions, readBody } from './_lib/http'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (handleOptions(req, res)) return
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' })
    return
  }
  try {
    const decoded = await verifyUserToken(req.headers.authorization)
    if (!decoded) {
      res.status(401).json({ error: 'Missing user token' })
      return
    }
    const body = readBody<{
      patient_id?: string
      device_id?: string
      action?: string
      count?: number
      slot_index?: number
      dose_id?: string
    }>(req)
    const { patient_id, device_id, action, count, slot_index, dose_id } = body
    if (!patient_id || !device_id || !action) {
      res.status(400).json({ error: 'patient_id, device_id, action required' })
      return
    }
    if (!(await verifyPatientUser(decoded.uid, patient_id))) {
      res.status(403).json({ error: 'No patient access' })
      return
    }

    const deviceRef = db().collection('devices').doc(device_id)
    const deviceSnap = await deviceRef.get()
    if (!deviceSnap.exists || deviceSnap.data()?.patient_id !== patient_id) {
      res.status(404).json({ error: 'Device not found for patient' })
      return
    }

    const FV = getAdmin().firestore.FieldValue
    const now = FV.serverTimestamp()

    if (action === 'start') {
      const n = Math.min(30, Math.max(1, Number(count) || 12))
      const snap = await db()
        .collection('dose_logs')
        .where('patient_id', '==', patient_id)
        .where('status', '==', 'scheduled')
        .get()
      const upcoming = snap.docs
        .map((d) => ({
          id: d.id,
          t: d.data().scheduled_at?.toDate?.()?.getTime?.() || 0,
          data: d.data(),
        }))
        .filter((d) => d.t >= Date.now() - 5 * 60 * 1000)
        .sort((a, b) => a.t - b.t)
        .slice(0, n)

      const sessionRef = db().collection('supply_sessions').doc()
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
        configuration_version: FV.increment(1),
        updated_at: now,
      })

      res.status(200).json({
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
      await db().collection('dose_logs').doc(String(dose_id)).update({
        slot_index: slot,
        loaded_at: now,
      })
      res.status(200).json({ ok: true, dose_id, slot_index: slot })
      return
    }

    if (action === 'end') {
      await deviceRef.update({
        pending_command: { type: 'SUPPLY_END' },
        configuration_version: FV.increment(1),
        updated_at: now,
      })
      res.status(200).json({ ok: true })
      return
    }

    res.status(400).json({ error: 'Unknown action' })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: e instanceof Error ? e.message : 'Internal error' })
  }
}
