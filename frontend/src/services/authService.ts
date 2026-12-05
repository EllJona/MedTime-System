import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth'
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore'
import { auth, db, DEFAULT_SELF_PERMISSIONS } from '../lib/firebase'
import type { User } from '../types'

function newPatientId(): string {
  return doc(collection(db, 'patients')).id
}

export async function registerWithEmail(input: {
  name: string
  email: string
  password: string
  maxPills: number
  reason?: string
}): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, input.email.trim(), input.password)
  const uid = cred.user.uid
  const patientId = newPatientId()
  const now = serverTimestamp()

  await setDoc(doc(db, 'users', uid), {
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    is_active: true,
    created_at: now,
    updated_at: now,
  })

  await setDoc(doc(db, 'patients', patientId), {
    user_id: uid,
    name: input.name.trim(),
    max_pills_per_60_minutes: input.maxPills,
    health_notes: input.reason?.trim() || null,
    is_active: true,
    created_at: now,
    updated_at: now,
  })

  await setDoc(doc(db, 'patient_users', `${patientId}_${uid}`), {
    patient_id: patientId,
    user_id: uid,
    relationship_type: 'self',
    permissions: { ...DEFAULT_SELF_PERMISSIONS },
    status: 'active',
    created_at: now,
    updated_at: now,
  })

  return {
    id: uid,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    maxPills: input.maxPills,
    reason: input.reason?.trim() || '',
    patientId,
  }
}

export async function loginWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password)
  return loadUserProfile(cred.user.uid)
}

export async function logoutAuth(): Promise<void> {
  await signOut(auth)
}

export async function loadUserProfile(uid: string): Promise<User> {
  const userSnap = await getDoc(doc(db, 'users', uid))
  if (!userSnap.exists()) throw new Error('Perfil de usuário não encontrado no Firestore')
  const u = userSnap.data()

  let links = await getDocs(
    query(
      collection(db, 'patient_users'),
      where('user_id', '==', uid),
      where('status', '==', 'active'),
    ),
  )

  // Repara conta antiga sem vínculo / sem patient.user_id
  if (links.empty) {
    const owned = await getDocs(query(collection(db, 'patients'), where('user_id', '==', uid)))
    let patientId: string
    if (!owned.empty) {
      patientId = owned.docs[0].id
    } else {
      patientId = newPatientId()
      await setDoc(doc(db, 'patients', patientId), {
        user_id: uid,
        name: (u?.name as string) || 'Paciente',
        max_pills_per_60_minutes: 3,
        health_notes: null,
        is_active: true,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      })
    }
    await setDoc(doc(db, 'patient_users', `${patientId}_${uid}`), {
      patient_id: patientId,
      user_id: uid,
      relationship_type: 'self',
      permissions: { ...DEFAULT_SELF_PERMISSIONS },
      status: 'active',
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    })
    links = await getDocs(
      query(
        collection(db, 'patient_users'),
        where('user_id', '==', uid),
        where('status', '==', 'active'),
      ),
    )
  }

  const self =
    links.docs.find((d) => d.data().relationship_type === 'self') || links.docs[0]
  if (!self) throw new Error('Nenhum paciente vinculado a esta conta')

  const patientId = self.data().patient_id as string
  const patientSnap = await getDoc(doc(db, 'patients', patientId))
  if (patientSnap.exists() && patientSnap.data()?.user_id !== uid) {
    await setDoc(doc(db, 'patients', patientId), { user_id: uid, updated_at: serverTimestamp() }, { merge: true })
  }
  const patient = (await getDoc(doc(db, 'patients', patientId))).data()

  return {
    id: uid,
    name: (u?.name as string) || 'Usuário',
    email: (u?.email as string) || '',
    maxPills: Number(patient?.max_pills_per_60_minutes ?? 3),
    reason: (patient?.health_notes as string) || '',
    patientId,
  }
}

export function watchAuth(callback: (user: FirebaseUser | null) => void) {
  return onAuthStateChanged(auth, callback)
}
