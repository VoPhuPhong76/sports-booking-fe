import {
  useId,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { LoaderCircle } from 'lucide-react'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'
import { TabsContext, useTabsContext } from './tabs-context'
import { SkeletonGroup } from './skeleton'

export type TabsProps = Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> & {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  variant?: ControlVariant
  size?: ComponentSize
  children: ReactNode
}

export function Tabs({
  value,
  defaultValue = '',
  onValueChange,
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}: TabsProps) {
  const baseId = useId()
  const [internalValue, setInternalValue] = useState(defaultValue)
  const activeValue = value !== undefined ? value : internalValue

  function setActiveValue(next: string) {
    if (value === undefined) setInternalValue(next)
    onValueChange?.(next)
  }

  return (
    <TabsContext.Provider value={{ baseId, activeValue, setActiveValue, variant, size }}>
      <div {...props} className={cx('ds-tabs', className)}>
        {children}
      </div>
    </TabsContext.Provider>
  )
}

export type TabListProps = HTMLAttributes<HTMLDivElement> & {
  label?: string
}

export function TabList({ label, className, children, onKeyDown, ...props }: TabListProps) {
  const { variant } = useTabsContext()
  const listRef = useRef<HTMLDivElement>(null)

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event)
    if (event.defaultPrevented) return
    const list = listRef.current
    if (!list) return
    const tabs = Array.from(list.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'))
    if (tabs.length === 0) return
    const currentIndex = tabs.findIndex((tab) => tab === document.activeElement)
    let nextIndex = -1
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length
    else if (event.key === 'Home') nextIndex = 0
    else if (event.key === 'End') nextIndex = tabs.length - 1
    if (nextIndex >= 0) {
      event.preventDefault()
      tabs[nextIndex].focus()
      tabs[nextIndex].click()
    }
  }

  return (
    <div
      {...props}
      ref={listRef}
      role="tablist"
      aria-label={label}
      data-variant={variant}
      className={cx('ds-tablist', className)}
      onKeyDown={handleKeyDown}
    >
      {children}
    </div>
  )
}

export type TabProps = {
  value: string
  children: ReactNode
  icon?: ReactNode
  disabled?: boolean
  loading?: boolean
  className?: string
}

export function Tab({
  value,
  children,
  icon,
  disabled = false,
  loading = false,
  className,
}: TabProps) {
  const { baseId, activeValue, setActiveValue, size } = useTabsContext()
  const selected = activeValue === value
  const isDisabled = disabled || loading

  return (
    <button
      type="button"
      role="tab"
      id={`${baseId}-tab-${value}`}
      aria-selected={selected}
      aria-controls={`${baseId}-panel-${value}`}
      aria-busy={loading || undefined}
      tabIndex={selected ? 0 : -1}
      disabled={isDisabled}
      data-size={size}
      className={cx('ds-tab', className)}
      onClick={() => setActiveValue(value)}
    >
      {loading ? <LoaderCircle className="spin" size={14} aria-hidden="true" /> : icon}
      <span>{children}</span>
    </button>
  )
}

export type TabPanelProps = HTMLAttributes<HTMLDivElement> & {
  value: string
  loading?: boolean
}

export function TabPanel({ value, loading = false, className, children, ...props }: TabPanelProps) {
  const { baseId, activeValue } = useTabsContext()
  const selected = activeValue === value
  if (!selected) return null

  return (
    <div
      {...props}
      role="tabpanel"
      id={`${baseId}-panel-${value}`}
      aria-labelledby={`${baseId}-tab-${value}`}
      tabIndex={0}
      className={cx('ds-tabpanel', className)}
    >
      {loading ? <SkeletonGroup lines={3} /> : children}
    </div>
  )
}
