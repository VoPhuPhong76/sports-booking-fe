import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import {
  CheckCircle2,
  CircleAlert,
  FileText,
  LoaderCircle,
  Trash2,
  UploadCloud,
} from 'lucide-react'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'

export type UploadStatus = 'idle' | 'uploading' | 'success' | 'error'

export type FileUploaderProps = {
  id?: string
  label?: string
  hint?: string
  error?: string
  accept?: string
  multiple?: boolean
  maxSizeBytes?: number
  maxFiles?: number
  files?: File[]
  onFilesSelect: (files: File[]) => void
  onRemove?: (index: number) => void
  progress?: number
  uploadState?: UploadStatus
  variant?: ControlVariant
  size?: ComponentSize
  disabled?: boolean
  loading?: boolean
  className?: string
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function matchesAccept(file: File, accept?: string): boolean {
  if (!accept) return true
  const rules = accept
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean)
  if (rules.length === 0) return true
  const fileName = file.name.toLowerCase()
  const mime = file.type.toLowerCase()
  return rules.some((rule) => {
    if (rule.startsWith('.')) return fileName.endsWith(rule)
    if (rule.endsWith('/*')) return mime.startsWith(rule.slice(0, -1))
    return mime === rule
  })
}

export function FileUploader({
  id,
  label = 'Tải tệp lên',
  hint,
  error,
  accept,
  multiple = false,
  maxSizeBytes,
  maxFiles,
  files = [],
  onFilesSelect,
  onRemove,
  progress,
  uploadState = 'idle',
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  className,
}: FileUploaderProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const hintId = `${inputId}-hint`
  const errorId = `${inputId}-error`
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const [validationError, setValidationError] = useState<string>('')
  const isBusy = loading || uploadState === 'uploading'
  const isDisabled = Boolean(disabled || isBusy)
  const effectiveError = error || validationError

  function processFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0 || isDisabled) return
    setValidationError('')
    let incoming = Array.from(fileList)
    if (!multiple) incoming = incoming.slice(0, 1)
    if (maxFiles !== undefined && files.length + incoming.length > maxFiles) {
      setValidationError(`Chỉ được chọn tối đa ${maxFiles} tệp.`)
      return
    }
    for (const file of incoming) {
      if (!matchesAccept(file, accept)) {
        setValidationError(`Định dạng tệp "${file.name}" không được hỗ trợ.`)
        return
      }
      if (maxSizeBytes !== undefined && file.size > maxSizeBytes) {
        setValidationError(`Tệp "${file.name}" vượt quá giới hạn ${formatFileSize(maxSizeBytes)}.`)
        return
      }
    }
    onFilesSelect(incoming)
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    processFiles(event.target.files)
    event.target.value = ''
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setDragOver(false)
    if (isDisabled) return
    processFiles(event.dataTransfer.files)
  }

  const described =
    [hint && hintId, effectiveError && errorId].filter(Boolean).join(' ') || undefined

  return (
    <div
      className={cx('ds-field ds-uploader', className)}
      data-variant={variant}
      data-size={size}
      aria-busy={isBusy || undefined}
    >
      {label && (
        <label htmlFor={inputId} className={cx('ds-label', size !== 'md' && `ds-label-${size}`)}>
          {label}
        </label>
      )}
      <div
        role="button"
        tabIndex={isDisabled ? -1 : 0}
        aria-disabled={isDisabled || undefined}
        aria-describedby={described}
        className="ds-uploader-dropzone"
        data-drag={dragOver ? 'true' : undefined}
        data-disabled={isDisabled ? 'true' : undefined}
        data-invalid={effectiveError ? 'true' : undefined}
        onClick={() => {
          if (!isDisabled) inputRef.current?.click()
        }}
        onKeyDown={(event) => {
          if (!isDisabled && (event.key === 'Enter' || event.key === ' ')) {
            event.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(event) => {
          event.preventDefault()
          if (!isDisabled) setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={isDisabled}
          className="sr-only"
          onChange={handleChange}
        />
        <span className="ds-uploader-icon" aria-hidden="true">
          {isBusy ? <LoaderCircle className="spin" size={20} /> : <UploadCloud size={20} />}
        </span>
        <strong>Kéo thả tệp vào đây hoặc bấm để chọn</strong>
        {hint && (
          <span id={hintId} className="ds-hint">
            {hint}
          </span>
        )}
      </div>

      {isBusy && progress !== undefined && (
        <div role="status" aria-live="polite" className="ds-field">
          <span className="ds-hint">Đang tải lên: {progress}%</span>
          <progress className="ds-uploader-progress" value={progress} max={100} />
        </div>
      )}

      {uploadState === 'success' && !effectiveError && (
        <p className="ds-hint" role="status" style={{ color: 'var(--ds-success)' }}>
          <CheckCircle2 size={14} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> Tải tệp
          thành công.
        </p>
      )}

      {effectiveError && (
        <p id={errorId} className="ds-error-text" role="alert">
          <CircleAlert size={14} aria-hidden="true" />
          <span>{effectiveError}</span>
        </p>
      )}

      {files.length > 0 && (
        <ul className="ds-uploader-list" aria-label="Danh sách tệp đã chọn">
          {files.map((file, index) => (
            <li key={`${file.name}-${file.size}-${index}`} className="ds-uploader-item">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <FileText
                  size={16}
                  aria-hidden="true"
                  style={{ flexShrink: 0, color: 'var(--ds-primary)' }}
                />
                <div className="ds-uploader-file-meta">
                  <strong>{file.name}</strong>
                  <small>{formatFileSize(file.size)}</small>
                </div>
              </div>
              {onRemove && (
                <button
                  type="button"
                  className="ds-control-action"
                  aria-label={`Xóa tệp ${file.name}`}
                  disabled={isDisabled}
                  onClick={() => onRemove(index)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
