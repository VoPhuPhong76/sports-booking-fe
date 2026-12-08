import type { ChangeEventHandler } from 'react'
import { usePageLoading } from '@/shared/hooks/use-page-loading'
import { MapPin } from 'lucide-react'
import { FinderField } from '@/shared/components/finder-field'
import { useCourtCities } from '../queries'

export function CityPicker({
  id,
  value,
  onChange,
}: {
  id: string
  value?: string
  onChange?: ChangeEventHandler<HTMLSelectElement>
}) {
  const cities = useCourtCities()
  usePageLoading(cities.isLoading)
  return (
    <FinderField id={id} label="Thành phố" icon={MapPin} select>
      <select id={id} name="city" value={value} onChange={onChange}>
        <option value="">Tất cả khu vực</option>
        {value && !cities.data?.includes(value) && <option value={value}>{value}</option>}
        {cities.data?.map((city) => (
          <option key={city} value={city}>
            {city}
          </option>
        ))}
      </select>
      {cities.isError && (
        <button type="button" className="text-link" onClick={() => void cities.refetch()}>
          Thử tải lại khu vực
        </button>
      )}
    </FinderField>
  )
}
