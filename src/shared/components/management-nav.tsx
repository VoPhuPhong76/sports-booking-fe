import { NavLink } from 'react-router'

export function ManagementNav() {
  return (
    <nav className="management-nav" aria-label="Quản lý đặt sân và thanh toán">
      <NavLink
        className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
        to="/management/bookings"
      >
        Booking
      </NavLink>
      <NavLink
        className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
        to="/management/payments"
      >
        Thanh toán
      </NavLink>
    </nav>
  )
}
