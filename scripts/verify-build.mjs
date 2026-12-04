/**
 * Smoke check: artefatos do plano Firebase + firmware presentes.
 * Uso: node scripts/verify-build.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const checks = [
  'firebase.json',
  '.firebaserc',
  'firestore.rules',
  'firestore.indexes.json',
  'frontend/dist/index.html',
  'functions/lib/index.js',
  'functions/src/index.ts',
  'frontend/src/lib/firebase.ts',
  'frontend/src/services/authService.ts',
  'frontend/src/services/deviceService.ts',
  'firmware/esp8266/esp8266.ino',
  'firmware/mega2560/mega2560.ino',
  'firmware/README.md',
  'docs/device-protocol.md',
  'docs/e2e-demo.md',
  'docs/deploy.md',
  'docs/firebase-seed-example.json',
  'scripts/seed.mjs',
  'scripts/e2e-device-curl.sh',
]

let ok = true
for (const rel of checks) {
  const p = join(root, rel)
  const pass = existsSync(p)
  console.log(`${pass ? 'OK' : 'MISSING'}  ${rel}`)
  if (!pass) ok = false
}

const rc = JSON.parse(readFileSync(join(root, '.firebaserc'), 'utf8'))
if (rc.projects?.default !== 'medtimes') {
  console.log('FAIL  .firebaserc default project')
  ok = false
} else {
  console.log('OK  project medtimes')
}

const fb = JSON.parse(readFileSync(join(root, 'firebase.json'), 'utf8'))
if (fb.hosting?.public !== 'frontend/dist') {
  console.log('FAIL  hosting.public')
  ok = false
} else {
  console.log('OK  hosting → frontend/dist')
}

const fnSrc = readFileSync(join(root, 'functions/src/index.ts'), 'utf8')
for (const name of ['deviceRegister', 'deviceSync', 'deviceEvents', 'deviceHeartbeat']) {
  if (!fnSrc.includes(`export const ${name}`)) {
    console.log(`FAIL  missing export ${name}`)
    ok = false
  } else {
    console.log(`OK  function ${name}`)
  }
}

const firmwareFiles = readdirSync(join(root, 'firmware'))
console.log(`OK  firmware dirs: ${firmwareFiles.join(', ')}`)

console.log(ok ? '\nE2E artifacts: READY' : '\nE2E artifacts: INCOMPLETE')
process.exit(ok ? 0 : 1)
