import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { LogOut } from 'lucide-react'
import { logout } from '@/features/auth/api'
import { Button } from './button'
export function LogoutButton({ redirectTo = '/' }: { redirectTo?: string }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)

  async function handleLogout() {
    setLoggingOut(true)
    await queryClient.cancelQueries()
    try {
      await logout()
    } catch {
      // Local session is already cleared even if the server is temporarily unavailable.
    } finally {
      queryClient.clear()
      setLoggingOut(false)
      navigate(redirectTo, { replace: true })
    }
  }

  return (
    <Button
      variant="ghost"
      className="logout-button"
      onClick={() => {
        void handleLogout()
      }}
      busy={loggingOut}
      aria-label="Đăng xuất"
    >
      <LogOut size={18} aria-hidden="true" />
    </Button>
  )
}
