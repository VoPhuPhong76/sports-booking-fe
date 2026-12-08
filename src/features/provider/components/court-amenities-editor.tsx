import { useState, type KeyboardEvent } from 'react'
import { Plus } from 'lucide-react'
import { Badge, Button, Input } from '@/shared/components'
import { COMMON_AMENITIES, COURT_LIMITS } from '../court-form'

export function CourtAmenitiesEditor({
  amenities,
  onAdd,
  onRemove,
  disabled = false,
  serverError,
}: {
  amenities: string[]
  onAdd: (value: string) => void
  onRemove: (value: string) => void
  disabled?: boolean
  serverError?: string
}) {
  const [amenityInput, setAmenityInput] = useState('')
  const [amenityError, setAmenityError] = useState('')

  function handleAdd(rawValue: string, showEmptyError = false) {
    const value = rawValue.trim()
    if (!value) {
      if (showEmptyError) setAmenityError('Nhập tên tiện ích trước khi thêm.')
      return
    }
    if (value.length > COURT_LIMITS.maxAmenityLength) {
      setAmenityError(`Mỗi tiện ích tối đa ${COURT_LIMITS.maxAmenityLength} ký tự.`)
      return
    }
    if (amenities.length >= COURT_LIMITS.maxAmenities) {
      setAmenityError(`Mỗi sân có tối đa ${COURT_LIMITS.maxAmenities} tiện ích.`)
      return
    }
    if (amenities.includes(value)) {
      setAmenityError('Tiện ích này đã có trong danh sách.')
      return
    }
    onAdd(value)
    setAmenityInput('')
    setAmenityError('')
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    handleAdd(amenityInput, true)
  }

  const limitReached = amenities.length >= COURT_LIMITS.maxAmenities

  return (
    <div className="provider-amenities-box">
      <div className="provider-amenities-row">
        <Input
          label="Tiện ích sân"
          hint={`Đã chọn ${amenities.length}/${COURT_LIMITS.maxAmenities} tiện ích. Nhấn Enter hoặc bấm Thêm.`}
          placeholder="VD: Bãi giữ xe, Wifi, Nước uống…"
          maxLength={COURT_LIMITS.maxAmenityLength}
          value={amenityInput}
          disabled={disabled || limitReached}
          error={amenityError || serverError}
          onChange={(event) => {
            setAmenityInput(event.target.value)
            if (amenityError) setAmenityError('')
          }}
          onKeyDown={handleKeyDown}
        />
        <Button
          type="button"
          variant="secondary"
          disabled={disabled || !amenityInput.trim() || limitReached}
          onClick={() => handleAdd(amenityInput, true)}
        >
          <Plus size={16} aria-hidden="true" /> Thêm
        </Button>
      </div>

      {amenities.length > 0 && (
        <div className="provider-amenities-list" aria-label="Danh sách tiện ích đã chọn">
          {amenities.map((item) => (
            <Badge
              key={item}
              variant="primary"
              size="md"
              disabled={disabled}
              removeLabel={`Xóa tiện ích ${item}`}
              onRemove={() => {
                onRemove(item)
                setAmenityError('')
              }}
            >
              {item}
            </Badge>
          ))}
        </div>
      )}

      <div className="provider-amenities-list" aria-label="Gợi ý tiện ích phổ biến">
        {COMMON_AMENITIES.filter((item) => !amenities.includes(item)).map((item) => (
          <button
            key={item}
            type="button"
            className="provider-amenity-suggestion"
            disabled={disabled || limitReached}
            onClick={() => handleAdd(item)}
          >
            <Plus size={12} aria-hidden="true" /> {item}
          </button>
        ))}
      </div>
    </div>
  )
}
