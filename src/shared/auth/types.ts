import { z } from 'zod'

export const userSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  fullName: z.string(),
  phone: z.string().nullable(),
  status: z.string(),
  version: z.number().int().nonnegative().optional(),
  roles: z.array(z.string()),
  permissions: z.array(z.string()),
})

export const tokenResponseSchema = z.object({
  accessToken: z
    .string()
    .min(1)
    .refine((value) => value !== '__memory__'),
  refreshToken: z
    .string()
    .min(1)
    .refine((value) => value !== '__cookie__'),
  tokenType: z.literal('Bearer'),
  expiresIn: z.number().positive(),
  user: userSchema,
})

export type User = z.infer<typeof userSchema>
export type TokenResponse = z.infer<typeof tokenResponseSchema>
export type AuthStatus = 'restoring' | 'restore-unavailable' | 'authenticated' | 'anonymous'
export interface AuthSnapshot {
  restoreError?: unknown
  status: AuthStatus
  user: User | null
}
