import React, { useEffect, useId, useRef, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Alert, Button, Skeleton } from '../ui/index.js';
import {
  WELCOME_MESSAGE,
  formatTimestamp,
  streamChatMessage,
} from './chatApi.js';

/**
 * Shared EcoGuide chat thread + composer used in both the floating widget and full-page /chat.
 */
export function ChatPanel({
  conversationId,
  onEnsureConversation,
  onConversationUpdated,
  messages,
  setMessages,
  isLoading,
  setIsLoading,
  isLoadingHistory = false,
  historyError = '',
  onRetryHistory = null,
  variant = 'widget',
  autoFocusInput = false,
}) {
  const [inputMessage, setInputMessage] = useState('');
  const [streamStage, setStreamStage] = useState('');
  const scrollContainerRef = useRef(null);
  const inputRef = useRef(null);
  const streamAbortRef = useRef(null);
  const inputId = useId();
  const isPage = variant === 'page';

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, [conversationId]);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages, isLoading, isLoadingHistory]);

  useEffect(() => {
    if (autoFocusInput) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [autoFocusInput, conversationId]);

  const sendMessage = async (overrideText) => {
    const rawText = typeof overrideText === 'string' ? overrideText : inputMessage;
    const currentInput = rawText.trim();
    if (!currentInput || isLoading || isLoadingHistory) return;

    const history = messages
      .filter((msg) => msg.id !== WELCOME_MESSAGE.id && !msg.isError)
      .slice(-6)
      .map((msg) => ({
        role: msg.sender === 'user' ? 'student' : 'tutor',
        content: msg.text,
      }));

    if (typeof overrideText !== 'string') {
      setInputMessage('');
    }
    setIsLoading(true);

    let activeConvId = conversationId;
    try {
      if (!activeConvId && typeof onEnsureConversation === 'function') {
        activeConvId = await onEnsureConversation();
      }
    } catch (convErr) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          text:
            convErr?.response?.data?.error ||
            convErr?.message ||
            'Could not start a new conversation right now.',
          sender: 'bot',
          isError: true,
          sources: [],
          followUps: [],
          created_at: new Date().toISOString(),
        },
      ]);
      setIsLoading(false);
      return;
    }

    const stamp = Date.now();
    const userMessage = {
      id: `user-${stamp}`,
      text: currentInput,
      sender: 'user',
      sources: [],
      followUps: [],
      created_at: new Date().toISOString(),
    };
    const botMsgId = `bot-${stamp + 1}`;
    const streamingBotPlaceholder = {
      id: botMsgId,
      text: '',
      sender: 'bot',
      sources: [],
      followUps: [],
      isStreaming: true,
      created_at: null,
    };

    setMessages((prev) => [...prev, userMessage, streamingBotPlaceholder]);
    setStreamStage('retrieving');

    const abortController = new AbortController();
    streamAbortRef.current = abortController;

    let resolvedConvId = activeConvId;
    let latestConversation = null;

    try {
      const doneData = await streamChatMessage({
        message: currentInput,
        conversationId: activeConvId,
        history,
        signal: abortController.signal,
        onEvent: (event) => {
          if (event.type === 'meta') {
            if (event.conversation_id) resolvedConvId = event.conversation_id;
            if (event.conversation) latestConversation = event.conversation;
          } else if (event.type === 'status') {
            setStreamStage(event.stage || '');
          } else if (event.type === 'sources') {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId
                  ? { ...m, sources: Array.isArray(event.sources) ? event.sources : m.sources }
                  : m
              )
            );
          } else if (event.type === 'token' && typeof event.token === 'string') {
            setStreamStage('generating');
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId ? { ...m, text: `${m.text}${event.token}` } : m
              )
            );
          } else if (event.type === 'done') {
            if (event.conversation_id) resolvedConvId = event.conversation_id;
            if (event.conversation) latestConversation = event.conversation;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === botMsgId
                  ? {
                      ...m,
                      text: event.reply || m.text || 'Sorry, I could not generate a response.',
                      sources: Array.isArray(event.sources) ? event.sources : m.sources,
                      followUps: Array.isArray(event.followUps) ? event.followUps : [],
                      enoughContext: event.enoughContext,
                      isStreaming: false,
                      created_at: new Date().toISOString(),
                    }
                  : m
              )
            );
          }
        },
      });

      if (doneData?.conversation) {
        latestConversation = doneData.conversation;
      }
      if (doneData?.conversation_id) {
        resolvedConvId = doneData.conversation_id;
      }

      if (typeof onConversationUpdated === 'function') {
        onConversationUpdated(latestConversation, resolvedConvId, currentInput);
      }
    } catch (error) {
      if (error?.name === 'AbortError') {
        return;
      }
      console.error('Error streaming message:', error);
      const errText =
        error?.message ||
        "Sorry, I'm having trouble connecting right now. Please try again later.";
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                text: m.text ? `${m.text}\n\n_${errText}_` : errText,
                isError: !m.text,
                isStreaming: false,
                created_at: new Date().toISOString(),
              }
            : m
        )
      );
    } finally {
      if (streamAbortRef.current === abortController) {
        streamAbortRef.current = null;
      }
      setStreamStage('');
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const renderedMessages =
    !isLoadingHistory && !historyError && messages.length === 0
      ? [WELCOME_MESSAGE]
      : messages;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-surface text-text">
      <div
        ref={scrollContainerRef}
        aria-live="polite"
        className={[
          'flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain',
          isPage ? 'px-4 py-5 sm:px-6' : 'p-4',
        ].join(' ')}
      >
        {isLoadingHistory ? (
          <div className="space-y-4" role="status" aria-label="Loading conversation messages">
            <div className="flex justify-end">
              <Skeleton variant="text" className="h-12 w-2/3 rounded-card" />
            </div>
            <div className="flex justify-start">
              <Skeleton variant="text" className="h-24 w-4/5 rounded-card" />
            </div>
            <div className="flex justify-end">
              <Skeleton variant="text" className="h-10 w-1/2 rounded-card" />
            </div>
          </div>
        ) : historyError ? (
          <div className="space-y-3">
            <Alert tone="danger" title="Unable to load messages">
              {historyError}
            </Alert>
            {onRetryHistory && (
              <Button type="button" variant="secondary" size="sm" onClick={onRetryHistory}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry</span>
              </Button>
            )}
          </div>
        ) : (
          renderedMessages.map((msg, index) => {
            const isUser = msg.sender === 'user';
            const timeLabel = formatTimestamp(msg.created_at);
            const showPendingDots = Boolean(msg.isStreaming && !msg.text);

            return (
              <div
                key={msg.id}
                className={['flex', isUser ? 'justify-end' : 'justify-start'].join(' ')}
              >
                <div
                  className={[
                    'rounded-card px-4 py-2.5 text-sm sm:text-base leading-relaxed break-words',
                    isPage ? 'max-w-[88%] sm:max-w-[78%]' : 'max-w-[82%]',
                    '[&_p]:m-0 [&_p+p]:mt-2 [&_ul]:my-1.5 [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:pl-5 [&_code]:rounded [&_code]:bg-black/10 [&_code]:px-1',
                    isUser
                      ? 'rounded-br-sm bg-primary text-on-primary shadow-eco-sm'
                      : msg.isError
                        ? 'rounded-bl-sm border border-danger/35 bg-danger-soft text-on-danger-soft'
                        : 'rounded-bl-sm border border-border-subtle bg-surface-muted text-text',
                  ].join(' ')}
                >
                  {showPendingDots ? (
                    <div
                      role="status"
                      aria-label="EcoGuide is thinking"
                      className="flex items-center gap-2 py-0.5 text-sm font-medium text-text-muted"
                    >
                      <span className="inline-flex items-center gap-1.5" aria-hidden="true">
                        <span className="h-2 w-2 rounded-full bg-primary motion-safe:animate-bounce" />
                        <span className="h-2 w-2 rounded-full bg-primary motion-safe:animate-pulse" />
                        <span className="h-2 w-2 rounded-full bg-primary motion-safe:animate-bounce" />
                      </span>
                      <span>
                        {streamStage === 'generating'
                          ? 'Writing response...'
                          : 'Searching NCERT chapters...'}
                      </span>
                    </div>
                  ) : (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                  )}

                  {!isUser && Array.isArray(msg.sources) && msg.sources.length > 0 && (
                    <details className="mt-2.5 border-t border-border-subtle pt-2 text-xs sm:text-sm">
                      <summary className="cursor-pointer select-none font-semibold text-primary hover:underline">
                        Sources ({msg.sources.length})
                      </summary>
                      <ul className="m-0 mt-1.5 flex list-none flex-col gap-1 pl-0">
                        {msg.sources.map((src, srcIndex) => {
                          const num = src.n ?? srcIndex + 1;
                          const label =
                            src.breadcrumb ||
                            [src.chapter, src.source].filter(Boolean).join(' > ') ||
                            'NCERT Source';
                          const page =
                            src.page_label ||
                            src.page ||
                            (src.page_start ? `${src.page_start}` : '?');
                          return (
                            <li
                              key={`${msg.id}-${num}-${src.chunk_id || label}`}
                              className="leading-snug text-text"
                            >
                              <span className="font-bold text-primary">[{num}]</span>{' '}
                              <span>{label}</span>{' '}
                              <span className="text-text-muted">(p.{page})</span>
                            </li>
                          );
                        })}
                      </ul>
                    </details>
                  )}

                  {!isUser &&
                    index === renderedMessages.length - 1 &&
                    !isLoading &&
                    Array.isArray(msg.followUps) &&
                    msg.followUps.length > 0 && (
                      <div className="mt-2.5 flex flex-col gap-1.5">
                        {msg.followUps.map((q) => (
                          <button
                            key={q}
                            type="button"
                            onClick={() => sendMessage(q)}
                            className="min-h-11 rounded-control border border-border bg-surface px-3 py-2 text-left text-xs sm:text-sm font-medium text-primary hover:bg-primary-soft hover:text-on-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {q}
                          </button>
                        ))}
                      </div>
                    )}

                  {timeLabel && (
                    <div
                      className={[
                        'mt-1.5 text-[11px] leading-none',
                        isUser ? 'text-on-primary/75' : 'text-text-muted',
                      ].join(' ')}
                    >
                      {timeLabel}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

      </div>

      <div
        className={[
          'flex shrink-0 items-end gap-2 border-t border-border-subtle bg-surface-muted',
          isPage ? 'px-4 py-3 sm:px-6' : 'p-3',
        ].join(' ')}
      >
        <label htmlFor={inputId} className="sr-only">
          Ask EcoGuide a science question
        </label>
        <textarea
          ref={inputRef}
          id={inputId}
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask EcoGuide a science question..."
          disabled={isLoading || isLoadingHistory}
          rows={1}
          className="min-h-11 max-h-28 flex-1 resize-none rounded-control border border-border bg-surface px-3.5 py-2.5 text-base text-text caret-primary placeholder:text-text-muted focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => sendMessage()}
          disabled={isLoading || isLoadingHistory || !inputMessage.trim()}
          aria-label="Send message"
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control bg-primary text-on-primary shadow-eco-sm transition-colors duration-150 motion-reduce:transition-none hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Send size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default ChatPanel;
