import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type TooltipPlacement = 'top' | 'bottom' | 'left' | 'right'

export type TooltipProps = {
  content: ReactNode
  children: ReactNode
  placement?: TooltipPlacement
  variant?: ControlVariant
  size?: ComponentSize
  disabled?: boolean
  className?: string
}

export function Tooltip({
  content,
  children,
  placement = 'top',
  variant = 'primary',
  size = 'md',
  disabled = false,
  className,
}: TooltipProps) {
  const [visible, setVisible] = useState(false)
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 })
  const triggerRef = useRef<HTMLSpanElement>(null)
  const tooltipId = useId()

  const computeCoords = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const gap = 8
    const centerX = rect.left + rect.width / 2
    const centerY = rect.top + rect.height / 2
    if (placement === 'bottom') {
      setCoords({ top: rect.bottom + gap, left: centerX })
    } else if (placement === 'left') {
      setCoords({ top: centerY, left: Math.max(12, rect.left - gap) })
    } else if (placement === 'right') {
      setCoords({ top: centerY, left: rect.right + gap })
    } else {
      setCoords({ top: Math.max(12, rect.top - gap), left: centerX })
    }
  }, [placement])

  useEffect(() => {
    if (!visible) return
    computeCoords()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setVisible(false)
    }
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', computeCoords, true)
    window.addEventListener('resize', computeCoords)
    return () => {
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', computeCoords, true)
      window.removeEventListener('resize', computeCoords)
    }
  }, [visible, computeCoords])

  function getTransform(): string {
    if (placement === 'bottom') return 'translate(-50%, 0)'
    if (placement === 'left') return 'translate(-100%, -50%)'
    if (placement === 'right') return 'translate(0, -50%)'
    return 'translate(-50%, -100%)'
  }

  return (
    <>
      <span
        ref={triggerRef}
        className="ds-tooltip-trigger"
        aria-describedby={!disabled && visible ? tooltipId : undefined}
        onMouseEnter={() => {
          if (!disabled) setVisible(true)
        }}
        onMouseLeave={() => setVisible(false)}
        onFocus={() => {
          if (!disabled) setVisible(true)
        }}
        onBlur={() => setVisible(false)}
      >
        {children}
      </span>
      {!disabled &&
        visible &&
        createPortal(
          <span
            id={tooltipId}
            role="tooltip"
            className={cx('ds-tooltip', className)}
            data-variant={variant}
            data-size={size}
            style={{ top: coords.top, left: coords.left, transform: getTransform() }}
          >
            {content}
          </span>,
          document.body,
        )}
    </>
  )
}
