const { db, fieldValue, timestamp } = require('./_lib/admin.cjs')
const { authenticateDevice } = require('./_lib/deviceAuth.cjs')
const { handleOptions, readBody } = require('./_lib/http.cjs')

module.exports = async function handler(req, res) {
  if (handleOptions(req, res)) return
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' })
    return
  }
  try {
    const device = await authenticateDevice(req)
    if (!device) {
      res.status(401).json({ error: 'Unauthorized' })
      return
    }
    const body = readBody(req)
    const { event_id, dose_id, event_type, occurred_at, payload } = body
    if (!event_id || !event_type || !occurred_at) {
      res.status(400).json({ error: 'event_id, event_type, occurred_at required' })
      return
    }

    const eventDocId = `${device.id}_${event_id}`
    const existing = await db().collection('device_events').doc(eventDocId).get()
    if (existing.exists) {
      res.status(200).json({
        accepted: true,
        duplicate: true,
        processing_status: existing.data()?.processing_status,
      })
      return
    }

    const doseIdStr = dose_id ? String(dose_id) : ''
    if (doseIdStr) {
      const doseSnap = await db().collection('dose_logs').doc(doseIdStr).get()
      if (!doseSnap.exists || doseSnap.data()?.patient_id !== device.patient_id) {
        res.status(400).json({ error: 'Dose does not belong to device patient' })
        return
      }
    }

    const FV = fieldValue()
    const TS = timestamp()

    await db().collection('device_events').doc(eventDocId).set({
      device_id: device.id,
      dose_log_id: dose_id || null,
      external_event_id: event_id,
      event_type,
      occurred_at: TS.fromDate(new Date(occurred_at)),
      received_at: FV.serverTimestamp(),
      payload: payload ? JSON.stringify(payload) : null,
      processing_status: 'processed',
    })

    if (doseIdStr && event_type === 'dose_released') {
      const doseRef = db().collection('dose_logs').doc(doseIdStr)
      const doseSnap = await doseRef.get()
      const st = doseSnap.data()?.status
      if (st === 'scheduled' || st === 'awaiting_confirmation') {
        await doseRef.update({
          status: 'taken',
          released_at: TS.fromDate(new Date(occurred_at)),
          confirmed_at: FV.serverTimestamp(),
          notes: '[device_button_3s]',
        })
      }
    }

    await db().collection('devices').doc(device.id).update({
      last_seen_at: FV.serverTimestamp(),
    })

    res.status(200).json({ accepted: true, duplicate: false, processing_status: 'processed' })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: e instanceof Error ? e.message : 'Internal error' })
  }
}
