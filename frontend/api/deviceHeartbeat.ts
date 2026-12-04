import type { VercelRequest, VercelResponse } from '@vercel/node'
import { db, getAdmin } from './_lib/admin'
import { authenticateDevice } from './_lib/deviceAuth'
import { handleOptions } from './_lib/http'

export default async function handler(req: VercelRequest, res: VercelResponse) {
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
    await db().collection('devices').doc(device.id).update({
      last_seen_at: getAdmin().firestore.FieldValue.serverTimestamp(),
    })
    res.status(200).json({
      ok: true,
      device_id: device.id,
      configuration_version: device.configuration_version,
    })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: e instanceof Error ? e.message : 'Internal error' })
  }
}
