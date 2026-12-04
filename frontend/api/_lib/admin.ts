import * as crypto from 'crypto'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

type Admin = typeof import('firebase-admin')

let adminMod: Admin | null = null
let ready = false

function loadAdmin(): Admin {
  if (!adminMod) {
    // CJS load evita crash ESM no Vercel com "type": "module"
    adminMod = require('firebase-admin') as Admin
  }
  return adminMod
}

function parseServiceAccount(raw: string): Record<string, unknown> {
  let text = raw.trim()
  // aspas extras que às vezes vêm do painel Vercel
  if (
    (text.startsWith("'") && text.endsWith("'")) ||
    (text.startsWith('"') && text.endsWith('"') && !text.startsWith('{'))
  ) {
    text = text.slice(1, -1)
  }
  const cred = JSON.parse(text) as Record<string, unknown>
  if (typeof cred.private_key === 'string') {
    cred.private_key = cred.private_key.replace(/\\n/g, '\n')
  }
  return cred
}

export function getAdmin() {
  const admin = loadAdmin()
  if (!ready) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT
    if (!raw) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT env var missing')
    }
    const cred = parseServiceAccount(raw)
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert(cred as admin.ServiceAccount),
        projectId: String(cred.project_id || cred.projectId || 'medtimes'),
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
