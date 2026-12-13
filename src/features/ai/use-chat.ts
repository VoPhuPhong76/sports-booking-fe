import { useEffect, useRef, useState } from 'react'
import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/shared/api/errors'
import { session } from '@/shared/auth/session'
import { aiApi, aiKeys, aiError, isRunning, sendChat } from './api'
import { readPending, writePending, type PendingRequest } from './pending-request'
import type { ChatEvent, ChatMessage, ChatRun } from './schemas'

export function useChat(user: string, owner: string, open: boolean) {
  const client = useQueryClient()
  const [pending, setPending] = useState(() => readPending(owner))
  const [conversationId, setConversationId] = useState<string | null>(
    () => readPending(owner)?.conversationId ?? null,
  )
  const [local, setLocal] = useState<PendingRequest[]>(() => {
    const saved = readPending(owner)
    return saved ? [saved] : []
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)
  const pollStarted = useRef(new Map<string, number>())
  useEffect(
    () => () => {
      active.current?.abort()
      if (session.getSnapshot().user?.id !== user || owner !== user + ':' + session.getSessionId())
        writePending(owner, null)
    },
    [user, owner],
  )

  const conversations = useInfiniteQuery({
    queryKey: aiKeys.conversations(user),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => aiApi.conversations(user, pageParam, signal),
    getNextPageParam: (page) => (page.pagination.hasNext ? page.pagination.page + 1 : undefined),
    enabled: open,
    retry: false,
  })
  const metadata = useQuery({
    queryKey: ['ai', user, 'conversation', conversationId],
    queryFn: ({ signal }) => aiApi.conversation(user, conversationId!, signal),
    enabled: open && Boolean(conversationId),
    retry: false,
  })
  const history = useInfiniteQuery({
    queryKey: aiKeys.messages(user, conversationId || ''),
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => aiApi.messages(user, conversationId!, pageParam, signal),
    getNextPageParam: (page) => (page.pagination.hasNext ? page.pagination.page + 1 : undefined),
    enabled: open && Boolean(conversationId),
    retry: false,
  })
  const serverMessages = history.data?.pages.flatMap((page) => page.items) ?? []
  useEffect(() => {
    const persisted = new Set(
      history.data?.pages
        .flatMap((page) => page.items)
        .filter((message) => message.role === 'USER')
        .map((message) => message.runId),
    )
    setLocal((turns) => {
      const remaining = turns.filter((turn) => !turn.runId || !persisted.has(turn.runId))
      return remaining.length === turns.length ? turns : remaining
    })
  }, [history.data])
  const messages: ChatMessage[] = [
    ...new Map(serverMessages.map((message) => [message.id, message])).values(),
  ]
  for (const turn of local) {
    if (turn.conversationId !== conversationId) continue
    if (
      !turn.runId ||
      !messages.some((message) => message.runId === turn.runId && message.role === 'USER')
    ) {
      messages.push({
        id: turn.clientMessageId,
        runId: turn.runId || turn.clientMessageId,
        role: 'USER',
        content: turn.message,
        sequenceNumber: Number.MAX_SAFE_INTEGER,
        createdAt: '',
      })
    }
  }
  messages.sort((a, b) => a.sequenceNumber - b.sequenceNumber)
  const runIds = [
    ...new Set([
      ...serverMessages.map((message) => message.runId),
      ...local
        .filter((turn) => turn.conversationId === conversationId && turn.runId)
        .map((turn) => turn.runId!),
    ]),
  ]
  const runQueries = useQueries({
    queries: runIds.map((id) => ({
      queryKey: aiKeys.run(user, id),
      queryFn: ({ signal }: { signal: AbortSignal }) => aiApi.run(user, id, signal),
      enabled: open && !busy,
      retry: false,
      refetchInterval: (query: { state: { data: ChatRun | undefined } }) => {
        if (!pollStarted.current.has(id)) pollStarted.current.set(id, Date.now())
        return query.state.data &&
          isRunning(query.state.data) &&
          Date.now() - pollStarted.current.get(id)! < 180_000
          ? 2000
          : (false as const)
      },
    })),
  })
  const runs = new Map(runIds.map((id, index) => [id, runQueries[index]]))
  const serverBusy = runQueries.some((query) => query.data && isRunning(query.data))

  function remember(value: PendingRequest | null) {
    setPending(value)
    writePending(owner, value)
  }

  async function execute(request: PendingRequest) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    let latest = request
    remember(latest)
    function event(event: ChatEvent) {
      if (controller.signal.aborted) return
      if (event.runId && event.conversationId) {
        latest = { ...latest, runId: event.runId, conversationId: event.conversationId }
        remember(latest)
        setConversationId(event.conversationId)
        setLocal((turns) =>
          turns.map((turn) => (turn.clientMessageId === request.clientMessageId ? latest : turn)),
        )
      }
    }
    try {
      const result = await sendChat(user, request, controller.signal, event, request.runId)
      controller.signal.throwIfAborted()
      client.setQueryData(aiKeys.run(user, result.runId), result)
      setConversationId(result.conversationId)
      setLocal((turns) =>
        turns.map((turn) =>
          turn.clientMessageId === request.clientMessageId
            ? { ...turn, runId: result.runId, conversationId: result.conversationId }
            : turn,
        ),
      )
      remember(null)
      void client.invalidateQueries({ queryKey: aiKeys.messages(user, result.conversationId) })
      void client.invalidateQueries({ queryKey: aiKeys.conversations(user) })
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(aiError(cause))
        if (
          !latest.runId &&
          cause instanceof ApiError &&
          cause.status >= 400 &&
          cause.status < 500
        ) {
          remember(null)
          setLocal((turns) =>
            turns.filter((turn) => turn.clientMessageId !== request.clientMessageId),
          )
        }
      }
    } finally {
      if (active.current === controller) {
        active.current = null
        setBusy(false)
      }
    }
  }
  function send(message: string) {
    if (active.current || pending || serverBusy || !message.trim() || message.trim().length > 20000)
      return false
    const request: PendingRequest = {
      conversationId,
      clientMessageId: crypto.randomUUID(),
      message: message.trim(),
    }
    setLocal((turns) => [...turns, request])
    void execute(request)
    return true
  }
  function stop() {
    active.current?.abort()
    active.current = null
    setBusy(false)
    setError(
      'Đã dừng chờ phản hồi. Yêu cầu có thể vẫn đang xử lý trên hệ thống; kiểm tra lại để nhận kết quả.',
    )
  }
  function select(id: string | null) {
    if (active.current || pending) return
    setConversationId(id)
    setLocal([])
    setError('')
  }
  // A recovered history run can complete through polling while an interrupted
  // local request remains available. Clear it only once its terminal result is known.
  const pendingRun = pending?.runId ? runs.get(pending.runId)?.data : undefined
  useEffect(() => {
    if (pendingRun && !isRunning(pendingRun) && !active.current) {
      setPending(null)
      writePending(owner, null)
      setError('')
      void client.invalidateQueries({ queryKey: aiKeys.messages(user, pendingRun.conversationId) })
      void client.invalidateQueries({ queryKey: aiKeys.conversations(user) })
    }
  }, [pendingRun, owner, client, user])
  return {
    conversationId,
    conversations,
    metadata,
    history,
    messages,
    runs,
    busy,
    serverBusy,
    loadingConversation:
      Boolean(conversationId) &&
      (history.isPending || metadata.isPending || runQueries.some((query) => query.isPending)),
    pending,
    error,
    send,
    stop,
    select,
    retry: () => pending && void execute(pending),
    startNew: () => {
      if (active.current) return
      remember(null)
      setConversationId(null)
      setLocal([])
      setError('')
    },
  }
}
