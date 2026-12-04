/** Tipagens estritas do MedTime (Firestore) */

export type DoseStatus = 'scheduled' | 'released' | 'awaiting_confirmation' | 'taken' | 'not_taken' | 'missed'

export interface User {
  id: string
  name: string
  email: string
  maxPills: number
  reason?: string
  patientId: string
}

export interface Medication {
  id: string
  patientId: string
  name: string
  dosage: number
  unit: 'tablet' | 'capsule'
  interval: 4 | 6 | 8 | 12 | 24
  startTime: string
  obs?: string
  scheduleId?: string
  scheduleStatus?: 'active' | 'paused' | 'deleted'
}

export interface HistoryLog {
  id: string
  medId: string
  medName: string
  time: string
  status: 'taken' | 'missed' | 'not_taken'
  timestamp: string
  scheduledAt?: string
}

export interface DoseSchedule {
  time: string
  hourGroup: string
  minutesOfDay: number
  med: Medication
}

export interface TimeGroup {
  time: string
  hourGroup: string
  items: DoseSchedule[]
  totalDosage: number
  isOverloaded: boolean
  suggestion?: string | null
}

export interface IoTPayload {
  device_mode: 'active' | 'idle'
  patient: {
    id: string | number
    max_pills_hour: number
  }
  upcoming_doses: Array<{
    time: string
    med_name: string
    qty: number
  }>
  system_alert: 'OK' | 'OVERLOAD_WARNING'
}

export type AppTab = 'agenda' | 'grid' | 'historico'

export interface MedicationFormValues {
  name: string
  dosage: number
  interval: Medication['interval']
  startTime: string
  obs?: string
  unit?: 'tablet' | 'capsule'
}

export interface DoseLogDoc {
  id: string
  patient_id: string
  schedule_id?: string
  medication_id?: string
  medication_name_snapshot: string
  unit: string
  quantity: number
  scheduled_at: Date
  status: DoseStatus
  released_at?: Date | null
  confirmed_at?: Date | null
  confirmed_by_user_id?: string | null
  notes?: string | null
}
