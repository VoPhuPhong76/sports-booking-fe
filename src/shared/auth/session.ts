import { z } from 'zod'
import { tokenResponseSchema, type AuthSnapshot, type TokenResponse } from './types'

const STORAGE_KEY = 'sports-booking.auth-session'
const LEGACY_KEY = 'sports-booking.refresh-token'
const storedSessionSchema = tokenResponseSchema.extend({ accessExpiresAt: z.number().optional() })
const listeners = new Set<() => void>()
let accessToken: string | null = null
let revision = 0
let storedValue: string | null = null

function readStorage() {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return storedValue
  }
}
function parseTokens(value: string | null) {
  try {
    const result = storedSessionSchema.safeParse(JSON.parse(value || 'null'))
    return result.success ? result.data : null
  } catch {
    return null
  }
}
storedValue = readStorage()
function storedSessionId(value: string | null): string {
  try {
    return JSON.parse(value || 'null')?.sessionId || ''
  } catch {
    return ''
  }
}
let sessionId = storedSessionId(storedValue)
const storedTokens = parseTokens(storedValue)
let refreshToken = storedTokens?.refreshToken || null
// Migrate old tabs only before shared storage has been initialized. A logout
// tombstone prevents an old sessionStorage copy from resurrecting a session.
try {
  if (storedValue === null) refreshToken = window.sessionStorage.getItem(LEGACY_KEY)
} catch {
  /* Storage may be unavailable. */
}
let snapshot: AuthSnapshot = { status: refreshToken ? 'restoring' : 'anonymous', user: null }
// Reuse a live JSON access token instead of rotating the shared refresh token on tab startup.
if (
  storedTokens &&
  storedTokens.refreshToken !== '__cookie__' &&
  storedTokens.accessExpiresAt !== undefined &&
  storedTokens.accessExpiresAt > Date.now()
) {
  accessToken = storedTokens.accessToken
  snapshot = { status: 'authenticated', user: storedTokens.user }
}
const serverSnapshot: AuthSnapshot = { status: 'anonymous', user: null }
function emit() {
  listeners.forEach((listener) => listener())
}
function persist(tokens: TokenResponse | null) {
  const next = JSON.stringify(
    tokens?.refreshToken === '__cookie__'
      ? { ...tokens, accessToken: '__memory__', cookieVersion: crypto.randomUUID(), sessionId }
      : tokens
        ? { ...tokens, sessionId, accessExpiresAt: Date.now() + tokens.expiresIn * 1_000 }
        : null,
  )
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
    storedValue = next
    window.sessionStorage.removeItem(LEGACY_KEY)
  } catch {
    // Ignore the unchanged persisted snapshot, not the newer in-memory session.
    // A later successful write or a genuinely different tab value can recover storage.
    storedValue = readStorage()
    if (!tokens) {
      try {
        window.localStorage.removeItem(STORAGE_KEY)
        storedValue = null
      } catch {
        /* Memory remains signed out. */
      }
      try {
        window.sessionStorage.removeItem(LEGACY_KEY)
      } catch {
        /* Storage unavailable. */
      }
    }
  }
}
function sync() {
  const value = readStorage()
  if (value === storedValue) return
  storedValue = value
  const tokens = parseTokens(value)
  const nextSessionId = storedSessionId(value)
  const cookie = tokens?.refreshToken === '__cookie__'
  accessToken = cookie
    ? sessionId === nextSessionId && snapshot.user?.id === tokens.user.id
      ? accessToken
      : null
    : tokens?.accessToken || null
  sessionId = nextSessionId
  refreshToken = tokens?.refreshToken || null
  snapshot = tokens
    ? accessToken
      ? { status: 'authenticated', user: tokens.user }
      : { status: 'restoring', user: null }
    : { status: 'anonymous', user: null }
  revision++
  emit()
}
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (
      event.storageArea === window.localStorage &&
      (event.key === STORAGE_KEY || event.key === null)
    )
      sync()
  })
  window.addEventListener('pageshow', sync)
}
export const session = {
  sync,
  getSnapshot: () => snapshot,
  getServerSnapshot: () => serverSnapshot,
  getAccessToken: () => accessToken,
  getRefreshToken: () => refreshToken,
  getRefreshFingerprint: () => {
    if (refreshToken !== '__cookie__') return refreshToken || ''
    try {
      return '__cookie__:' + JSON.parse(storedValue || '{}').cookieVersion
    } catch {
      return '__cookie__'
    }
  },
  getRevision: () => revision,
  getSessionId: () => sessionId,
  setRestoreStatus(
    status: 'restoring' | 'restore-unavailable',
    expectedRevision: number,
    error?: unknown,
  ) {
    if (
      revision !== expectedRevision ||
      !refreshToken ||
      snapshot.user ||
      snapshot.status === status
    )
      return
    snapshot = { status, user: null, restoreError: error }
    emit()
  },
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  updateUser(user: TokenResponse['user'], expectedSessionId: string) {
    sync()
    if (expectedSessionId !== sessionId || snapshot.user?.id !== user.id) return
    snapshot = { ...snapshot, user }
    emit()
  },
  apply(tokens: TokenResponse, expectedRevision?: number, newSession = false): boolean {
    sync()
    if (expectedRevision !== undefined && expectedRevision !== revision) return false
    if (newSession || !sessionId || (snapshot.user && snapshot.user.id !== tokens.user.id))
      sessionId = crypto.randomUUID()
    accessToken = tokens.accessToken
    refreshToken = tokens.refreshToken
    persist(tokens)
    revision++
    snapshot = { status: 'authenticated', user: tokens.user }
    emit()
    return true
  },
  clear(expectedRevision?: number) {
    sync()
    if (expectedRevision !== undefined && expectedRevision !== revision) return
    accessToken = null
    refreshToken = null
    sessionId = ''
    persist(null)
    revision++
    snapshot = { status: 'anonymous', user: null }
    emit()
  },
}
