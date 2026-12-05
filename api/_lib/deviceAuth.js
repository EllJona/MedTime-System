const { auth, db, sha256 } = require('./admin.js')

async function authenticateDevice(req) {
  const deviceId = String(req.headers['x-device-id'] || '')
  const secret = String(req.headers['x-device-secret'] || '')
  if (!deviceId || !secret) return null
  const snap = await db().collection('devices').doc(deviceId).get()
  if (!snap.exists) return null
  const data = snap.data()
  if (!data.is_active) return null
  if (data.device_secret_hash !== sha256(secret)) return null
  return { id: deviceId, ...data }
}

async function verifyUserToken(authHeader) {
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!token) return null
  return auth().verifyIdToken(token)
}

async function verifyPatientUser(uid, patientId) {
  const link = await db().collection('patient_users').doc(`${patientId}_${uid}`).get()
  return link.exists && link.data()?.status === 'active'
}

module.exports = {
  authenticateDevice,
  verifyUserToken,
  verifyPatientUser,
}

