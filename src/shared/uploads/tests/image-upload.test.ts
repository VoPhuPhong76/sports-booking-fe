import { session } from '@/shared/auth/session'
import { env } from '@/shared/config/env'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImageUploadTask, putImage, validateImage, type UploadTicket } from '../image-upload'

class FakeXhr {
  static instances: FakeXhr[] = []
  headers: Record<string, string> = {}
  method = ''
  url = ''
  status = 200
  timeout = 0
  withCredentials = true
  aborted = false
  body?: File
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  ontimeout: (() => void) | null = null
  onabort: (() => void) | null = null
  upload: {
    onprogress:
      ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null
  } = { onprogress: null }
  constructor() {
    FakeXhr.instances.push(this)
  }
  open(method: string, url: string) {
    this.method = method
    this.url = url
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name.toLowerCase()] = value
  }
  abort() {
    this.aborted = true
    this.onabort?.()
  }
  send(file: File) {
    this.body = file
    queueMicrotask(() => {
      if (this.aborted) return
      this.upload.onprogress?.({ lengthComputable: true, loaded: file.size, total: file.size })
      this.onload?.()
    })
  }
}
const file = () => new File(['png-bytes'], 'court.png', { type: 'image/png' })
const scope = { purpose: 'COURT_IMAGE', resourceId: 'court-id' }
const ticket = (): UploadTicket => ({
  uploadId: 'upload-id',
  uploadUrl: 'https://account.r2.cloudflarestorage.com/bucket/staging/id?signature=test',
  method: 'PUT',
  headers: { 'content-type': 'image/png', 'x-amz-meta-upload-id': 'upload-id' },
  expiresAt: new Date(Date.now() + 300_000).toISOString(),
})
const verified = { uploadId: 'upload-id', contentType: 'image/png', sizeBytes: 9, status: 'READY' }
const envelope = (data: unknown) => Response.json({ code: 'SUCCESS', data })
beforeEach(() => {
  session.apply({
    accessToken: 'upload-access',
    refreshToken: 'upload-refresh',
    tokenType: 'Bearer',
    expiresIn: 900,
    user: {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'provider@example.test',
      fullName: 'Provider',
      phone: null,
      status: 'ACTIVE',
      roles: ['PROVIDER'],
      permissions: [],
    },
  })
  FakeXhr.instances = []
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
})
afterEach(() => {
  vi.unstubAllGlobals()
  session.clear()
})

describe('shared direct image upload', () => {
  it('rejects unsupported or oversized files before requesting an upload grant', () => {
    expect(() => validateImage(new File(['text'], 'bad.png', { type: 'text/plain' }))).toThrow()
    expect(() => validateImage(new File([], 'empty.png', { type: 'image/png' }))).toThrow()
    expect(() =>
      validateImage(new File([new Uint8Array(5242881)], 'big.png', { type: 'image/png' })),
    ).toThrow()
  })
  it('sends bytes directly to R2 without forwarding bearer or cookies', async () => {
    const grant = ticket()
    grant.headers.Authorization = 'Bearer must-never-leave-app'
    grant.headers.Cookie = 'private=value'
    const progress = vi.fn()
    const png = file()
    await putImage(grant, png, new AbortController().signal, progress)
    const request = FakeXhr.instances[0]
    expect(request.method).toBe('PUT')
    expect(request.url).toBe(grant.uploadUrl)
    expect(request.body).toBe(png)
    expect(request.withCredentials).toBe(false)
    expect(request.headers).toEqual({
      'content-type': 'image/png',
      'x-amz-meta-upload-id': 'upload-id',
    })
    expect(progress).toHaveBeenCalledWith(100)
  })
  it('does not send bytes to an unexpected URL', async () => {
    await expect(
      putImage(
        { ...ticket(), uploadUrl: 'https://unexpected.example/file' },
        file(),
        new AbortController().signal,
        vi.fn(),
      ),
    ).rejects.toMatchObject({ code: 'UPLOAD_INVALID_TARGET' })
    expect(FakeXhr.instances).toHaveLength(0)
  })
  it('retries verification after a network/server error without repeating the upload', async () => {
    let completionCalls = 0
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('/uploads')) return envelope(ticket())
      if (++completionCalls === 1)
        return Response.json({ code: 'UPLOAD_UNAVAILABLE', message: 'Retry' }, { status: 503 })
      return envelope(verified)
    })
    vi.stubGlobal('fetch', fetcher)
    const task = new ImageUploadTask(file(), scope)
    await expect(task.run(new AbortController().signal, vi.fn())).rejects.toMatchObject({
      status: 503,
    })
    expect(await task.run(new AbortController().signal, vi.fn())).toEqual(verified)
    expect(FakeXhr.instances).toHaveLength(1)
    expect(fetcher.mock.calls.filter(([url]) => url.endsWith('/uploads'))).toHaveLength(1)
    // Attachment retry receives the same verified ID, without a second R2 or complete call.
    expect(await task.run(new AbortController().signal, vi.fn())).toEqual(verified)
    expect(completionCalls).toBe(2)
  })
  it('supports aborting the direct PUT', async () => {
    const controller = new AbortController()
    const result = putImage(ticket(), file(), controller.signal, vi.fn())
    controller.abort()
    await expect(result).rejects.toMatchObject({ name: 'AbortError' })
    expect(FakeXhr.instances[0].aborted).toBe(true)
  })
  it('cancels the pending upload using only its server-issued ID', async () => {
    const fetcher = vi.fn(async (url: string, options: RequestInit) => {
      if (options.method === 'DELETE') return new Response(null, { status: 204 })
      return envelope(url.endsWith('/uploads') ? ticket() : verified)
    })
    vi.stubGlobal('fetch', fetcher)
    const task = new ImageUploadTask(file(), scope)
    await task.run(new AbortController().signal, vi.fn())
    await task.cancel()
    expect(fetcher.mock.calls.at(-1)?.[0]).toBe(env.apiBaseUrl + '/uploads/upload-id')
    expect(fetcher.mock.calls.at(-1)?.[1].method).toBe('DELETE')
  })
})
