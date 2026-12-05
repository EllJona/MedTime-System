import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { DoseLogDoc, HistoryLog } from '../types'

export async function generateDoseLogsForSchedule(input: {
  patientId: string
  scheduleId: string
  medicationId: string
  medicationName: string
  unit: string
  quantity: number
  firstDoseAt: Date
  intervalMinutes: number
  horizonDays?: number
}) {
  // Cancela futuras scheduled deste schedule (rules proíbem delete)
  const existing = await getDocs(
    query(
      collection(db, 'dose_logs'),
      where('schedule_id', '==', input.scheduleId),
      where('status', '==', 'scheduled'),
    ),
  )
  const batchClear = writeBatch(db)
  const now = Date.now()
  let clearCount = 0
  existing.docs.forEach((d) => {
    const t = d.data().scheduled_at?.toDate?.() as Date | undefined
    if (t && t.getTime() >= now) {
      batchClear.update(d.ref, { status: 'cancelled', notes: '[reschedule]' })
      clearCount += 1
    }
  })
  if (clearCount > 0) await batchClear.commit()

  const horizon = input.horizonDays ?? 7
  const end = new Date(now + horizon * 24 * 60 * 60 * 1000)
  let cursor = new Date(input.firstDoseAt)
  // Se a âncora já passou, avança até o futuro
  while (cursor.getTime() < now) {
    cursor = new Date(cursor.getTime() + input.intervalMinutes * 60 * 1000)
  }

  const batch = writeBatch(db)
  let count = 0
  while (cursor.getTime() <= end.getTime() && count < 80) {
    const ref = doc(collection(db, 'dose_logs'))
    batch.set(ref, {
      patient_id: input.patientId,
      schedule_id: input.scheduleId,
      medication_id: input.medicationId,
      medication_name_snapshot: input.medicationName,
      unit: input.unit,
      quantity: input.quantity,
      scheduled_at: cursor,
      status: 'scheduled',
      created_at: serverTimestamp(),
    })
    cursor = new Date(cursor.getTime() + input.intervalMinutes * 60 * 1000)
    count += 1
  }
  if (count > 0) await batch.commit()
}

export async function listDoseLogs(patientId: string): Promise<DoseLogDoc[]> {
  const snap = await getDocs(
    query(collection(db, 'dose_logs'), where('patient_id', '==', patientId)),
  )
  return snap.docs
    .map((d) => {
      const data = d.data()
      return {
        id: d.id,
        patient_id: data.patient_id as string,
        schedule_id: data.schedule_id as string | undefined,
        medication_id: data.medication_id as string | undefined,
        medication_name_snapshot: data.medication_name_snapshot as string,
        unit: data.unit as string,
        quantity: Number(data.quantity),
        scheduled_at: data.scheduled_at?.toDate?.() ?? new Date(),
        status: data.status,
        released_at: data.released_at?.toDate?.() ?? null,
        confirmed_at: data.confirmed_at?.toDate?.() ?? null,
        confirmed_by_user_id: data.confirmed_by_user_id ?? null,
        notes: data.notes ?? null,
      } as DoseLogDoc
    })
    .sort((a, b) => a.scheduled_at.getTime() - b.scheduled_at.getTime())
}

export function doseLogsToHistory(doses: DoseLogDoc[]): HistoryLog[] {
  return doses
    .filter((d) => d.status === 'taken' || d.status === 'not_taken' || d.status === 'missed')
    .map((d): HistoryLog => ({
      id: d.id,
      medId: d.medication_id || '',
      medName: d.medication_name_snapshot,
      time: d.scheduled_at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      status: d.status === 'taken' ? 'taken' : 'missed',
      timestamp: (d.confirmed_at || d.scheduled_at).toISOString(),
      scheduledAt: d.scheduled_at.toISOString(),
    }))
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
}

export async function confirmDoseLog(
  doseId: string,
  status: 'taken' | 'not_taken',
  uid: string,
  notes?: string,
) {
  await updateDoc(doc(db, 'dose_logs', doseId), {
    status,
    confirmed_at: serverTimestamp(),
    confirmed_by_user_id: uid,
    notes: notes || null,
  })
}

/** Confirma pelo horário + medId (compatível com timeline local) */
export async function confirmDoseByMedAndTime(
  patientId: string,
  medicationId: string,
  timeHHMM: string,
  status: 'taken' | 'not_taken',
  uid: string,
) {
  const doses = await listDoseLogs(patientId)
  const today = new Date()
  const match = doses.find((d) => {
    if (d.medication_id !== medicationId) return false
    if (!['scheduled', 'released', 'awaiting_confirmation'].includes(d.status)) return false
    const sameDay =
      d.scheduled_at.getFullYear() === today.getFullYear() &&
      d.scheduled_at.getMonth() === today.getMonth() &&
      d.scheduled_at.getDate() === today.getDate()
    if (!sameDay) return false
    const t = d.scheduled_at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    return t === timeHHMM
  })
  if (!match) throw new Error('Dose não encontrada para confirmar')
  await confirmDoseLog(match.id, status, uid)
}

export async function bumpDeviceVersions(patientId: string) {
  try {
    const devices = await getDocs(
      query(collection(db, 'devices'), where('patient_id', '==', patientId), where('is_active', '==', true)),
    )
    if (devices.empty) return
    const batch = writeBatch(db)
    devices.docs.forEach((d) => {
      const v = Number(d.data().configuration_version || 1) + 1
      batch.update(d.ref, { configuration_version: v, updated_at: serverTimestamp() })
    })
    await batch.commit()
  } catch {
    // Sem índice/device: não bloqueia salvar remédio
  }
}

export async function ensureDemoSeedMarker(patientId: string) {
  await setDoc(
    doc(db, 'patients', patientId),
    { demo_seeded_at: serverTimestamp() },
    { merge: true },
  )
}
