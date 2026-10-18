import { ApiError } from '@/shared/api/errors'

/** Signed read grants have their own credentials; never use the app's API client for R2. */
export async function readImage(url: string, signal?: AbortSignal): Promise<Blob> {
  const target = new URL(url)
  if (target.protocol !== 'https:' || !target.hostname.endsWith('.r2.cloudflarestorage.com')) {
    throw new ApiError(502, 'UPLOAD_INVALID_TARGET', 'Địa chỉ xem ảnh chưa hợp lệ.')
  }
  const response = await fetch(url, { signal, credentials: 'omit' })
  if (!response.ok)
    throw new ApiError(response.status, 'IMAGE_READ_FAILED', 'Chưa tải được ảnh. Vui lòng thử lại.')
  return response.blob()
}
