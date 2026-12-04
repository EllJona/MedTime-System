import type { VercelRequest, VercelResponse } from '@vercel/node'

export default function handler(_req: VercelRequest, res: VercelResponse) {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT || ''
  let parsed = false
  let parseError: string | null = null
  let projectId: string | null = null
  if (raw) {
    try {
      const j = JSON.parse(raw) as { project_id?: string }
      parsed = true
      projectId = j.project_id || null
    } catch (e) {
      parseError = e instanceof Error ? e.message : 'parse failed'
    }
  }
  res.status(200).json({
    ok: true,
    hasServiceAccount: Boolean(raw),
    serviceAccountLength: raw.length,
    parsed,
    parseError,
    projectId,
  })
}
