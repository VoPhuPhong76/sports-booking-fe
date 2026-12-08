import { createContext, useContext, type RefObject } from 'react'
import type { ComponentSize, ControlVariant } from '../ui-types'

export type DropdownMenuContextValue = {
  open: boolean
  setOpen: (next: boolean) => void
  menuId: string
  triggerRef: RefObject<HTMLButtonElement | null>
  variant: ControlVariant
  size: ComponentSize
}

export const DropdownMenuContext = createContext<DropdownMenuContextValue | null>(null)

export function useDropdownMenuContext() {
  const ctx = useContext(DropdownMenuContext)
  if (!ctx) throw new Error('DropdownMenu subcomponents must be used inside <DropdownMenu>.')
  return ctx
}
