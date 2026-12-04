import { NavLink } from 'react-router'
import { useWorkspace } from '@/shared/hooks/use-workspace'

export function ManagementNav() {
  const workspace = useWorkspace()
  return (
    <nav className="management-nav" aria-label="Quản lý đặt sân và thanh toán">
      <NavLink
        className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
        to={workspace.management + '/bookings'}
      >
        Booking
      </NavLink>
      <NavLink
        className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
        to={workspace.management + '/payments'}
      >
        Thanh toán
      </NavLink>
    </nav>
  )
}
