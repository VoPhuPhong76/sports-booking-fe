import { useEffect } from 'react'
import { ScrollRestoration, useLocation, useNavigationType } from 'react-router'
import { env } from '@/shared/config/env'

export function NavigationEffects() {
  const location = useLocation()
  const navigationType = useNavigationType()
  useEffect(() => {
    const main = document.getElementById('main-content')
    const updateTitle = () => {
      const title = main?.querySelector('h1, h2')?.textContent?.trim()
      document.title = title ? `${title} — ${env.appName}` : env.appName
    }
    updateTitle()
    const observer = new MutationObserver(updateTitle)
    if (main) observer.observe(main, { childList: true, subtree: true, characterData: true })
    if (navigationType !== 'POP') {
      const target = location.hash ? document.getElementById(location.hash.slice(1)) : main
      target?.focus({ preventScroll: true })
    }
    return () => observer.disconnect()
  }, [location.pathname, location.hash, navigationType])
  return <ScrollRestoration />
}
