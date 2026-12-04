import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

/** Config web pública do projeto Firebase medtimes */
const firebaseConfig = {
  apiKey: 'AIzaSyApdfRQnq-LqrmBUEQTi3VVz_-JjdGkxpw',
  authDomain: 'medtimes.firebaseapp.com',
  projectId: 'medtimes',
  storageBucket: 'medtimes.firebasestorage.app',
  messagingSenderId: '886365049400',
  appId: '1:886365049400:web:4afb84aa8302d111318ccd',
  measurementId: 'G-YLL74GB9GW',
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
export const db = getFirestore(app)

export const DEFAULT_SELF_PERMISSIONS = {
  view: true,
  manage_medications: true,
  manage_schedules: true,
  view_history: true,
  confirm_doses: true,
  manage_patient: true,
} as const
