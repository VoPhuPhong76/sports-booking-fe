export function cx(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(' ')
}

export function clampFloatingPosition(
  triggerRect: DOMRect,
  options: { width: number; preferredHeight?: number; offset?: number; align?: 'left' | 'right' },
): { top: number; left: number; width: number } {
  const offset = options.offset ?? 6
  const margin = 12
  const viewportWidth = typeof window === 'undefined' ? 1024 : window.innerWidth
  const viewportHeight = typeof window === 'undefined' ? 768 : window.innerHeight
  const width = Math.min(options.width, Math.max(200, viewportWidth - margin * 2))
  const preferredHeight = options.preferredHeight ?? 260
  const rawLeft = options.align === 'right' ? triggerRect.right - width : triggerRect.left
  const left = Math.max(margin, Math.min(rawLeft, viewportWidth - width - margin))
  const spaceBelow = viewportHeight - triggerRect.bottom - offset - margin
  const spaceAbove = triggerRect.top - offset - margin
  const top =
    spaceBelow >= preferredHeight || spaceBelow >= spaceAbove
      ? Math.max(margin, triggerRect.bottom + offset)
      : Math.max(margin, triggerRect.top - preferredHeight - offset)
  return { top, left, width }
}
