import { useEffect, useRef, useState } from 'react'
import { Button } from '@/shared/components/button'
import { errorMessage } from '@/shared/api/errors'
import {
  ImageUploadTask,
  type UploadProgress,
  type UploadScope,
  type VerifiedImage,
} from './image-upload'

interface Props {
  scope: UploadScope
  onUploaded: (image: VerifiedImage) => Promise<void>
  disabled?: boolean
  onBusyChange?: (busy: boolean) => void
}

/** Domain attachment is supplied by the caller, not imported from a feature. */
export function ImageUploader({ scope, onUploaded, disabled = false, onBusyChange }: Props) {
  const [file, setFile] = useState<File>()
  const [progress, setProgress] = useState<UploadProgress>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [success, setSuccess] = useState(false)
  const task = useRef<ImageUploadTask | undefined>(undefined)
  const controller = useRef<AbortController | undefined>(undefined)
  const mounted = useRef(true)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      controller.current?.abort()
      void task.current?.cancel().catch(() => undefined)
    }
  }, [])

  useEffect(() => {
    onBusyChange?.(busy)
    return () => onBusyChange?.(false)
  }, [busy, onBusyChange])

  async function upload() {
    if (!file || busy || disabled) return
    setBusy(true)
    setError(undefined)
    setSuccess(false)
    const activeController = new AbortController()
    controller.current = activeController
    try {
      task.current ??= new ImageUploadTask(file, scope)
      const verified = await task.current.run(activeController.signal, (next) => {
        if (mounted.current) setProgress(next)
      })
      activeController.signal.throwIfAborted()
      await onUploaded(verified)
      if (mounted.current) {
        task.current = undefined
        setFile(undefined)
        if (input.current) input.current.value = ''
        setProgress(undefined)
        setSuccess(true)
      }
    } catch (caught) {
      if (mounted.current) {
        setError(
          caught instanceof DOMException && caught.name === 'AbortError'
            ? 'Đã dừng tải ảnh.'
            : errorMessage(caught),
        )
      }
    } finally {
      if (mounted.current) setBusy(false)
    }
  }

  return (
    <section className="image-uploader" aria-label="Tải ảnh">
      <label className="field">
        <span>Chọn ảnh PNG hoặc JPEG</span>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg"
          disabled={busy || disabled}
          onChange={(event) => {
            void task.current?.cancel().catch(() => undefined)
            task.current = undefined
            setFile(event.target.files?.[0])
            setError(undefined)
            setProgress(undefined)
            setSuccess(false)
          }}
        />
      </label>
      <p className="muted">
        Tối đa 5 MiB mỗi ảnh. Kích thước tối đa 6000 px mỗi cạnh và 20 triệu pixel.
      </p>
      {busy && progress && (
        <div role="status">
          <p>
            {progress.stage === 'preparing'
              ? 'Đang chuẩn bị…'
              : progress.stage === 'verifying'
                ? 'Đang kiểm tra và tối ưu ảnh…'
                : `Đang tải ảnh: ${progress.percent}%`}
          </p>
          <progress value={progress.percent} max={100} aria-label="Tiến độ tải ảnh" />
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {success && <p role="status">Đã thêm ảnh.</p>}
      <div className="upload-actions">
        <Button disabled={!file || disabled} busy={busy} onClick={() => void upload()}>
          {error ? 'Thử tải lại' : 'Tải ảnh lên'}
        </Button>
        {busy && (
          <Button variant="secondary" onClick={() => controller.current?.abort()}>
            Dừng tải
          </Button>
        )}
      </div>
    </section>
  )
}
