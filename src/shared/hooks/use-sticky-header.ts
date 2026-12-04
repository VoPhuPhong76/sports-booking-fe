import { useEffect, useRef } from 'react'

export function useStickyHeader(enabled = true) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!enabled) return
    const header = ref.current
    if (!header) return
    const root = document.documentElement
    const update = () =>
      root.style.setProperty('--sticky-header-height', `${header.getBoundingClientRect().height}px`)
    update()
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(update)
    observer?.observe(header)
    return () => {
      observer?.disconnect()
      root.style.removeProperty('--sticky-header-height')
    }
  }, [enabled])
  return ref
}
