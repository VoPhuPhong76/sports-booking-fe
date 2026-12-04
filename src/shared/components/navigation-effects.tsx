import { useEffect, useRef } from 'react'
import { ScrollRestoration, useLocation, useNavigationType } from 'react-router'
import { env } from '@/shared/config/env'

export function NavigationEffects() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const focusDestination = location.pathname + location.hash
  const previousDestination = useRef(focusDestination)
  useEffect(() => {
    const main = document.getElementById('main-content')
    const updateTitle = () => {
      const title = main?.querySelector('h1, h2')?.textContent?.trim()
      document.title = title ? `${title} — ${env.appName}` : env.appName
    }
    updateTitle()
    const observer = new MutationObserver(updateTitle)
    if (main) observer.observe(main, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [location.pathname])
  useEffect(() => {
    if (previousDestination.current === focusDestination) return
    previousDestination.current = focusDestination
    if (navigationType !== 'POP') {
      const main = document.getElementById('main-content')
      const target = location.hash ? document.getElementById(location.hash.slice(1)) : main
      target?.focus({ preventScroll: true })
    }
  }, [focusDestination, location.hash, navigationType])
  return <ScrollRestoration />
}
