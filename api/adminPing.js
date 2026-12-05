const { ensureApp, db } = require('./_lib/admin.js')

module.exports = async function handler(_req, res) {
  try {
    ensureApp()
    const snap = await db().collection('devices').limit(1).get()
    res.status(200).json({
      ok: true,
      devicesSample: snap.size,
      message: 'firebase-admin ok',
    })
  } catch (e) {
    res.status(500).json({
      ok: false,
      error: e instanceof Error ? e.message : String(e),
      stack: e instanceof Error ? e.stack : undefined,
    })
  }
}


