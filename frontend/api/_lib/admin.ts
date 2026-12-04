import { createHash } from 'crypto'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore'

function parseServiceAccount(raw: string): Record<string, string> {
  let text = raw.trim()
  if (
    (text.startsWith("'") && text.endsWith("'")) ||
    (text.startsWith('"') && text.endsWith('"') && !text.startsWith('{'))
  ) {
    text = text.slice(1, -1)
  }
  const cred = JSON.parse(text) as Record<string, string>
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

export function getAdmin() {
  ensureApp()
  return {
    firestore: Object.assign(getFirestore, {
      FieldValue,
      Timestamp,
    }),
    auth: () => getAuth(),
  }
}

/** Compat: código antigo usa getAdmin().firestore.FieldValue */
export function db() {
  ensureApp()
  return getFirestore()
}

export function fieldValue() {
  return FieldValue
}

export function timestamp() {
  return Timestamp
}

export function auth() {
  ensureApp()
  return getAuth()
}

export function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}
