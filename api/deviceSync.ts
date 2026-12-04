import type { VercelRequest, VercelResponse } from '@vercel/node'
import { db, getAdmin } from './_lib/admin'
import { authenticateDevice } from './_lib/deviceAuth'
import { handleOptions } from './_lib/http'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (handleOptions(req, res)) return
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'GET only' })
    return
  }
  try {
    const device = await authenticateDevice(req)
    if (!device) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }
    const known = Number(req.query.known_version ?? -1)
    const fresh = await db().collection('devices').doc(device.id).get()
    const data = fresh.data()!
    const version = Number(data.configuration_version || 1)
    const pending = data.pending_command || null

    await db().collection('devices').doc(device.id).update({
      last_seen_at: getAdmin().firestore.FieldValue.serverTimestamp(),
      last_sync_at: getAdmin().firestore.FieldValue.serverTimestamp(),
    })

    const now = new Date()
    const snap = await db()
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

    const needsUpdate = known < version || known === 0
    res.status(200).json({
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

    if (pending) {
      await db().collection('devices').doc(device.id).update({ pending_command: null })
    }
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: e instanceof Error ? e.message : 'Internal error' })
  }
}
