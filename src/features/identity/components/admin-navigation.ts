import {
  Users,
  UserPlus,
  ShieldCheck,
  KeyRound,
  CalendarDays,
  CreditCard,
  Star,
  RotateCcw,
  Trophy,
} from 'lucide-react'
export const adminOperationalLinks = [
  {
    icon: Trophy,
    path: '/admin/sports',
    title: 'Quản lý môn thể thao',
    description: 'Thêm môn, thay ảnh và cập nhật trạng thái trong danh mục.',
  },
  {
    icon: RotateCcw,
    path: '/admin/refunds',
    title: 'Hoàn tiền',
    description: 'Tạo, xử lý và ghi nhận hoàn tiền thủ công.',
  },
  {
    icon: CalendarDays,
    path: '/admin/bookings',
    title: 'Booking',
    description: 'Theo dõi lịch đặt sân và xử lý hủy theo quyền quản trị.',
  },
  {
    icon: CreditCard,
    path: '/admin/payments',
    title: 'Thanh toán',
    description: 'Tra cứu giao dịch, trạng thái thanh toán và hoàn tiền.',
  },
  {
    icon: Star,
    path: '/admin/reviews',
    title: 'Đánh giá sân',
    description: 'Kiểm tra nhận xét và quản lý nội dung công khai.',
  },
]
export const adminLinks = [
  {
    icon: Users,
    path: '/admin/users',
    title: 'Người dùng',
    permission: 'USER_READ',
    description: 'Danh sách, thông tin và trạng thái tài khoản.',
  },
  {
    icon: UserPlus,
    path: '/admin/users/new',
    title: 'Tạo người dùng',
    permission: 'USER_CREATE',
    description: 'Cấp tài khoản với các vai trò được lựa chọn.',
  },
  {
    icon: ShieldCheck,
    path: '/admin/roles',
    title: 'Vai trò',
    permission: 'ROLE_READ',
    description: 'Xem và quản lý quyền theo vai trò.',
  },
  {
    icon: KeyRound,
    path: '/admin/permissions',
    title: 'Danh mục quyền',
    permission: 'ROLE_READ',
    description: 'Tra cứu quyền theo nhóm chức năng.',
  },
]
