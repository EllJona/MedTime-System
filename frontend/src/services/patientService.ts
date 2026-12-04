import { doc, serverTimestamp, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'

export async function updatePatientProfile(input: {
  uid: string
  patientId: string
  name: string
  maxPills: number
  reason?: string
}) {
  const now = serverTimestamp()
  await updateDoc(doc(db, 'users', input.uid), {
    name: input.name.trim(),
    updated_at: now,
  })
  await updateDoc(doc(db, 'patients', input.patientId), {
    name: input.name.trim(),
    max_pills_per_60_minutes: input.maxPills,
    health_notes: input.reason?.trim() || null,
    updated_at: now,
  })
}
