import { z } from 'zod'

const schema = z.object({
  conversationId: z.uuid().nullable(),
  clientMessageId: z.uuid(),
  message: z.string().min(1).max(20000),
  runId: z.uuid().optional(),
})
export type PendingRequest = z.infer<typeof schema>
const key = (owner: string) => 'sanviet.ai.pending:' + owner
export function readPending(owner: string): PendingRequest | null {
  try {
    return schema.parse(JSON.parse(sessionStorage.getItem(key(owner)) || 'null'))
  } catch {
    return null
  }
}
export function writePending(owner: string, request: PendingRequest | null) {
  try {
    if (request) sessionStorage.setItem(key(owner), JSON.stringify(request))
    else sessionStorage.removeItem(key(owner))
  } catch {
    /* The in-memory request still preserves retry identity if storage is unavailable. */
  }
}
