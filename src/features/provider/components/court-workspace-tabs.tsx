import { NavLink, Link } from 'react-router'
import {
  CalendarCheck2,
  Clock3,
  ImagePlus,
  MessageSquareText,
  Pencil,
  SlidersHorizontal,
} from 'lucide-react'
import { cx } from '@/shared/components/ui-utils'
import '../provider.css'

export function CourtWorkspaceTabs({
  courtId,
  imageCount,
}: {
  courtId: string
  imageCount?: number
}) {
  return (
    <nav className="provider-nav" aria-label="Điều hướng chi tiết sân">
      <NavLink
        to={`/provider/courts/${courtId}/edit`}
        className={({ isActive }) => cx('provider-nav-link', isActive && 'active')}
      >
        <Pencil size={16} aria-hidden="true" />
        <span>Thông tin sân</span>
      </NavLink>
      <NavLink
        to={`/provider/courts/${courtId}/images`}
        className={({ isActive }) => cx('provider-nav-link', isActive && 'active')}
      >
        <ImagePlus size={16} aria-hidden="true" />
        <span>Hình ảnh sân{typeof imageCount === 'number' ? ` (${imageCount}/10)` : ''}</span>
      </NavLink>
      <NavLink
        to={`/provider/courts/${courtId}/schedule`}
        className={({ isActive }) => cx('provider-nav-link', isActive && 'active')}
      >
        <SlidersHorizontal size={16} aria-hidden="true" />
        <span>Giờ mở cửa & Giá</span>
      </NavLink>
      <Link className="provider-nav-link" to={`/provider/schedule?courtId=${courtId}`}>
        <Clock3 size={16} aria-hidden="true" />
        <span>Lịch theo ngày</span>
      </Link>
      <Link className="provider-nav-link" to={`/provider/reviews?courtId=${courtId}`}>
        <MessageSquareText size={16} aria-hidden="true" />
        <span>Đánh giá</span>
      </Link>
      <Link className="provider-nav-link" to={`/provider/bookings?courtId=${courtId}`}>
        <CalendarCheck2 size={16} aria-hidden="true" />
        <span>Booking của sân</span>
      </Link>
    </nav>
  )
}
