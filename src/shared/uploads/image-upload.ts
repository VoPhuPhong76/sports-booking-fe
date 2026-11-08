import { apiRequest } from '@/shared/api/client'
import { ApiError } from '@/shared/api/errors'
import { session } from '@/shared/auth/session'
import { requireCurrentUser } from '@/shared/auth/require-user'
import { z } from 'zod'
import { parseResponse, instantSchema } from '@/shared/api/schema'

const ticketSchema = z.object({
  uploadId: z.string().min(1),
  uploadUrl: z.url(),
  method: z.literal('PUT'),
  headers: z.record(z.string(), z.string()),
  expiresAt: instantSchema,
})
const verifiedSchema = z.object({
  uploadId: z.string().min(1),
  contentType: z.enum(['image/png', 'image/jpeg']),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(5 * 1024 * 1024),
  status: z.enum(['READY', 'ATTACHED']),
})

export interface UploadScope {
  purpose: string
  resourceId: string
}
export interface UploadTicket {
  uploadId: string
  uploadUrl: string
  method: 'PUT'
  headers: Record<string, string>
  expiresAt: string
}
export interface VerifiedImage {
  uploadId: string
  contentType: string
  sizeBytes: number
  status: 'READY' | 'ATTACHED'
}
export type UploadProgress = { stage: 'preparing' | 'uploading' | 'verifying'; percent: number }

export function validateImage(file: File) {
  if (!['image/png', 'image/jpeg'].includes(file.type) || !file.size) {
    throw new ApiError(400, 'UPLOAD_INVALID', 'Chọn ảnh PNG hoặc JPEG hợp lệ.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new ApiError(413, 'UPLOAD_TOO_LARGE', 'Ảnh tối đa 5 MiB.')
  }
}

/** Uses the R2 grant only; never forwards the app JWT or browser cookies to storage. */
export function putImage(
  ticket: UploadTicket,
  file: File,
  signal: AbortSignal,
  onProgress: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = new URL(ticket.uploadUrl)
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.r2.cloudflarestorage.com')) {
      reject(new ApiError(502, 'UPLOAD_INVALID_TARGET', 'Địa chỉ tải ảnh chưa hợp lệ.'))
      return
    }
    if (signal.aborted) {
      reject(new DOMException('Upload cancelled', 'AbortError'))
      return
    }
    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()
    const finish = (error?: Error) => {
      signal.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve()
    }
    xhr.open('PUT', ticket.uploadUrl)
    xhr.withCredentials = false
    xhr.timeout = 90_000
    for (const [name, value] of Object.entries(ticket.headers)) {
      // Content-Length is set by the browser, Host by the transport.
      if (['authorization', 'cookie', 'host', 'content-length'].includes(name.toLowerCase()))
        continue
      xhr.setRequestHeader(name, value)
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) finish()
      else
        finish(
          new ApiError(
            xhr.status,
            'UPLOAD_PUT_FAILED',
            'Chưa tải ảnh lên được. Kiểm tra kết nối hoặc chọn lại ảnh nếu quyền upload hết hạn.',
          ),
        )
    }
    xhr.onerror = () =>
      finish(
        new ApiError(
          0,
          'UPLOAD_NETWORK',
          'Không kết nối được nơi lưu ảnh. Kiểm tra mạng và cấu hình CORS.',
        ),
      )
    xhr.ontimeout = () =>
      finish(new ApiError(0, 'UPLOAD_TIMEOUT', 'Tải ảnh quá thời gian chờ. Vui lòng thử lại.'))
    xhr.onabort = () => finish(new DOMException('Upload cancelled', 'AbortError'))
    signal.addEventListener('abort', abort, { once: true })
    xhr.send(file)
  })
}

/** A retry resumes verification/attachment without unnecessarily uploading the file again. */
export class ImageUploadTask {
  private readonly userId = session.getSnapshot().user?.id
  private readonly sessionId = session.getSessionId()
  private requireOwner() {
    requireCurrentUser(this.userId)
    if (session.getSessionId() !== this.sessionId)
      throw new ApiError(401, 'SESSION_CHANGED', 'Phiên đăng nhập đã thay đổi.')
  }
  private ticket?: UploadTicket
  private uploaded = false
  private verified?: VerifiedImage
  private readonly file: File
  private readonly scope: UploadScope
  constructor(file: File, scope: UploadScope) {
    validateImage(file)
    this.file = file
    this.scope = scope
  }

  async run(
    signal: AbortSignal,
    onProgress: (progress: UploadProgress) => void,
  ): Promise<VerifiedImage> {
    this.requireOwner()
    signal.throwIfAborted()
    if (this.verified) return this.verified
    if (!this.ticket) {
      onProgress({ stage: 'preparing', percent: 0 })
      this.ticket = parseResponse(
        ticketSchema,
        await apiRequest<unknown>('/uploads', {
          method: 'POST',
          json: {
            ...this.scope,
            fileName: this.file.name,
            contentType: this.file.type,
            sizeBytes: this.file.size,
          },
          signal,
        }),
      )
    }
    if (!this.uploaded) {
      if (Date.parse(this.ticket.expiresAt) <= Date.now()) {
        throw new ApiError(409, 'UPLOAD_EXPIRED', 'Quyền upload đã hết hạn. Vui lòng chọn lại ảnh.')
      }
      onProgress({ stage: 'uploading', percent: 0 })
      await putImage(this.ticket, this.file, signal, (percent) =>
        onProgress({ stage: 'uploading', percent }),
      )
      this.uploaded = true
    }
    onProgress({ stage: 'verifying', percent: 100 })
    this.requireOwner()
    this.verified = parseResponse(
      verifiedSchema,
      await apiRequest<unknown>('/uploads/' + this.ticket.uploadId + '/complete', {
        method: 'POST',
        signal,
      }),
    )
    return this.verified
  }

  async cancel(): Promise<void> {
    if (!this.ticket) return
    this.requireOwner()
    await apiRequest('/uploads/' + this.ticket.uploadId, { method: 'DELETE' })
  }
}
