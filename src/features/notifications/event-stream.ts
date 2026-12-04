export type ServerEvent = { event: string; data: string }

// SSE frames can cross byte chunks, use CR/LF/CRLF, and contain multiple data lines.
export class EventStreamParser {
  private buffer = ''
  private event = ''
  private data: string[] = []
  private size = 0
  private onEvent: (event: ServerEvent) => void
  constructor(onEvent: (event: ServerEvent) => void) {
    this.onEvent = onEvent
  }
  push(chunk: string) {
    this.buffer += chunk
    if (this.buffer.length > 65_536) throw new Error('Event stream line too large')
    for (;;) {
      const match = /\r\n|\r|\n/.exec(this.buffer)
      if (!match || (match[0] === '\r' && match.index === this.buffer.length - 1)) return
      const line = this.buffer.slice(0, match.index)
      this.buffer = this.buffer.slice(match.index + match[0].length)
      if (!line) {
        if (this.data.length)
          this.onEvent({ event: this.event || 'message', data: this.data.join('\n') })
        this.event = ''
        this.data = []
        this.size = 0
        continue
      }
      if (line.startsWith(':')) continue
      const colon = line.indexOf(':')
      const field = colon < 0 ? line : line.slice(0, colon)
      const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '')
      if (field === 'event') this.event = value
      if (field === 'data') {
        this.data.push(value)
        this.size += value.length
      }
      if (this.size > 65_536) throw new Error('Event stream frame too large')
    }
  }
}
export async function consumeEventStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onEvent: (event: ServerEvent) => void,
) {
  const parser = new EventStreamParser(onEvent)
  const decoder = new TextDecoder()
  const reader = body.getReader()
  const abort = () => {
    void reader.cancel().catch(() => undefined)
  }
  signal.addEventListener('abort', abort, { once: true })
  try {
    signal.throwIfAborted()
    for (;;) {
      const { value, done } = await reader.read()
      signal.throwIfAborted()
      if (done) {
        parser.push(decoder.decode())
        break
      }
      parser.push(decoder.decode(value, { stream: true }))
    }
  } finally {
    signal.removeEventListener('abort', abort)
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
