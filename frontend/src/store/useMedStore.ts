import { create } from 'zustand'
import { DEMO_AUTH, DEMO_TREATMENTS } from '../data/mockDemo'
import {
  loadUserProfile,
  loginWithEmail,
  logoutAuth,
  registerWithEmail,
  watchAuth,
} from '../services/authService'
import { confirmDoseByMedAndTime, doseLogsToHistory, listDoseLogs } from '../services/doseService'
import {
  listMedicationsWithSchedules,
  softDeleteMedication,
  upsertMedicationAndSchedule,
} from '../services/medicationService'
import { updatePatientProfile } from '../services/patientService'
import type { AppTab, HistoryLog, Medication, MedicationFormValues, User } from '../types'

interface MedState {
  user: User | null
  medications: Medication[]
  historyLog: HistoryLog[]
  activeTab: AppTab
  isLoginMode: boolean
  loading: boolean
  error: string | null
  hydrated: boolean

  setLoginMode: (value: boolean) => void
  setActiveTab: (tab: AppTab) => void
  initAuthListener: () => () => void
  refreshData: () => Promise<void>
  login: (email: string, password: string) => Promise<void>
  register: (data: {
    name: string
    email: string
    password: string
    maxPills: number
    reason?: string
  }) => Promise<void>
  loadDemo: () => Promise<void>
  logout: () => Promise<void>
  updateProfile: (data: Partial<Pick<User, 'name' | 'maxPills' | 'reason'>>) => Promise<void>
  upsertMedication: (values: MedicationFormValues, existing?: Medication | null) => Promise<void>
  deleteMedication: (med: Medication) => Promise<void>
  logDose: (medId: string, time: string, status: 'taken' | 'missed') => Promise<void>
}

export const useMedStore = create<MedState>((set, get) => ({
  user: null,
  medications: [],
  historyLog: [],
  activeTab: 'agenda',
  isLoginMode: true,
  loading: false,
  error: null,
  hydrated: false,

  setLoginMode: (value) => set({ isLoginMode: value }),
  setActiveTab: (tab) => set({ activeTab: tab }),

  initAuthListener: () =>
    watchAuth(async (fbUser) => {
      if (!fbUser) {
        set({ user: null, medications: [], historyLog: [], hydrated: true, loading: false })
        return
      }
      try {
        set({ loading: true })
        const profile = await loadUserProfile(fbUser.uid)
        set({ user: profile })
        await get().refreshData()
      } catch (e) {
        set({ error: e instanceof Error ? e.message : 'Falha ao carregar perfil' })
      } finally {
        set({ loading: false, hydrated: true })
      }
    }),

  refreshData: async () => {
    const user = get().user
    if (!user) return
    const [medications, doses] = await Promise.all([
      listMedicationsWithSchedules(user.patientId),
      listDoseLogs(user.patientId),
    ])
    set({
      medications,
      historyLog: doseLogsToHistory(doses),
    })
  },

  login: async (email, password) => {
    set({ loading: true, error: null })
    try {
      const user = await loginWithEmail(email, password)
      set({ user })
      await get().refreshData()
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'Falha no login' })
      throw e
    } finally {
      set({ loading: false })
    }
  },

  register: async (data) => {
    set({ loading: true, error: null })
    try {
      const user = await registerWithEmail(data)
      set({ user, medications: [], historyLog: [] })
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'Falha no cadastro' })
      throw e
    } finally {
      set({ loading: false })
    }
  },

  loadDemo: async () => {
    set({ loading: true, error: null })
    try {
      try {
        await loginWithEmail(DEMO_AUTH.email, DEMO_AUTH.password)
      } catch {
        await registerWithEmail({
          name: DEMO_AUTH.name,
          email: DEMO_AUTH.email,
          password: DEMO_AUTH.password,
          maxPills: DEMO_AUTH.maxPills,
          reason: DEMO_AUTH.reason,
        })
      }
      const user = get().user || (await loginWithEmail(DEMO_AUTH.email, DEMO_AUTH.password))
      set({ user })
      await get().refreshData()
      if (get().medications.length === 0) {
        for (const t of DEMO_TREATMENTS) {
          await upsertMedicationAndSchedule(user.patientId, t)
        }
        await get().refreshData()
      }
    } catch (e) {
      set({
        error:
          e instanceof Error
            ? e.message
            : 'Falha ao carregar demo (ative Email/Password no Firebase Auth)',
      })
      throw e
    } finally {
      set({ loading: false })
    }
  },

  logout: async () => {
    await logoutAuth()
    set({
      user: null,
      medications: [],
      historyLog: [],
      activeTab: 'agenda',
      isLoginMode: true,
    })
  },

  updateProfile: async (data) => {
    const user = get().user
    if (!user) return
    await updatePatientProfile({
      uid: user.id,
      patientId: user.patientId,
      name: data.name ?? user.name,
      maxPills: data.maxPills ?? user.maxPills,
      reason: data.reason ?? user.reason,
    })
    set({
      user: {
        ...user,
        name: data.name ?? user.name,
        maxPills: data.maxPills ?? user.maxPills,
        reason: data.reason ?? user.reason,
      },
    })
  },

  upsertMedication: async (values, existing = null) => {
    const user = get().user
    if (!user) return
    await upsertMedicationAndSchedule(user.patientId, values, existing)
    await get().refreshData()
  },

  deleteMedication: async (med) => {
    await softDeleteMedication(med)
    await get().refreshData()
  },

  logDose: async (medId, time, status) => {
    const user = get().user
    if (!user) return
    await confirmDoseByMedAndTime(
      user.patientId,
      medId,
      time,
      status === 'taken' ? 'taken' : 'not_taken',
      user.id,
    )
    await get().refreshData()
  },
}))
