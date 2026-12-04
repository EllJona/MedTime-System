import type { MedicationFormValues } from '../types'

/** Conta demo Auth (criada no primeiro clique se não existir) */
export const DEMO_AUTH = {
  email: 'maria.demo@medtime.app',
  password: 'MedTimeDemo123',
  name: 'Maria Silva',
  maxPills: 3,
  reason: 'Hipertensão e diabetes — acompanhamento familiar',
}

/** Tratamentos demo: sobrecarga às 08:00 (1+2+1=4 > 3) */
export const DEMO_TREATMENTS: MedicationFormValues[] = [
  { name: 'Losartana 50mg', dosage: 1, interval: 24, startTime: '08:00', obs: 'Em jejum', unit: 'tablet' },
  { name: 'Metformina 850mg', dosage: 2, interval: 12, startTime: '08:00', obs: 'Após o café', unit: 'tablet' },
  { name: 'Omeprazol 20mg', dosage: 1, interval: 24, startTime: '08:00', obs: '30 min antes do café', unit: 'capsule' },
  { name: 'Sinvastatina 20mg', dosage: 1, interval: 24, startTime: '22:00', obs: 'Antes de dormir', unit: 'tablet' },
  { name: 'Vitamina D 2000UI', dosage: 1, interval: 24, startTime: '12:00', obs: 'Com o almoço', unit: 'capsule' },
  { name: 'AAS 100mg', dosage: 1, interval: 24, startTime: '14:00', unit: 'tablet' },
]
