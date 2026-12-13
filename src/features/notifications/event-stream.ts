export type ServerEvent = { event: string; data: string }

// SSE frames can cross byte chunks, use CR/LF/CRLF, and contain multiple data lines.
export class EventStreamParser {
  private buffer = ''
  private event = ''
  private data: string[] = []
  private size = 0
  private onEvent: (event: ServerEvent) => void
  private maxSize: number
  constructor(onEvent: (event: ServerEvent) => void, maxSize = 65_536) {
    this.onEvent = onEvent
    this.maxSize = maxSize
  }
  push(chunk: string) {
    this.buffer += chunk
    for (;;) {
      const match = /\r\n|\r|\n/.exec(this.buffer)
      if (!match || (match[0] === '\r' && match.index === this.buffer.length - 1)) {
        if (this.buffer.length > this.maxSize) throw new Error('Event stream line too large')
        return
      }
      if (match.index > this.maxSize) throw new Error('Event stream line too large')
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
      if (this.size > this.maxSize) throw new Error('Event stream frame too large')
    }
  }
  finish() {
    // Resolve a CR split at EOF without dispatching an unterminated data frame.
    if (this.buffer.endsWith('\r')) this.push('\n')
  }
}
export async function consumeEventStream(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal,
  onEvent: (event: ServerEvent) => void,
  options: { maxFrameSize?: number; complete?: () => boolean } = {},
) {
  const parser = new EventStreamParser(onEvent, options.maxFrameSize)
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
        parser.finish()
        break
      }
      parser.push(decoder.decode(value, { stream: true }))
      if (options.complete?.()) break
    }
  } finally {
    signal.removeEventListener('abort', abort)
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
