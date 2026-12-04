import { Cpu } from 'lucide-react'
import { useState } from 'react'
import { registerDevice } from '../../services/deviceService'
import { useMedStore } from '../../store/useMedStore'

interface RegisterDeviceModalProps {
  open: boolean
  onClose: () => void
}

export function RegisterDeviceModal({ open, onClose }: RegisterDeviceModalProps) {
  const user = useMedStore((s) => s.user)
  const [deviceId, setDeviceId] = useState('box-001')
  const [secret, setSecret] = useState('medtime-demo-secret')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!open || !user) return null

  async function handleRegister() {
    setBusy(true)
    setError(null)
    setMsg(null)
    try {
      await registerDevice({
        patientId: user!.patientId,
        deviceIdentifier: deviceId.trim(),
        deviceSecret: secret,
        firmwareInfo: 'esp8266+mega2560-1wheel',
      })
      setMsg(`Caixa "${deviceId}" registrada. Use o mesmo ID/secret no secrets.h do ESP.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao registrar')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Cpu className="w-5 h-5 text-teal-700" />
          <h3 className="text-lg font-display font-bold text-slate-800">Registrar caixa</h3>
        </div>
        <p className="text-sm text-slate-600">
          Vincule a Mega+WiFi a este paciente. Os valores devem ser iguais aos do{' '}
          <code className="text-xs bg-slate-100 px-1 rounded">secrets.h</code> do ESP.
        </p>
        <label className="block text-xs font-medium text-slate-600">
          Device ID
          <input
            value={deviceId}
            onChange={(e) => setDeviceId(e.target.value)}
            className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs font-medium text-slate-600">
          Secret
          <input
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            className="mt-1 w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
          />
        </label>
        {msg && <p className="text-xs text-emerald-700">{msg}</p>}
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex gap-2 justify-end">
          <button type="button" onClick={onClose} className="px-3 py-2 text-sm text-slate-600">
            Fechar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRegister()}
            className="bg-teal-600 hover:bg-teal-700 text-white text-sm px-4 py-2 rounded-lg disabled:opacity-50"
          >
            Registrar
          </button>
        </div>
      </div>
    </div>
  )
}
