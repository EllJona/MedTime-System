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
import type { Medication, MedicationFormValues } from '../types'
import { bumpDeviceVersions, generateDoseLogsForSchedule } from './doseService'

function startTimeToTodayDate(startTime: string): Date {
  const [h, m] = startTime.split(':').map(Number)
  const d = new Date()
  d.setHours(h, m, 0, 0)
  return d
}

export async function listMedicationsWithSchedules(patientId: string): Promise<Medication[]> {
  const medsSnap = await getDocs(
    query(collection(db, 'medications'), where('patient_id', '==', patientId), where('is_active', '==', true)),
  )
  const schedulesSnap = await getDocs(
    query(collection(db, 'schedules'), where('patient_id', '==', patientId)),
  )
  type ScheduleRow = {
    id: string
    medication_id?: string
    quantity_per_dose?: number
    interval_minutes?: number
    first_dose_at?: { toDate?: () => Date }
    status?: string
  }
  const schedules: ScheduleRow[] = schedulesSnap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<ScheduleRow, 'id'>),
  }))

  return medsSnap.docs.map((d) => {
    const data = d.data()
    const sch = schedules.find(
      (s) => s.medication_id === d.id && (s.status === 'active' || s.status === 'paused'),
    )

    let startTime = '08:00'
    if (sch?.first_dose_at?.toDate) {
      const dt = sch.first_dose_at.toDate()
      startTime = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
    }

    const intervalHours = ((sch?.interval_minutes || 480) / 60) as Medication['interval']

    return {
      id: d.id,
      patientId,
      name: data.name as string,
      dosage: Number(sch?.quantity_per_dose ?? data.default_quantity_per_dose ?? 1),
      unit: (data.unit as 'tablet' | 'capsule') || 'tablet',
      interval: ([4, 6, 8, 12, 24].includes(intervalHours) ? intervalHours : 8) as Medication['interval'],
      startTime,
      obs: (data.notes as string) || undefined,
      scheduleId: sch?.id,
      scheduleStatus: (sch?.status as Medication['scheduleStatus']) || 'active',
    }
  })
}

export async function upsertMedicationAndSchedule(
  patientId: string,
  values: MedicationFormValues,
  existing?: Medication | null,
): Promise<void> {
  const now = serverTimestamp()
  const unit = values.unit || 'tablet'
  const medRef = existing?.id ? doc(db, 'medications', existing.id) : doc(collection(db, 'medications'))
  const scheduleRef = existing?.scheduleId
    ? doc(db, 'schedules', existing.scheduleId)
    : doc(collection(db, 'schedules'))

  await setDoc(
    medRef,
    {
      patient_id: patientId,
      name: values.name.trim(),
      unit,
      default_quantity_per_dose: Number(values.dosage),
      notes: values.obs?.trim() || null,
      is_active: true,
      updated_at: now,
      ...(existing ? {} : { created_at: now }),
    },
    { merge: true },
  )

  const firstDose = startTimeToTodayDate(values.startTime)
  await setDoc(
    scheduleRef,
    {
      patient_id: patientId,
      medication_id: medRef.id,
      quantity_per_dose: Number(values.dosage),
      first_dose_at: firstDose,
      interval_minutes: values.interval * 60,
      status: 'active',
      updated_at: now,
      ...(existing?.scheduleId ? {} : { created_at: now }),
    },
    { merge: true },
  )

  await generateDoseLogsForSchedule({
    patientId,
    scheduleId: scheduleRef.id,
    medicationId: medRef.id,
    medicationName: values.name.trim(),
    unit,
    quantity: Number(values.dosage),
    firstDoseAt: firstDose,
    intervalMinutes: values.interval * 60,
    horizonDays: 7,
  })
  await bumpDeviceVersions(patientId)
}

export async function softDeleteMedication(medication: Medication): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(db, 'medications', medication.id), {
    is_active: false,
    updated_at: serverTimestamp(),
  })
  if (medication.scheduleId) {
    batch.update(doc(db, 'schedules', medication.scheduleId), {
      status: 'deleted',
      updated_at: serverTimestamp(),
    })
  }
  await batch.commit()

  // Cancela doses futuras scheduled
  const doses = await getDocs(
    query(
      collection(db, 'dose_logs'),
      where('medication_id', '==', medication.id),
      where('status', '==', 'scheduled'),
    ),
  )
  const batch2 = writeBatch(db)
  doses.docs.forEach((d) => {
    const scheduled = d.data().scheduled_at?.toDate?.() as Date | undefined
    if (scheduled && scheduled.getTime() >= Date.now()) {
      batch2.update(d.ref, { status: 'cancelled', notes: '[cancelled_on_delete]' })
    }
  })
  await batch2.commit()
  await bumpDeviceVersions(medication.patientId)
}

export async function setScheduleStatus(scheduleId: string, status: 'active' | 'paused') {
  await updateDoc(doc(db, 'schedules', scheduleId), {
    status,
    updated_at: serverTimestamp(),
  })
}
