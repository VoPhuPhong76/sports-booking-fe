import { useState } from 'react'
import { Globe } from 'lucide-react'
import type { Court } from '@/features/courts/types'
import { errorMessage } from '@/shared/api/errors'
import { Button, Modal, toast } from '@/shared/components'
import type { ComponentSize, ControlVariant } from '@/shared/components/ui-types'
import { usePublishCourt } from '../queries'

export function PublishCourtButton({
  court,
  variant = 'primary',
  size = 'md',
  label = 'Công bố sân',
  onPublished,
}: {
  court: Pick<Court, 'id' | 'name' | 'status' | 'images'>
  variant?: ControlVariant
  size?: ComponentSize
  label?: string
  onPublished?: (published: Court) => void
}) {
  const publish = usePublishCourt()
  const [open, setOpen] = useState(false)
  const [errorText, setErrorText] = useState('')

  if (court.status !== 'DRAFT') return null

  async function handleConfirm() {
    if (publish.isPending) return
    setErrorText('')
    try {
      const published = await publish.mutateAsync(court.id)
      toast.success('Đã công bố sân', `${published.name} đã hiển thị công khai cho người chơi.`)
      setOpen(false)
      onPublished?.(published)
    } catch (error) {
      setErrorText(errorMessage(error))
    }
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={() => {
          setErrorText('')
          setOpen(true)
        }}
      >
        <Globe size={size === 'sm' ? 14 : 16} aria-hidden="true" /> {label}
      </Button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Công bố sân"
        description={`Xác nhận công bố "${court.name}" để người chơi có thể tìm kiếm và đặt khung giờ?`}
        loading={publish.isPending}
        error={errorText}
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              disabled={publish.isPending}
              onClick={() => setOpen(false)}
            >
              Hủy
            </Button>
            <Button type="button" busy={publish.isPending} onClick={() => void handleConfirm()}>
              Xác nhận công bố
            </Button>
          </>
        }
      >
        <div className="provider-stack" style={{ gap: 8 }}>
          <p className="muted" style={{ fontSize: '0.88rem' }}>
            Trước khi công bố, hãy kiểm tra sân đã cấu hình đầy đủ giờ mở cửa, bảng giá theo khung
            giờ và hình ảnh đại diện ({court.images.length}/10 ảnh).
          </p>
        </div>
      </Modal>
    </>
  )
}
