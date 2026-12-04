import { UserCog, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useMedStore } from '../../store/useMedStore'

interface ProfileModalProps {
  open: boolean
  onClose: () => void
}

export function ProfileModal({ open, onClose }: ProfileModalProps) {
  const user = useMedStore((s) => s.user)
  const updateProfile = useMedStore((s) => s.updateProfile)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [maxPills, setMaxPills] = useState(5)
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (!open || !user) return
    setName(user.name)
    setEmail(user.email)
    setMaxPills(user.maxPills)
    setReason(user.reason || '')
  }, [open, user])

  if (!open || !user) return null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    await updateProfile({ name, maxPills, reason })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="bg-slate-800 px-5 py-4 flex justify-between items-center">
          <h3 className="text-white font-bold flex items-center gap-2">
            <UserCog className="w-5 h-5" /> Meu Perfil
          </h3>
          <button type="button" onClick={onClose} className="text-slate-300 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Nome Completo</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">E-mail</label>
            <input
              type="email"
              required
              value={email}
              disabled
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 text-slate-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Limite (Comp/Hora)</label>
              <select
                value={maxPills}
                onChange={(e) => setMaxPills(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-teal-500 outline-none"
              >
                <option value={2}>2 (Sensível)</option>
                <option value={3}>3 (Moderado)</option>
                <option value={4}>4 comprimidos</option>
                <option value={5}>5 (Padrão)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Motivo / Condição</label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 outline-none"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-slate-800 hover:bg-slate-900 rounded-lg shadow"
            >
              Salvar Alterações
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
