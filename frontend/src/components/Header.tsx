import { Clock, LogOut, UserCog } from 'lucide-react'
import { useMedStore } from '../store/useMedStore'

interface HeaderProps {
  onOpenProfile: () => void
}

export function Header({ onOpenProfile }: HeaderProps) {
  const user = useMedStore((s) => s.user)
  const logout = useMedStore((s) => s.logout)

  return (
    <header className="bg-teal-600 text-white shadow-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-white/10 p-2 rounded-lg">
            <Clock className="w-6 h-6 text-teal-100" />
          </div>
          <span className="text-xl font-display font-bold tracking-tight">MedTime</span>
        </div>

        {user && (
          <div className="flex items-center space-x-2 sm:space-x-3">
            <button
              type="button"
              onClick={onOpenProfile}
              className="flex items-center space-x-2 bg-teal-700 hover:bg-teal-800 text-xs sm:text-sm px-3 py-1.5 rounded-lg border border-teal-500/30 transition-colors"
            >
              <UserCog className="w-4 h-4 text-teal-100" />
              <span className="font-medium text-teal-100">{user.name.split(' ')[0]}</span>
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="flex items-center space-x-1 bg-teal-700 hover:bg-teal-800 text-xs sm:text-sm px-3 py-1.5 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
