import { useState, type ChangeEventHandler } from 'react'
import { Trophy } from 'lucide-react'
import { FinderField } from '@/shared/components/finder-field'
import type { Sport } from '../types'
import '@/styles/sport-picker.css'

type Props = {
  id: string
  sports?: Sport[]
  defaultValue?: string
  allLabel: string
  disabled?: boolean
  value?: string
  onChange?: ChangeEventHandler<HTMLSelectElement>
}

export function SportPicker({
  id,
  sports,
  defaultValue = '',
  allLabel,
  disabled,
  value,
  onChange,
}: Props) {
  const [localValue, setLocalValue] = useState(defaultValue)
  return (
    <FinderField id={id} label="Môn thể thao" icon={Trophy} select>
      <select
        id={id}
        className="sport-picker"
        name="sportCode"
        value={value ?? localValue}
        onChange={onChange ?? ((event) => setLocalValue(event.target.value))}
        disabled={disabled}
      >
        <option value="">{allLabel}</option>
        {value && !sports?.some((sport) => sport.code === value) && (
          <option value={value}>Môn đã chọn</option>
        )}
        {sports?.map((sport) => (
          <option key={sport.id} value={sport.code} data-sport={sport.code}>
            {sport.name}
          </option>
        ))}
      </select>
    </FinderField>
  )
}
