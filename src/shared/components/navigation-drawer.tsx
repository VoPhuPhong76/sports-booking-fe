import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { Menu, X } from 'lucide-react'
import { env } from '@/shared/config/env'
import { BrandLogo } from './brand-logo'
import './navigation-drawer.css'

type Props = {
  children: ReactNode
  account: ReactNode
  admin?: boolean
  workspace?: 'admin' | 'provider'
}

export function NavigationDrawer({ children, account, admin = false, workspace }: Props) {
  const mode = workspace ?? (admin ? 'admin' : undefined)
  const isAdmin = mode === 'admin'
  const isWorkspace = Boolean(mode)
  const [open, setOpen] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const panel = dialog.current
    if (!panel) return
    const breakpoint = window.matchMedia(`(max-width: ${isWorkspace ? 960 : 1100}px)`)
    const closeOnDesktop = () => {
      if (!breakpoint.matches) panel.close()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel.showModal()
    closeButton.current?.focus({ preventScroll: true })
    closeOnDesktop()
    breakpoint.addEventListener('change', closeOnDesktop)
    return () => {
      breakpoint.removeEventListener('change', closeOnDesktop)
      panel.close()
      document.body.style.overflow = previousOverflow
    }
  }, [open, isWorkspace])

  return (
    <>
      <button
        type="button"
        className={'navigation-toggle' + (isWorkspace ? ' workspace-navigation-toggle' : '')}
        aria-label="Mở menu điều hướng"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(true)}
      >
        <Menu size={22} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            id={id}
            className={
              'navigation-drawer' +
              (isAdmin ? ' navigation-drawer-admin' : '') +
              (mode === 'provider' ? ' navigation-drawer-provider' : '')
            }
            aria-label={
              isAdmin
                ? 'Menu quản trị'
                : mode === 'provider'
                  ? 'Menu kênh chủ sân'
                  : 'Menu điều hướng'
            }
            onClose={() => setOpen(false)}
            onKeyDown={(event) => {
              if (event.key !== 'Tab') return
              const controls = Array.from(
                event.currentTarget.querySelectorAll<HTMLElement>(
                  'a[href], button:not(:disabled), [tabindex="0"]',
                ),
              ).filter((element) => element.getClientRects().length > 0)
              const first = controls[0]
              const last = controls[controls.length - 1]
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault()
                last?.focus()
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first?.focus()
              }
            }}
            onClick={(event) => {
              if ((event.target as Element).closest('a[href]')) dialog.current?.close()
              if (event.target !== event.currentTarget) return
              const rect = event.currentTarget.getBoundingClientRect()
              if (
                event.clientX < rect.left ||
                event.clientX > rect.right ||
                event.clientY < rect.top ||
                event.clientY > rect.bottom
              )
                dialog.current?.close()
            }}
          >
            <div className="navigation-drawer-heading">
              <Link
                to={isAdmin ? '/admin' : mode === 'provider' ? '/provider' : '/'}
                aria-label={env.appName + ' — Trang chủ'}
              >
                <BrandLogo inverse={isAdmin} />
              </Link>
              <button
                ref={closeButton}
                type="button"
                className="navigation-drawer-close"
                aria-label="Đóng menu điều hướng"
                onClick={() => dialog.current?.close()}
              >
                <X size={22} aria-hidden="true" />
              </button>
            </div>
            <div className="navigation-drawer-content">{children}</div>
            <div className="navigation-drawer-account">{account}</div>
          </dialog>,
          document.body,
        )}
    </>
  )
}
