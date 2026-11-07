import type { AuthSnapshot, TokenResponse } from './types'

const STORAGE_KEY = 'sports-booking.refresh-token'
const listeners = new Set<() => void>()
let accessToken: string | null = null
let revision = 0
let generation = 0

function readStoredRefresh(): string | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

let refreshToken = readStoredRefresh()
let snapshot: AuthSnapshot = {
  status: refreshToken ? 'restoring' : 'anonymous',
  user: null,
}
const serverSnapshot: AuthSnapshot = { status: 'anonymous', user: null }

function emit() {
  listeners.forEach((listener) => listener())
}

function persistRefresh(value: string | null) {
  try {
    if (typeof window === 'undefined') return
    if (value) window.sessionStorage.setItem(STORAGE_KEY, value)
    else window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // The session still works in memory when browser storage is unavailable.
  }
}

export const session = {
  getSnapshot: () => snapshot,
  getServerSnapshot: () => serverSnapshot,
  getAccessToken: () => accessToken,
  getRefreshToken: () => refreshToken,
  getRevision: () => revision,
  getGeneration: () => generation,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  begin(tokens: TokenResponse, expectedRevision: number): boolean {
    if (expectedRevision !== revision) return false
    generation++
    return session.apply(tokens, expectedRevision)
  },
  updateUser(user: TokenResponse['user'], expectedGeneration: number) {
    if (expectedGeneration !== generation || snapshot.user?.id !== user.id) return
    snapshot = { ...snapshot, user }
    emit()
  },
  apply(tokens: TokenResponse, expectedRevision?: number): boolean {
    if (expectedRevision !== undefined && expectedRevision !== revision) return false
    accessToken = tokens.accessToken
    refreshToken = tokens.refreshToken
    persistRefresh(refreshToken)
    revision++
    snapshot = { status: 'authenticated', user: tokens.user }
    emit()
    return true
  },
  clear(expectedRevision?: number) {
    if (expectedRevision !== undefined && expectedRevision !== revision) return
    accessToken = null
    refreshToken = null
    persistRefresh(null)
    revision++
    generation++
    snapshot = { status: 'anonymous', user: null }
    emit()
  },
}
