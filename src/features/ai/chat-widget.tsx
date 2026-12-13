import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  History,
  MessageCircle,
  Minus,
  Plus,
  Sparkles,
  Square,
} from 'lucide-react'
import { useAuth } from '@/shared/auth/use-auth'
import { session } from '@/shared/auth/session'
import { restoreSession } from '@/shared/api/client'
import { aiError, isRunning } from './api'
import { ActionCard } from './action-card'
import { useChat } from './use-chat'
import './chat-widget.css'

// Model content stays React text. No model-supplied HTML, event handlers or URLs
// are inserted into the DOM. These small inline styles cover common replies.
function Reply({ text }: { text: string }) {
  return (
    <div className="ai-reply">
      {text
        .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
        .map((part, index) =>
          part.startsWith('**') ? (
            <strong key={index}>{part.slice(2, -2)}</strong>
          ) : part.startsWith('`') ? (
            <code key={index}>{part.slice(1, -1)}</code>
          ) : (
            <Fragment key={index}>{part}</Fragment>
          ),
        )}
    </div>
  )
}

export function ChatWidget() {
  const auth = useAuth()
  const [open, setOpen] = useState(false)
  const launcher = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const wasOpen = useRef(false)
  const close = () => {
    setOpen(false)
  }
  useEffect(() => {
    if (open) panel.current?.focus()
    else if (wasOpen.current) launcher.current?.focus()
    wasOpen.current = open
  }, [open, auth.status])
  const owner = auth.user ? auth.user.id + ':' + session.getSessionId() : ''
  return (
    <>
      <button
        ref={launcher}
        type="button"
        className="ai-launcher"
        hidden={open}
        aria-label="Mở trợ lý Sân Việt"
        aria-expanded={open}
        aria-controls="sanviet-ai-panel"
        onClick={() => setOpen(true)}
      >
        <MessageCircle size={23} aria-hidden="true" />
      </button>
      <div
        ref={panel}
        id="sanviet-ai-panel"
        className="ai-panel"
        role="dialog"
        aria-modal="false"
        aria-labelledby="sanviet-ai-title"
        tabIndex={-1}
        hidden={!open}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            close()
          }
        }}
      >
        <header className="ai-header">
          <span className="ai-bot-mark">
            <Sparkles size={23} aria-hidden="true" />
          </span>
          <div>
            <h2 id="sanviet-ai-title">
              Trợ lý Sân Việt <span>AI</span>
            </h2>
          </div>
          <button
            type="button"
            className="ai-icon-button"
            aria-label="Thu gọn chatbot"
            onClick={close}
          >
            <Minus size={20} aria-hidden="true" />
          </button>
        </header>
        {auth.status === 'authenticated' && auth.user ? (
          <AuthenticatedChat
            key={owner}
            user={auth.user.id}
            owner={owner}
            customer={auth.user.roles.includes('CUSTOMER')}
            open={open}
          />
        ) : (
          <div className="ai-gate">
            <span className="ai-welcome-icon">
              <MessageCircle size={30} aria-hidden="true" />
            </span>
            <h3>Sân phù hợp, ngay trong cuộc trò chuyện.</h3>
            <p>Đăng nhập để tìm sân, tra cứu lịch đặt và nhận hỗ trợ từ trợ lý của bạn.</p>
            {auth.status === 'restoring' ? (
              <p role="status">Đang khôi phục phiên đăng nhập…</p>
            ) : auth.status === 'restore-unavailable' ? (
              <button className="ai-primary" onClick={() => void restoreSession()}>
                Thử khôi phục phiên
              </button>
            ) : (
              <a className="ai-primary" href="/login">
                Đăng nhập để trò chuyện <ArrowUp size={16} aria-hidden="true" />
              </a>
            )}
            <small>Lịch sử hội thoại được lưu riêng cho tài khoản của bạn.</small>
          </div>
        )}
      </div>
    </>
  )
}

function AuthenticatedChat({
  user,
  owner,
  customer,
  open,
}: {
  user: string
  owner: string
  customer: boolean
  open: boolean
}) {
  const chat = useChat(user, owner, open)
  const [view, setView] = useState<'chat' | 'history'>('chat')
  const [draft, setDraft] = useState('')
  const [away, setAway] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const previousConversation = useRef(chat.conversationId)
  const lastMessage = chat.messages.at(-1)
  const lastRun = lastMessage ? chat.runs.get(lastMessage.runId)?.data : undefined
  const changed = lastMessage?.id + ':' + lastRun?.status + ':' + chat.busy + ':' + chat.serverBusy
  useEffect(() => {
    if (previousConversation.current !== chat.conversationId) {
      previousConversation.current = chat.conversationId
      setAway(false)
    }
    if (!away && open && view === 'chat')
      viewport.current?.scrollTo?.({ top: viewport.current.scrollHeight, behavior: 'instant' })
  }, [changed, chat.conversationId, open, view, away])
  const locked = chat.busy || Boolean(chat.pending) || chat.serverBusy
  const invalid = draft.trim().length > 20000
  const unreadable = Boolean(chat.conversationId) && (chat.history.isError || chat.metadata.isError)
  function submit() {
    if (locked || unreadable || chat.loadingConversation || invalid) return
    if (chat.send(draft)) {
      setDraft('')
      setAway(false)
      composer.current?.focus()
    }
  }
  const suggestions = [
    ['Tìm sân phù hợp', 'Giúp tôi tìm sân thể thao phù hợp.'],
    ['Xem lịch đặt của tôi', 'Cho tôi xem các lịch đặt sân sắp tới.'],
    ['Hỗ trợ thanh toán', 'Hướng dẫn tôi thanh toán lượt đặt sân.'],
  ]
  function failure(error: unknown, retry: () => void): ReactNode {
    return (
      <div className="ai-load-error" role="alert">
        <p>{aiError(error)}</p>
        <button className="ai-text-link" onClick={retry}>
          Thử tải lại
        </button>
      </div>
    )
  }
  return (
    <>
      <nav className="ai-toolbar" aria-label="Điều hướng trợ lý">
        <button
          type="button"
          className={view === 'history' ? 'ai-text-link' : 'ai-text-link ai-history-toggle'}
          aria-label={view === 'history' ? 'Quay lại trò chuyện' : 'Lịch sử hội thoại'}
          title={view === 'history' ? 'Quay lại trò chuyện' : 'Lịch sử hội thoại'}
          onClick={() => setView(view === 'history' ? 'chat' : 'history')}
        >
          {view === 'history' ? (
            <ArrowLeft size={15} aria-hidden="true" />
          ) : (
            <History size={15} aria-hidden="true" />
          )}
          {view === 'history' && 'Quay lại trò chuyện'}
        </button>
        <button
          type="button"
          className="ai-text-link"
          disabled={chat.busy || Boolean(chat.pending)}
          onClick={() => {
            chat.select(null)
            setView('chat')
            setDraft('')
            composer.current?.focus()
          }}
        >
          <Plus size={15} aria-hidden="true" />
          Hội thoại mới
        </button>
      </nav>
      {view === 'history' ? (
        <div className="ai-history">
          <h3>Cuộc trò chuyện của bạn</h3>
          <p className="ai-note">Tiếp tục từ nơi bạn đã dừng lại.</p>
          {chat.conversations.isPending && <p role="status">Đang tải hội thoại…</p>}
          {chat.conversations.isError &&
            failure(chat.conversations.error, () => void chat.conversations.refetch())}
          {chat.conversations.data?.pages
            .flatMap((page) => page.items)
            .map((conversation) => (
              <button
                type="button"
                className="ai-history-item"
                key={conversation.id}
                disabled={locked}
                onClick={() => {
                  chat.select(conversation.id)
                  setView('chat')
                  setDraft('')
                }}
              >
                <MessageCircle size={18} aria-hidden="true" />
                <span>
                  <strong>
                    Hội thoại {new Date(conversation.createdAt).toLocaleDateString('vi-VN')}
                  </strong>
                  <small>Cập nhật {new Date(conversation.updatedAt).toLocaleString('vi-VN')}</small>
                </span>
                {chat.conversationId === conversation.id && (
                  <Check size={16} aria-label="Đang mở" />
                )}
              </button>
            ))}
          {chat.conversations.data?.pages[0]?.items.length === 0 && (
            <p className="ai-history-empty">
              Bạn chưa có hội thoại nào. Bắt đầu bằng một câu hỏi nhé.
            </p>
          )}
          {chat.conversations.hasNextPage && (
            <button
              className="ai-secondary"
              disabled={chat.conversations.isFetchingNextPage}
              onClick={() => void chat.conversations.fetchNextPage()}
            >
              Xem thêm hội thoại
            </button>
          )}
          {locked && (
            <p className="ai-note">
              Quay lại cuộc trò chuyện hiện tại để nhận hoặc kiểm tra kết quả trước khi chuyển hội
              thoại.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="ai-transcript-region">
            <div
              ref={viewport}
              className="ai-transcript"
              onScroll={() => {
                const element = viewport.current
                if (element)
                  setAway(element.scrollHeight - element.scrollTop - element.clientHeight > 100)
              }}
            >
              {chat.history.hasNextPage && (
                <button
                  className="ai-older ai-secondary"
                  disabled={chat.history.isFetchingNextPage}
                  onClick={async () => {
                    const element = viewport.current
                    const height = element?.scrollHeight || 0
                    await chat.history.fetchNextPage()
                    requestAnimationFrame(() => {
                      if (element) element.scrollTop += element.scrollHeight - height
                    })
                  }}
                >
                  Tải tin nhắn trước
                </button>
              )}
              {chat.conversationId && chat.history.isPending && (
                <p className="ai-note" role="status">
                  Đang tải tin nhắn…
                </p>
              )}
              {unreadable &&
                failure(chat.history.error || chat.metadata.error, () => {
                  void chat.history.refetch()
                  void chat.metadata.refetch()
                })}
              {!chat.conversationId && chat.messages.length === 0 && (
                <div className="ai-welcome">
                  <span className="ai-welcome-icon">
                    <Sparkles size={29} aria-hidden="true" />
                  </span>
                  <span className="ai-eyebrow">NGƯỜI BẠN ĐỒNG HÀNH TRÊN SÂN</span>
                  <h3>
                    Hôm nay bạn
                    <br />
                    muốn chơi môn gì?
                  </h3>
                  <p>Mình giúp bạn tìm sân, xem lịch trống và chuẩn bị lượt đặt phù hợp.</p>
                  <div className="ai-suggestions">
                    {suggestions.map(([label, prompt]) => (
                      <button
                        type="button"
                        disabled={locked}
                        key={label}
                        onClick={() => {
                          setDraft(prompt)
                          composer.current?.focus()
                        }}
                      >
                        {label}
                        <ArrowUp size={15} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div
                className="ai-messages"
                role="log"
                aria-label="Tin nhắn trò chuyện"
                aria-live="polite"
                aria-relevant="additions text"
              >
                {chat.messages.map((message, index) => {
                  const query = chat.runs.get(message.runId)
                  const run = query?.data
                  const lastInRun = !chat.messages
                    .slice(index + 1)
                    .some((item) => item.runId === message.runId)
                  const hasReply = chat.messages.some(
                    (item) => item.runId === message.runId && item.role === 'ASSISTANT',
                  )
                  return (
                    <Fragment key={message.id}>
                      <div className={'ai-message ai-message-' + message.role.toLowerCase()}>
                        <span className="ai-message-author">
                          {message.role === 'USER' ? 'Bạn' : 'Sân Việt AI'}
                        </span>
                        <Reply text={message.content} />
                      </div>
                      {lastInRun &&
                        query?.isError &&
                        failure(query.error, () => void query.refetch())}
                      {lastInRun && run && (
                        <>
                          {!hasReply && run.message && (
                            <div className="ai-message ai-message-assistant">
                              <span className="ai-message-author">Sân Việt AI</span>
                              <Reply text={run.message} />
                            </div>
                          )}
                          {run.status === 'FAILED' && (
                            <p className="ai-error" role="alert">
                              {aiError(run.errorCode || 'AI_CHAT_FAILED')}
                            </p>
                          )}
                          {run.status === 'CANCELLED' && (
                            <p className="ai-note">
                              Yêu cầu đã được hủy trên hệ thống. Bạn có thể gửi tin nhắn mới.
                            </p>
                          )}
                          {isRunning(run) && !chat.busy && (
                            <div className="ai-note">
                              <button
                                className="ai-text-link"
                                onClick={() => void query?.refetch()}
                              >
                                Cập nhật phản hồi
                              </button>
                            </div>
                          )}
                          {open &&
                            run.actions.map((action) => (
                              <ActionCard
                                key={action.actionId}
                                proposal={action}
                                user={user}
                                customer={customer}
                              />
                            ))}
                        </>
                      )}
                    </Fragment>
                  )
                })}
              </div>
              {(chat.busy || chat.serverBusy) && (
                <div className="ai-progress" role="status">
                  <span>Đang chạy</span>
                  <span className="ai-typing-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                </div>
              )}
            </div>
            {away && (
              <button
                type="button"
                className="ai-jump ai-secondary"
                aria-label="Tin nhắn mới nhất"
                title="Tin nhắn mới nhất"
                onClick={() => {
                  setAway(false)
                  viewport.current?.scrollTo?.({
                    top: viewport.current.scrollHeight,
                    behavior: 'instant',
                  })
                }}
              >
                <ArrowDown size={14} aria-hidden="true" />
              </button>
            )}
          </div>
          {(chat.error || (chat.pending && !chat.busy)) && (
            <div className="ai-recovery">
              <p role="status">
                {chat.error ||
                  'Có một yêu cầu chưa nhận được kết quả. Kiểm tra lại để tiếp tục trò chuyện.'}
              </p>
              {chat.pending && !chat.busy && (
                <div className="ai-recovery-actions">
                  <button className="ai-text-link" onClick={chat.retry}>
                    Kiểm tra / thử lại yêu cầu
                  </button>
                  <button className="ai-text-link" onClick={chat.startNew}>
                    Bắt đầu hội thoại khác
                  </button>
                </div>
              )}
            </div>
          )}
          <form
            className="ai-composer"
            onSubmit={(event) => {
              event.preventDefault()
              submit()
            }}
          >
            <label className="ai-sr-only" htmlFor="ai-message-input">
              Tin nhắn cho trợ lý
            </label>
            <div className={'ai-input-box' + (invalid ? ' ai-input-invalid' : '')}>
              <textarea
                ref={composer}
                id="ai-message-input"
                rows={2}
                value={draft}
                placeholder={locked ? 'Đang chờ kết quả yêu cầu…' : 'Nhắn cho trợ lý Sân Việt…'}
                aria-invalid={invalid}
                aria-describedby={invalid || draft.length > 18000 ? 'ai-composer-hint' : undefined}
                disabled={locked || unreadable || chat.loadingConversation}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault()
                    submit()
                  }
                }}
              />
              {chat.busy ? (
                <button
                  type="button"
                  className="ai-send ai-stop"
                  aria-label="Dừng chờ phản hồi"
                  onClick={chat.stop}
                >
                  <Square size={16} aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="submit"
                  className="ai-send"
                  aria-label="Gửi tin nhắn"
                  disabled={
                    locked || unreadable || chat.loadingConversation || invalid || !draft.trim()
                  }
                >
                  <ArrowUp size={19} aria-hidden="true" />
                </button>
              )}
            </div>
            {(invalid || draft.length > 18000) && (
              <p
                id="ai-composer-hint"
                className={'ai-composer-hint' + (invalid ? ' ai-error' : '')}
              >
                {invalid
                  ? 'Tin nhắn tối đa 20.000 ký tự.'
                  : `${draft.length.toLocaleString('vi-VN')} / 20.000 ký tự`}
              </p>
            )}
          </form>
        </>
      )}
    </>
  )
}
