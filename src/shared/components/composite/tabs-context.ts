import { createContext, useContext } from 'react'
import type { ComponentSize, ControlVariant } from '../ui-types'

export type TabsContextValue = {
  baseId: string
  activeValue: string
  setActiveValue: (value: string) => void
  variant: ControlVariant
  size: ComponentSize
}

export const TabsContext = createContext<TabsContextValue | null>(null)

export function useTabsContext() {
  const ctx = useContext(TabsContext)
  if (!ctx) throw new Error('Tab components must be used inside <Tabs>.')
  return ctx
}
