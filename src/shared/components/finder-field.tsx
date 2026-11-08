import type { ReactNode } from 'react'
import { ChevronDown, type LucideIcon } from 'lucide-react'

type FinderFieldProps = {
  id: string
  label: string
  icon: LucideIcon
  select?: boolean
  children: ReactNode
}

export function FinderField({ id, label, icon: Icon, select, children }: FinderFieldProps) {
  return (
    <div className="finder-field">
      <Icon className="finder-icon" size={19} aria-hidden="true" />
      <div className="finder-control">
        <label htmlFor={id}>{label}</label>
        {children}
        {select && <ChevronDown className="select-arrow" size={14} aria-hidden="true" />}
      </div>
    </div>
  )
}
