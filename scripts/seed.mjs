#!/usr/bin/env node
/**
 * Carrega o exemplo (firebase-seed-example.json) no Firestore e cria o usuário no Authentication.
 * Os marcadores { "$serverTimestamp": true } e { "$timestamp": "ISO" } viram datas de verdade.
 *
 *   node scripts/seed.mjs --dry-run                       mostra o que seria gravado (não precisa de nada instalado)
 *   node scripts/seed.mjs --project SEU-ID                grava no projeto real (GOOGLE_APPLICATION_CREDENTIALS = chave JSON)
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/seed.mjs --project demo-medtime
 */
import { readFileSync } from "node:fs";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const projectId = args.includes("--project") ? args[args.indexOf("--project") + 1] : undefined;

const seed = JSON.parse(readFileSync(new URL("../docs/firebase-seed-example.json", import.meta.url), "utf8"));
const { _auth: authUser, ...collections } = seed;

/** Converte os marcadores em valores do Firestore (ou em texto legível no --dry-run). */
function convert(value, fns) {
  if (Array.isArray(value)) return value.map((v) => convert(v, fns));
  if (value && typeof value === "object") {
    if (value.$serverTimestamp === true) return fns.serverTimestamp();
    if (typeof value.$timestamp === "string") return fns.fromDate(new Date(value.$timestamp));
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, convert(v, fns)]));
  }
  return value;
}

if (dryRun) {
  const out = convert(collections, { serverTimestamp: () => "<serverTimestamp>", fromDate: (d) => `<timestamp ${d.toISOString()}>` });
  console.log("Usuário (Authentication):", { ...authUser, password: "***" });
  for (const [col, docs] of Object.entries(out)) for (const [id, data] of Object.entries(docs)) console.log(`${col}/${id}`, JSON.stringify(data));
  process.exit(0);
}

if (!projectId) { console.error("Informe --project SEU-ID (ou use --dry-run)."); process.exit(1); }
const { initializeApp } = await import("firebase-admin/app");
const { getAuth } = await import("firebase-admin/auth");
const { getFirestore, FieldValue, Timestamp } = await import("firebase-admin/firestore");

initializeApp({ projectId });
try {
  await getAuth().createUser({ uid: authUser.uid, email: authUser.email, password: authUser.password, displayName: authUser.displayName, emailVerified: true });
  console.log("Usuário criado no Authentication:", authUser.email);
} catch (e) {
  if (e.code === "auth/uid-already-exists" || e.code === "auth/email-already-exists") console.log("Usuário já existia no Authentication.");
  else throw e;
}

const db = getFirestore();
const batch = db.batch();
const data = convert(collections, { serverTimestamp: () => FieldValue.serverTimestamp(), fromDate: (d) => Timestamp.fromDate(d) });
for (const [col, docs] of Object.entries(data)) for (const [id, doc] of Object.entries(docs)) batch.set(db.collection(col).doc(id), doc);
await batch.commit();
console.log("Dados de exemplo gravados.");
