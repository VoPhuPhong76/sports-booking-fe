import { ApiError } from '@/shared/api/errors'
import { storageUrl } from './storage-url'

/** Signed read grants have their own credentials; never use the app's API client for R2. */
export async function readImage(url: string, signal?: AbortSignal): Promise<Blob> {
  storageUrl(url)
  const response = await fetch(url, { signal, credentials: 'omit' })
  if (!response.ok)
    throw new ApiError(response.status, 'IMAGE_READ_FAILED', 'Chưa tải được ảnh. Vui lòng thử lại.')
  return response.blob()
}
