import { env } from '@/shared/config/env'

export function assetUrl(path: string): string {
  const apiOrigin = new URL(env.apiBaseUrl, window.location.origin).origin
  const url = new URL(path, apiOrigin)
  if (!['http:', 'https:'].includes(url.protocol)) return ''
  return url.href
}
