import type { ComponentSize } from '../ui-types'

export type ToastVariant = 'primary' | 'secondary' | 'outline' | 'success' | 'warning' | 'error'

export type ToastRecord = {
  id: string
  title: string
  description?: string
  variant: ToastVariant
  size: ComponentSize
  duration: number
  loading?: boolean
}

export type ToastInput = {
  id?: string
  title: string
  description?: string
  variant?: ToastVariant
  size?: ComponentSize
  duration?: number
  loading?: boolean
}

type Listener = (items: ToastRecord[]) => void

let sequence = 0
let items: ToastRecord[] = []
const listeners = new Set<Listener>()
const timers = new Map<string, ReturnType<typeof setTimeout>>()

function notify() {
  for (const listener of listeners) listener(items)
}

function scheduleDismiss(record: ToastRecord) {
  const existing = timers.get(record.id)
  if (existing) clearTimeout(existing)
  if (record.loading || record.duration <= 0) return
  timers.set(
    record.id,
    setTimeout(() => {
      dismissToast(record.id)
    }, record.duration),
  )
}

export function addToast(input: ToastInput): string {
  const id = input.id ?? `ds-toast-${++sequence}`
  const record: ToastRecord = {
    id,
    title: input.title,
    description: input.description,
    variant: input.variant ?? 'primary',
    size: input.size ?? 'md',
    duration: input.duration ?? (input.loading ? 0 : 4500),
    loading: input.loading,
  }
  const exists = items.some((item) => item.id === id)
  items = exists
    ? items.map((item) => (item.id === id ? record : item))
    : [...items.slice(-4), record]
  scheduleDismiss(record)
  notify()
  return id
}

export function dismissToast(id: string) {
  const timer = timers.get(id)
  if (timer) {
    clearTimeout(timer)
    timers.delete(id)
  }
  items = items.filter((item) => item.id !== id)
  notify()
}

export function clearToasts() {
  for (const timer of timers.values()) clearTimeout(timer)
  timers.clear()
  items = []
  notify()
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getToastsSnapshot(): ToastRecord[] {
  return items
}

export const toast = {
  show: (input: ToastInput) => addToast(input),
  success: (title: string, description?: string) =>
    addToast({ title, description, variant: 'success' }),
  error: (title: string, description?: string) =>
    addToast({ title, description, variant: 'error' }),
  warning: (title: string, description?: string) =>
    addToast({ title, description, variant: 'warning' }),
  info: (title: string, description?: string) =>
    addToast({ title, description, variant: 'secondary' }),
  loading: (title: string, description?: string) =>
    addToast({ title, description, variant: 'outline', loading: true, duration: 0 }),
  dismiss: dismissToast,
  clear: clearToasts,
}
