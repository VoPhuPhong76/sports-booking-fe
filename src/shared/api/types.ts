export interface ApiResponse<T> {
  code: string
  message: string
  data: T
  timestamp: string
  path: string
}

export interface ApiErrorBody {
  code: string
  message: string
  status: number
  path?: string
  timestamp?: string
  fieldErrors?: Record<string, string>
}

export interface Pagination {
  page: number
  size: number
  totalElements: number
  totalPages: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface PageResponse<T> {
  items: T[]
  pagination: Pagination
}
