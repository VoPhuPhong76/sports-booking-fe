import { useEffect, useRef, useState } from 'react'
import { Button } from '@/shared/components/button'
import { errorMessage } from '@/shared/api/errors'

export function Confirmation({
  title,
  description,
  onConfirm,
  onClose,
}: {
  title: string
  description: string
  onConfirm: () => Promise<void>
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  async function confirm() {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setFailure('')
    try {
      await onConfirm()
      onClose()
    } catch (error) {
      setFailure(errorMessage(error))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      className="identity-dialog"
      aria-labelledby="confirm-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) onClose()
      }}
    >
      <h2 id="confirm-title">{title}</h2>
      <p>{description}</p>
      {failure && (
        <p role="alert" className="auth-alert">
          {failure}
        </p>
      )}
      <div className="identity-actions">
        <Button
          onClick={() => {
            void confirm()
          }}
          busy={busy}
        >
          Xác nhận
        </Button>
        <Button variant="secondary" disabled={busy} onClick={onClose}>
          Hủy
        </Button>
      </div>
    </dialog>
  )
}
