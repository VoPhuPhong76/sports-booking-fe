export const searchFields = ['keyword', 'city', 'sportId'] as const

export function courtSearchParams(form: HTMLFormElement) {
  const fields = new FormData(form)
  const params = new URLSearchParams()
  for (const field of searchFields) {
    const value = String(fields.get(field) ?? '').trim()
    if (value) params.set(field, value)
  }
  return params
}
