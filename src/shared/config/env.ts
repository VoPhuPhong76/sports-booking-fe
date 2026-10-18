import { z } from 'zod'

const apiBaseSchema = z
  .string()
  .min(1)
  .refine((value) => {
    if (value.startsWith('/') && !value.startsWith('//')) {
      return !value.includes('?') && !value.includes('#')
    }
    try {
      const url = new URL(value)
      return (
        ['http:', 'https:'].includes(url.protocol) &&
        !url.search &&
        !url.hash &&
        !url.username &&
        !url.password
      )
    } catch {
      return false
    }
  }, 'VITE_API_BASE_URL phải là đường dẫn cùng origin hoặc URL HTTP/HTTPS hợp lệ.')

export const env = {
  appName: z
    .string()
    .min(1)
    .parse(import.meta.env.VITE_APP_NAME || 'Sân Việt'),
  apiBaseUrl: apiBaseSchema
    .parse(import.meta.env.VITE_API_BASE_URL || '/api/v1')
    .replace(/\/$/, ''),
}
