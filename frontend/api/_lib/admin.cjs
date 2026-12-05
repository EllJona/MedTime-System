const { createHash } = require('crypto')
const { cert, getApps, initializeApp } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const { FieldValue, getFirestore, Timestamp } = require('firebase-admin/firestore')

function parseServiceAccount(raw) {
  let text = String(raw || '').trim()
  if (
    (text.startsWith("'") && text.endsWith("'")) ||
    (text.startsWith('"') && text.endsWith('"') && !text.startsWith('{'))
  ) {
    text = text.slice(1, -1)
  }
  const cred = JSON.parse(text)
  if (typeof cred.private_key === 'string') {
    cred.private_key = cred.private_key.replace(/\\n/g, '\n')
  }
  return cred
}

function ensureApp() {
  if (getApps().length) return
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT env var missing')
  const cred = parseServiceAccount(raw)
  initializeApp({
    credential: cert(cred),
    projectId: cred.project_id || 'medtimes',
  })
}

function db() {
  ensureApp()
  return getFirestore()
}

function fieldValue() {
  return FieldValue
}

function timestamp() {
  return Timestamp
}

function auth() {
  ensureApp()
  return getAuth()
}

function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

module.exports = {
  db,
  fieldValue,
  timestamp,
  auth,
  sha256,
  ensureApp,
}
