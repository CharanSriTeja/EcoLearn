import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronUp,
  Leaf,
  Maximize2,
  MessageCircle,
  Minimize2,
  RotateCcw,
  X,
} from 'lucide-react';
import { ChatPanel } from './ChatPanel.jsx';
import {
  createConversation,
  fetchConversationMessages,
  fetchConversations,
} from './chatApi.js';

const ChatBot = () => {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const hasHydratedRef = useRef(false);

  const hydrateLatestConversation = useCallback(async () => {
    setIsLoadingHistory(true);
    setHistoryError('');
    try {
      const list = await fetchConversations();
      if (list.length > 0) {
        const latestId = list[0].id;
        setConversationId(latestId);
        const data = await fetchConversationMessages(latestId);
        setMessages(data.messages);
      } else {
        setConversationId(null);
        setMessages([]);
      }
      hasHydratedRef.current = true;
    } catch (err) {
      setHistoryError(
        err?.response?.data?.error || err?.message || 'Could not load recent chat history.'
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const handleToggleOpen = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next && !hasHydratedRef.current) {
        hydrateLatestConversation();
      }
      return next;
    });
    setIsMinimized(false);
  };

  const handleEnsureConversation = async () => {
    if (conversationId) return conversationId;
    const created = await createConversation();
    setConversationId(created.id);
    hasHydratedRef.current = true;
    return created.id;
  };

  const handleResetChat = async () => {
    if (isLoading || isLoadingHistory) return;
    setHistoryError('');
    try {
      const created = await createConversation();
      setConversationId(created.id);
      setMessages([]);
      hasHydratedRef.current = true;
    } catch (err) {
      setHistoryError(
        err?.response?.data?.error || err?.message || 'Could not start a new chat.'
      );
    }
  };

  const handleEnlarge = () => {
    setIsOpen(false);
    navigate('/chat', {
      state: conversationId ? { conversationId } : undefined,
    });
  };

  if (!isOpen) {
    return (
      <div className="fixed bottom-4 right-4 z-modal sm:bottom-6 sm:right-6">
        <button
          type="button"
          onClick={handleToggleOpen}
          aria-label="Open EcoGuide AI assistant"
          className="group inline-flex h-14 w-14 items-center justify-center rounded-full border-2 border-surface bg-primary text-on-primary shadow-eco-lg transition-transform duration-150 hover:scale-105 hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 motion-reduce:transition-none motion-reduce:hover:scale-100"
        >
          <MessageCircle className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="EcoGuide AI Assistant"
      className={
        isMinimized
          ? 'fixed bottom-4 right-4 z-modal flex w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-eco-lg sm:bottom-6 sm:right-6'
          : 'fixed bottom-3 right-3 z-modal flex h-[min(36rem,calc(100dvh-1.5rem))] w-[calc(100vw-1.5rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-eco-lg sm:bottom-6 sm:right-6 sm:w-[24rem]'
      }
    >
      <header className="flex shrink-0 items-center justify-between gap-2 bg-primary px-3 py-2 text-on-primary">
        <div className="flex min-w-0 items-center gap-2.5 pl-1">
          <span
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface/20 text-on-primary"
            aria-hidden="true"
          >
            <Leaf className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate font-display text-sm font-bold leading-tight text-on-primary">
              EcoGuide
            </h2>
            <p className="truncate text-xs text-on-primary/85">
              Environmental Tutor
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={handleResetChat}
            title="Start a new chat"
            aria-label="Start a new chat"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-on-primary/90 transition-colors hover:bg-surface/15 hover:text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-primary motion-reduce:transition-none"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleEnlarge}
            title="Open full-page chat"
            aria-label="Open full-page chat"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-on-primary/90 transition-colors hover:bg-surface/15 hover:text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-primary motion-reduce:transition-none"
          >
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsMinimized((prev) => !prev)}
            title={isMinimized ? 'Expand chat panel' : 'Minimize chat panel'}
            aria-label={isMinimized ? 'Expand chat panel' : 'Minimize chat panel'}
            aria-expanded={!isMinimized}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-on-primary/90 transition-colors hover:bg-surface/15 hover:text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-primary motion-reduce:transition-none"
          >
            {isMinimized ? (
              <ChevronUp className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            title="Close chat"
            aria-label="Close chat"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-on-primary/90 transition-colors hover:bg-surface/15 hover:text-on-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-primary motion-reduce:transition-none"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {!isMinimized && (
        <ChatPanel
          conversationId={conversationId}
          onEnsureConversation={handleEnsureConversation}
          messages={messages}
          setMessages={setMessages}
          isLoading={isLoading}
          setIsLoading={setIsLoading}
          isLoadingHistory={isLoadingHistory}
          historyError={historyError}
          onRetryHistory={hydrateLatestConversation}
          variant="widget"
          autoFocusInput
        />
      )}
    </aside>
  );
};

export default ChatBot;
