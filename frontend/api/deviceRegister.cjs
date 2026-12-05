const { db, fieldValue, sha256 } = require('./_lib/admin.cjs')
const { handleOptions, readBody } = require('./_lib/http.cjs')
const { verifyPatientUser, verifyUserToken } = require('./_lib/deviceAuth.cjs')

module.exports = async function handler(req, res) {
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
    const body = readBody(req)
    const { patient_id, device_identifier, device_secret, firmware_info } = body
    if (!patient_id || !device_identifier || !device_secret) {
      res.status(400).json({ error: 'patient_id, device_identifier, device_secret required' })
      return
    }
    if (!(await verifyPatientUser(decoded.uid, patient_id))) {
      res.status(403).json({ error: 'No patient access' })
      return
    }
    const now = fieldValue().serverTimestamp()
    await db().collection('devices').doc(device_identifier).set({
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
    res.status(200).json({ ok: true, device_id: device_identifier })
  } catch (e) {
    console.error(e)
    res.status(500).json({ error: e instanceof Error ? e.message : 'Internal error' })
  }
}
