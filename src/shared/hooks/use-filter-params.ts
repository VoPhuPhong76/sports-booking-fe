import { useState, type ChangeEvent } from 'react'
import { useSearchParams, type SetURLSearchParams } from 'react-router'

export function useFilterParams() {
  const [params, setParams] = useSearchParams()
  const update: SetURLSearchParams = (next, options) =>
    setParams(next, { preventScrollReset: true, ...options })
  return [params, update] as const
}

// Only committed filter values reset the draft. Pagination and unrelated URL
// parameters preserve unsaved edits and the mounted input elements.
export function useFilterDraft<T extends Record<string, string>>(committed: T) {
  const source = JSON.stringify(committed)
  const [state, setState] = useState({ source, values: committed })
  const values = state.source === source ? state.values : committed
  if (state.source !== source) setState({ source, values: committed })

  return {
    field: (name: keyof T) => ({
      value: values[name],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const value = event.target.value
        setState({ source, values: { ...values, [name]: value } })
      },
    }),
    clear: () =>
      setState({
        source,
        values: Object.fromEntries(Object.keys(committed).map((name) => [name, ''])) as T,
      }),
  }
}
