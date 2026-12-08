import { useSyncExternalStore } from 'react'
import {
  addToast,
  clearToasts,
  dismissToast,
  getToastsSnapshot,
  subscribeToasts,
  toast,
} from './toast-store'

export function useToast() {
  const toasts = useSyncExternalStore(subscribeToasts, getToastsSnapshot, getToastsSnapshot)
  return {
    toasts,
    toast,
    show: addToast,
    dismiss: dismissToast,
    clear: clearToasts,
  }
}
