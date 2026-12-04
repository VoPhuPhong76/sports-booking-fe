import { ApiError } from '@/shared/api/errors'

export function storageUrl(value: string): URL {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new ApiError(502, 'UPLOAD_INVALID_TARGET', 'Địa chỉ lưu ảnh chưa hợp lệ.')
  }
  const trusted =
    url.hostname.endsWith('.r2.cloudflarestorage.com') ||
    /(^|\.)s3([.-][a-z0-9-]+)?\.amazonaws\.com(\.cn)?$/.test(url.hostname)
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || !trusted)
    throw new ApiError(502, 'UPLOAD_INVALID_TARGET', 'Địa chỉ lưu ảnh chưa hợp lệ.')
  return url
}
