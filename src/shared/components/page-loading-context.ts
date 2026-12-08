import { createContext } from 'react'

export const PageLoadingContext = createContext<(() => () => void) | null>(null)
