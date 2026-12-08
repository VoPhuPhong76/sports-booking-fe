import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { EmptyState, ErrorState } from '../page-state'
import { Checkbox } from '../primitives/checkbox'
import type { ComponentSize, ControlVariant } from '../ui-types'
import { cx } from '../ui-utils'
import { Skeleton } from './skeleton'

export type DataTableSort = {
  key: string
  direction: 'asc' | 'desc'
}

export type DataTableColumn<T> = {
  key: string
  header: string
  render: (row: T, index: number) => ReactNode
  sortable?: boolean
  align?: 'left' | 'center' | 'right'
  width?: string
  mobileLabel?: string
}

export type DataTableProps<T> = {
  columns: DataTableColumn<T>[]
  data: T[]
  rowKey: (row: T, index: number) => string
  caption?: string
  variant?: ControlVariant
  size?: ComponentSize
  loading?: boolean
  skeletonRows?: number
  error?: unknown
  onRetry?: () => void
  emptyTitle?: string
  emptyDescription?: string
  sort?: DataTableSort | null
  onSortChange?: (sort: DataTableSort) => void
  selectable?: boolean
  selectedKeys?: string[]
  onSelectionChange?: (keys: string[]) => void
  onRowClick?: (row: T) => void
  isRowDisabled?: (row: T) => boolean
  responsiveCards?: boolean
  className?: string
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  caption,
  variant = 'primary',
  size = 'md',
  loading = false,
  skeletonRows = 4,
  error,
  onRetry,
  emptyTitle = 'Chưa có dữ liệu',
  emptyDescription = 'Hiện chưa có bản ghi nào để hiển thị.',
  sort,
  onSortChange,
  selectable = false,
  selectedKeys = [],
  onSelectionChange,
  onRowClick,
  isRowDisabled,
  responsiveCards = false,
  className,
}: DataTableProps<T>) {
  if (error) {
    return <ErrorState error={error} onRetry={onRetry} />
  }

  if (!loading && data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />
  }

  const enabledRowKeys = data.flatMap((row, index) =>
    isRowDisabled?.(row) ? [] : [rowKey(row, index)],
  )
  const allSelected =
    enabledRowKeys.length > 0 && enabledRowKeys.every((key) => selectedKeys.includes(key))
  const someSelected = !allSelected && enabledRowKeys.some((key) => selectedKeys.includes(key))

  function toggleAll(checked: boolean) {
    if (!onSelectionChange) return
    onSelectionChange(checked ? enabledRowKeys : [])
  }

  function toggleRow(key: string, checked: boolean) {
    if (!onSelectionChange) return
    if (checked) {
      if (!selectedKeys.includes(key)) onSelectionChange([...selectedKeys, key])
    } else {
      onSelectionChange(selectedKeys.filter((item) => item !== key))
    }
  }

  function handleSort(columnKey: string) {
    if (!onSortChange) return
    const direction = sort?.key === columnKey && sort.direction === 'asc' ? 'desc' : 'asc'
    onSortChange({ key: columnKey, direction })
  }

  return (
    <div className={cx('ds-table-shell', className)}>
      <div className="ds-table-wrap">
        <table
          className={cx('ds-table', responsiveCards && 'ds-table-responsive')}
          data-variant={variant}
          data-size={size}
          aria-busy={loading || undefined}
        >
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr>
              {selectable && (
                <th scope="col" style={{ width: '44px' }}>
                  <Checkbox
                    size={size === 'lg' ? 'md' : 'sm'}
                    aria-label="Chọn tất cả dòng"
                    checked={allSelected}
                    indeterminate={someSelected}
                    disabled={loading || enabledRowKeys.length === 0}
                    onCheckedChange={toggleAll}
                  />
                </th>
              )}
              {columns.map((column) => {
                const isSorted = sort?.key === column.key
                const ariaSort = column.sortable
                  ? isSorted
                    ? sort.direction === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : 'none'
                  : undefined
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={ariaSort}
                    style={{ textAlign: column.align, width: column.width }}
                  >
                    {column.sortable && onSortChange ? (
                      <button
                        type="button"
                        className="ds-table-sort"
                        onClick={() => handleSort(column.key)}
                      >
                        <span>{column.header}</span>
                        {isSorted ? (
                          sort.direction === 'asc' ? (
                            <ArrowUp size={14} aria-hidden="true" />
                          ) : (
                            <ArrowDown size={14} aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown size={14} aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: skeletonRows }, (_, rowIndex) => (
                  <tr key={`skeleton-${rowIndex}`} aria-hidden="true">
                    {selectable && (
                      <td>
                        <Skeleton variant="rounded" width={18} height={18} />
                      </td>
                    )}
                    {columns.map((column) => (
                      <td key={column.key} data-label={column.mobileLabel ?? column.header}>
                        <Skeleton variant="text" size={size} width="78%" />
                      </td>
                    ))}
                  </tr>
                ))
              : data.map((row, index) => {
                  const key = rowKey(row, index)
                  const disabled = Boolean(isRowDisabled?.(row))
                  const selected = selectedKeys.includes(key)
                  return (
                    <tr
                      key={key}
                      data-selected={selected ? 'true' : undefined}
                      data-disabled={disabled ? 'true' : undefined}
                      data-clickable={onRowClick && !disabled ? 'true' : undefined}
                      onClick={() => {
                        if (onRowClick && !disabled) onRowClick(row)
                      }}
                    >
                      {selectable && (
                        <td data-label="Chọn" onClick={(event) => event.stopPropagation()}>
                          <Checkbox
                            size={size === 'lg' ? 'md' : 'sm'}
                            aria-label={`Chọn dòng ${index + 1}`}
                            checked={selected}
                            disabled={disabled}
                            onCheckedChange={(checked) => toggleRow(key, checked)}
                          />
                        </td>
                      )}
                      {columns.map((column) => (
                        <td
                          key={column.key}
                          data-label={column.mobileLabel ?? column.header}
                          style={{ textAlign: column.align }}
                        >
                          {column.render(row, index)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
