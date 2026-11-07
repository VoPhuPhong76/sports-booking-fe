export const adminLinks = [
  {
    path: '/admin/users',
    title: 'Người dùng',
    permission: 'USER_READ',
    description: 'Danh sách, thông tin và trạng thái tài khoản.',
  },
  {
    path: '/admin/users/new',
    title: 'Tạo người dùng',
    permission: 'USER_CREATE',
    description: 'Cấp tài khoản với các vai trò được lựa chọn.',
  },
  {
    path: '/admin/roles',
    title: 'Vai trò',
    permission: 'ROLE_READ',
    description: 'Xem và quản lý quyền theo vai trò.',
  },
  {
    path: '/admin/permissions',
    title: 'Danh mục quyền',
    permission: 'ROLE_READ',
    description: 'Tra cứu quyền theo nhóm chức năng.',
  },
]
