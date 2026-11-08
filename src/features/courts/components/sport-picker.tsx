import { useState } from 'react'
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
}

export function SportPicker({ id, sports, defaultValue = '', allLabel, disabled }: Props) {
  const [value, setValue] = useState(defaultValue)
  return (
    <FinderField id={id} label="Môn thể thao" icon={Trophy} select>
      <select
        id={id}
        className="sport-picker"
        name="sportId"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        disabled={disabled}
      >
        <option value="">{allLabel}</option>
        {sports?.map((sport) => (
          <option key={sport.id} value={sport.id} data-sport={sport.code}>
            {sport.name}
          </option>
        ))}
      </select>
    </FinderField>
  )
}
