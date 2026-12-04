import type { DoseSchedule, HistoryLog, Medication, TimeGroup, User } from '../types'

/** Converte "HH:mm" em minutos desde 00:00 */
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** Converte minutos do dia em "HH:mm" (módulo 1440 atravessa meia-noite) */
export function minutesToTime(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440
  const h = Math.floor(normalized / 60)
  const m = normalized % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/**
 * Gera todas as doses do dia (00:00–23:59) a partir da 1ª dose e frequência.
 * Usa módulo (%) para alinhar a grade diária sem quebrar após 24h.
 */
export function getTodayDoses(medications: Medication[]): DoseSchedule[] {
  const doses: DoseSchedule[] = []

  for (const med of medications) {
    if (!med.startTime || !med.interval) continue

    const startMins = timeToMinutes(med.startTime)
    const intervalMins = med.interval * 60
    let timeMins = startMins % intervalMins

    while (timeMins < 1440) {
      const time = minutesToTime(timeMins)
      doses.push({
        time,
        hourGroup: time.slice(0, 2),
        minutesOfDay: timeMins,
        med,
      })
      timeMins += intervalMins
    }
  }

  return doses.sort((a, b) => a.minutesOfDay - b.minutesOfDay)
}

export function groupDosesByTime(doses: DoseSchedule[]): Record<string, DoseSchedule[]> {
  return doses.reduce<Record<string, DoseSchedule[]>>((acc, dose) => {
    ;(acc[dose.time] ||= []).push(dose)
    return acc
  }, {})
}

export function buildHourLoads(doses: DoseSchedule[]): Record<string, number> {
  const loads: Record<string, number> = {}
  for (const dose of doses) {
    loads[dose.hourGroup] = (loads[dose.hourGroup] || 0) + Number(dose.med.dosage)
  }
  return loads
}

/**
 * Sugestão inteligente: busca slot seguro em -2h .. +3h.
 * Prioriza horários que já possuem outros remédios.
 */
export function findSmartSuggestion(
  hourGroup: string,
  time: string,
  hourLoads: Record<string, number>,
  maxPills: number,
): string | null {
  const origH = Number(hourGroup)
  const origM = time.split(':')[1]
  let bestTime: string | null = null
  let bestScore = -1

  for (const offset of [-2, -1, 1, 2, 3]) {
    const checkH = (origH + offset + 24) % 24
    const checkGroup = String(checkH).padStart(2, '0')
    const currentLoad = hourLoads[checkGroup] || 0

    if (currentLoad + 1 <= maxPills) {
      let score = currentLoad > 0 ? 10 : 1
      score += 5 - Math.abs(offset)
      if (score > bestScore) {
        bestScore = score
        bestTime = `${checkGroup}:${origM}`
      }
    }
  }

  return bestTime
}

export function buildTimelineGroups(
  medications: Medication[],
  maxPills: number,
): { groups: TimeGroup[]; hasOverload: boolean; hourLoads: Record<string, number> } {
  const doses = getTodayDoses(medications)
  const hourLoads = buildHourLoads(doses)
  const grouped = groupDosesByTime(doses)
  let hasOverload = false

  const groups: TimeGroup[] = Object.values(grouped)
    .sort((a, b) => a[0].minutesOfDay - b[0].minutesOfDay)
    .map((items) => {
      const sample = items[0]
      const totalDosage = items.reduce((sum, d) => sum + Number(d.med.dosage), 0)
      const hourTotal = hourLoads[sample.hourGroup] || 0
      const isOverloaded = hourTotal > maxPills
      if (isOverloaded) hasOverload = true

      return {
        time: sample.time,
        hourGroup: sample.hourGroup,
        items,
        totalDosage,
        isOverloaded,
        suggestion: isOverloaded
          ? findSmartSuggestion(sample.hourGroup, sample.time, hourLoads, maxPills)
          : null,
      }
    })

  return { groups, hasOverload, hourLoads }
}

export function getUpcomingDoses(
  medications: Medication[],
  historyLog: HistoryLog[],
  limit = 3,
): DoseSchedule[] {
  const now = new Date()
  const nowMins = now.getHours() * 60 + now.getMinutes()

  return getTodayDoses(medications)
    .filter((d) => {
      if (d.minutesOfDay < nowMins) return false
      return !historyLog.some((h) => h.medId === d.med.id && h.time === d.time)
    })
    .slice(0, limit)
}

export function buildIoTPayload(
  user: User | null,
  medications: Medication[],
  historyLog: HistoryLog[],
  hasOverload: boolean,
) {
  if (!user) {
    return {
      device_mode: 'idle' as const,
      patient: { id: '', max_pills_hour: 0 },
      upcoming_doses: [],
      system_alert: 'OK' as const,
    }
  }

  const upcoming = getUpcomingDoses(medications, historyLog, 3)

  return {
    device_mode: 'active' as const,
    patient: {
      id: user.patientId,
      max_pills_hour: user.maxPills,
    },
    upcoming_doses: upcoming.map((u) => ({
      time: u.time,
      med_name: u.med.name,
      qty: Number(u.med.dosage),
    })),
    system_alert: hasOverload ? ('OVERLOAD_WARNING' as const) : ('OK' as const),
  }
}
