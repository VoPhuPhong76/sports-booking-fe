import { z } from 'zod'
import { userSchema } from '@/shared/auth/types'

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(255)
  .pipe(z.email('Email chưa đúng định dạng.'))
export const passwordSchema = z
  .string()
  .regex(
    /^(?=.*[A-Za-z])(?=.*\d).{8,36}$/,
    'Mật khẩu cần 8–36 ký tự, gồm ít nhất một chữ và một số.',
  )
export const otpSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Mã xác nhận cần đúng 6 chữ số.')
export const fullNameSchema = z
  .string()
  .trim()
  .min(1, 'Bạn chưa nhập họ tên.')
  .max(100, 'Họ tên tối đa 100 ký tự.')
export const phoneSchema = z
  .string()
  .trim()
  .max(15, 'Số điện thoại tối đa 15 ký tự.')
  .regex(/^[0-9+\-\s]*$/, 'Số điện thoại chỉ gồm số, dấu +, dấu - và khoảng trắng.')
export const emailFormSchema = z.object({ email: emailSchema })
export const profileSchema = z.object({ fullName: fullNameSchema, phone: phoneSchema })
export const registerSchema = z
  .object({
    email: emailSchema,
    fullName: fullNameSchema,
    phone: phoneSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Mật khẩu xác nhận chưa khớp.',
    path: ['confirmPassword'],
  })
export const newPasswordSchema = z
  .object({ otp: otpSchema, newPassword: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'Mật khẩu xác nhận chưa khớp.',
    path: ['confirmPassword'],
  })
export const resetPasswordSchema = z
  .object({
    email: emailSchema,
    otp: otpSchema,
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'Mật khẩu xác nhận chưa khớp.',
    path: ['confirmPassword'],
  })
export const currentPasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Bạn chưa nhập mật khẩu hiện tại.'),
})
export const versionSchema = z.number().int().nonnegative()
export const editableUserSchema = userSchema.extend({ version: versionSchema })
export type EditableUser = z.infer<typeof editableUserSchema>
// PostgreSQL accepts the UUID-shaped IDs used by the backend's Identity seed migration.
const rbacIdSchema = z.guid()
export const roleSchema = z.object({
  id: rbacIdSchema,
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  version: versionSchema,
  permissionCodes: z.array(z.string()),
})
export type Role = z.infer<typeof roleSchema>
export const permissionSchema = z.object({
  id: rbacIdSchema,
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  module: z.string(),
})
export type Permission = z.infer<typeof permissionSchema>
export const userPageSchema = z.object({
  items: z.array(editableUserSchema),
  pagination: z.object({
    page: z.number().int().nonnegative(),
    size: z.number().int().positive(),
    totalElements: z.number().nonnegative(),
    totalPages: z.number().nonnegative(),
    hasNext: z.boolean(),
    hasPrevious: z.boolean(),
  }),
})
