import { useEffect, useState } from 'react'
import { AuthPanel } from './components/AuthPanel'
import { Dashboard } from './components/Dashboard'
import { Header } from './components/Header'
import { ProfileModal } from './components/modals/ProfileModal'
import { useMedStore } from './store/useMedStore'

export default function App() {
  const user = useMedStore((s) => s.user)
  const hydrated = useMedStore((s) => s.hydrated)
  const loading = useMedStore((s) => s.loading)
  const initAuthListener = useMedStore((s) => s.initAuthListener)
  const [profileOpen, setProfileOpen] = useState(false)

  useEffect(() => {
    const unsub = initAuthListener()
    return () => unsub()
  }, [initAuthListener])

  return (
    <div className="min-h-screen flex flex-col">
      <Header onOpenProfile={() => setProfileOpen(true)} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex-grow w-full">
        {!hydrated || (loading && !user) ? (
          <div className="text-center text-slate-500 py-16 text-sm">Carregando MedTime…</div>
        ) : user ? (
          <Dashboard onOpenProfile={() => setProfileOpen(true)} />
        ) : (
          <AuthPanel />
        )}
      </main>

      <footer className="text-center text-[11px] text-slate-400 py-4">
        MedTime + Firebase — organiza administração de medicamentos; não substitui orientação médica.
      </footer>

      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  )
}
