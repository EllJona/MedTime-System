import { Activity, ArrowRight, Lock, Mail, Sparkles, User } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useMedStore } from '../store/useMedStore'

export function AuthPanel() {
  const isLoginMode = useMedStore((s) => s.isLoginMode)
  const setLoginMode = useMedStore((s) => s.setLoginMode)
  const login = useMedStore((s) => s.login)
  const register = useMedStore((s) => s.register)
  const loadDemo = useMedStore((s) => s.loadDemo)
  const loading = useMedStore((s) => s.loading)
  const storeError = useMedStore((s) => s.error)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [maxPills, setMaxPills] = useState(3)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      if (!email.trim() || password.length < 6) {
        setError('E-mail e senha (mín. 6) são obrigatórios.')
        return
      }
      if (isLoginMode) {
        await login(email.trim(), password)
        return
      }
      if (name.trim().length < 2) {
        setError('Informe o nome completo.')
        return
      }
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        maxPills,
        reason: reason.trim(),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha na autenticação')
    }
  }

  return (
    <section className="max-w-xl mx-auto bg-white rounded-2xl shadow-xl border border-slate-100 p-6 sm:p-8">
      <div className="text-center mb-6">
        <div className="inline-flex bg-teal-50 p-3 rounded-full text-teal-600 mb-2">
          <Activity className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-display font-bold text-slate-800">
          {isLoginMode ? 'Entrar no MedTime' : 'Criar Nova Conta'}
        </h2>
        <p className="text-xs text-slate-500 mt-1">Conectado ao Firebase Auth + Firestore</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {!isLoginMode && (
          <div className="space-y-4 border-b border-slate-100 pb-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Nome Completo *</label>
              <div className="relative">
                <User className="w-5 h-5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full pl-10 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
              <label className="block text-xs font-bold text-slate-700">Sensibilidade & Limites</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Max Comprimidos / 60 min
                  </label>
                  <select
                    value={maxPills}
                    onChange={(e) => setMaxPills(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                  >
                    <option value={2}>2 (Sensível)</option>
                    <option value={3}>3 (Moderado)</option>
                    <option value={4}>4 comprimidos</option>
                    <option value={5}>5 (Padrão)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Motivo</label>
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                    placeholder="Opcional"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">E-mail *</label>
          <div className="relative">
            <Mail className="w-5 h-5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full pl-10 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 outline-none"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Senha *</label>
          <div className="relative">
            <Lock className="w-5 h-5 absolute left-3 top-2.5 text-slate-400" />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full pl-10 pr-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 outline-none"
            />
          </div>
        </div>

        {(error || storeError) && (
          <p className="text-sm text-rose-600 bg-rose-50 border border-rose-100 rounded-lg px-3 py-2">
            {error || storeError}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white font-medium py-2.5 rounded-lg shadow text-sm flex justify-center items-center gap-2"
        >
          <span>{loading ? 'Aguarde…' : isLoginMode ? 'Entrar' : 'Concluir Cadastro'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <div className="mt-4">
        <button
          type="button"
          disabled={loading}
          onClick={() => loadDemo().catch(() => undefined)}
          className="w-full border-2 border-dashed border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 font-medium py-2.5 rounded-lg text-sm flex justify-center items-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          Entrar com dados de demonstração (Firebase)
        </button>
      </div>

      <div className="mt-6 text-center text-xs text-slate-500 border-t border-slate-100 pt-4">
        <span>{isLoginMode ? 'Ainda não tem uma conta?' : 'Já possui uma conta?'}</span>
        <button
          type="button"
          onClick={() => setLoginMode(!isLoginMode)}
          className="text-teal-600 font-semibold hover:underline ml-1"
        >
          {isLoginMode ? 'Cadastrar Paciente' : 'Fazer Login'}
        </button>
      </div>
    </section>
  )
}
