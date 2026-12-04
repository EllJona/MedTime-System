import * as crypto from 'crypto'
import admin from 'firebase-admin'

let ready = false

export function getAdmin() {
  if (!ready) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT
    if (!raw) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT env var missing')
    }
    const cred = JSON.parse(raw) as admin.ServiceAccount
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert(cred),
        projectId: (cred as { project_id?: string }).project_id || cred.projectId || 'medtimes',
      })
    }
    ready = true
  }
  return admin
}

export function db() {
  return getAdmin().firestore()
}

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex')
}
