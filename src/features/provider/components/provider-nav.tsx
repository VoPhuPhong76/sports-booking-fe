import { NavLink } from 'react-router'
import {
  CalendarCheck2,
  Clock3,
  CreditCard,
  LayoutDashboard,
  MapPin,
  MessageSquareText,
} from 'lucide-react'
import { cx } from '@/shared/components/ui-utils'
import '../provider.css'

const providerNavItems = [
  { to: '/provider', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/provider/courts', label: 'Sân của tôi', icon: MapPin, end: false },
  { to: '/provider/schedule', label: 'Lịch & Khung giờ', icon: Clock3, end: false },
  { to: '/provider/reviews', label: 'Đánh giá', icon: MessageSquareText, end: false },
  { to: '/management/bookings', label: 'Booking', icon: CalendarCheck2, end: false },
  { to: '/management/payments', label: 'Thanh toán', icon: CreditCard, end: false },
]

export function ProviderNav({ className }: { className?: string }) {
  return (
    <nav className={cx('provider-nav', className)} aria-label="Điều hướng kênh chủ sân">
      {providerNavItems.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) => cx('provider-nav-link', isActive && 'active')}
        >
          <Icon size={16} aria-hidden="true" />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}
