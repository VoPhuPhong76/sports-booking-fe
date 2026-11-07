import { useEffect, useRef } from 'react'

let navigationVersion = 0
export function navigationStarted() {
  navigationVersion++
}

// Capture once per user action. Even a cancelled navigation revokes a late redirect.
export function useNavigationIntent() {
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  return () => {
    const version = navigationVersion
    return () => mounted.current && navigationVersion === version
  }
}
