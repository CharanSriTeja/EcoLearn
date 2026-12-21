import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  ClipboardCheck,
  Home,
  Leaf,
  MessageSquare,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Trophy,
  User,
} from 'lucide-react';
import AppShell from '../components/layout/AppShell.jsx';
import { Alert, Button } from '../components/ui/index.js';
import UserContext from '../context/UserContext.jsx';
import { ChatPanel } from '../components/ChatBot/ChatPanel.jsx';
import { buildStudyNavItems, performLogout } from './study/studyNav';
import { ConversationSidebar } from '../components/ChatBot/ConversationSidebar.jsx';
import {
  createConversation,
  deleteConversation,
  fetchConversationMessages,
  fetchConversations,
  sortConversationsByRecent,
} from '../components/ChatBot/chatApi.js';

export default function ChatPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { studentData } = useContext(UserContext) || {};

  const requestedConvId = location.state?.conversationId || null;

  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);

  const [isLoadingConversations, setIsLoadingConversations] = useState(true);
  const [conversationsError, setConversationsError] = useState('');
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [messagesError, setMessagesError] = useState('');
  const [isCreatingChat, setIsCreatingChat] = useState(false);
  const [actionError, setActionError] = useState('');
  const [isSending, setIsSending] = useState(false);

  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const messageRequestSeqRef = useRef(0);

  const studentBand = studentData?.band || 'explorer';

  const navItems = buildStudyNavItems(performLogout);

  const loadMessagesForConversation = useCallback(async (conversationId) => {
    const reqSeq = ++messageRequestSeqRef.current;
    setActiveConversationId(conversationId);
    setMessages([]);
    setMessagesError('');
    setIsLoadingMessages(true);

    try {
      const data = await fetchConversationMessages(conversationId);
      if (messageRequestSeqRef.current !== reqSeq) return;
      setMessages(data.messages);
      if (data.conversation) {
        setConversations((prev) =>
          sortConversationsByRecent(
            prev.map((item) =>
              item.id === data.conversation.id ? { ...item, ...data.conversation } : item
            )
          )
        );
      }
    } catch (err) {
      if (messageRequestSeqRef.current !== reqSeq) return;
      setMessagesError(
        err?.response?.data?.error ||
          err?.message ||
          'Failed to load conversation messages.'
      );
    } finally {
      if (messageRequestSeqRef.current === reqSeq) {
        setIsLoadingMessages(false);
      }
    }
  }, []);

  const loadAllConversations = useCallback(
    async (preferredId = null) => {
      setIsLoadingConversations(true);
      setConversationsError('');
      try {
        const list = await fetchConversations();
        setConversations(list);

        if (list.length === 0) {
          messageRequestSeqRef.current += 1;
          setActiveConversationId(null);
          setMessages([]);
          setIsLoadingMessages(false);
          return;
        }

        const targetId =
          preferredId && list.some((c) => c.id === preferredId)
            ? preferredId
            : list[0].id;
        await loadMessagesForConversation(targetId);
      } catch (err) {
        setConversationsError(
          err?.response?.data?.error ||
            err?.message ||
            'Failed to load conversation history.'
        );
      } finally {
        setIsLoadingConversations(false);
      }
    },
    [loadMessagesForConversation]
  );

  useEffect(() => {
    loadAllConversations(requestedConvId);
  }, [loadAllConversations, requestedConvId]);

  const handleSelectConversation = useCallback(
    (conversationId) => {
      if (conversationId === activeConversationId && !messagesError) return;
      setActionError('');
      loadMessagesForConversation(conversationId);
    },
    [activeConversationId, loadMessagesForConversation, messagesError]
  );

  const handleCreateConversation = useCallback(async () => {
    setIsCreatingChat(true);
    setActionError('');
    try {
      const created = await createConversation();
      messageRequestSeqRef.current += 1;
      setIsLoadingMessages(false);
      setMessagesError('');
      setConversations((prev) => sortConversationsByRecent([created, ...prev]));
      setActiveConversationId(created.id);
      setMessages([]);
      return created.id;
    } catch (err) {
      const msg =
        err?.response?.data?.error || err?.message || 'Could not create a new conversation.';
      setActionError(msg);
      throw err;
    } finally {
      setIsCreatingChat(false);
    }
  }, []);

  const handleConversationUpdated = useCallback((updatedConv, resolvedConvId, promptText) => {
    setConversations((prev) => {
      const exists = prev.some((c) => c.id === resolvedConvId);
      const fallbackTitle =
        promptText && promptText.length > 60
          ? `${promptText.slice(0, 57).trim()}...`
          : promptText || 'New Conversation';

      if (!exists) {
        const entry = updatedConv || {
          id: resolvedConvId,
          title: fallbackTitle,
          summary: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        return sortConversationsByRecent([entry, ...prev]);
      }

      return sortConversationsByRecent(
        prev.map((item) => {
          if (item.id !== resolvedConvId) return item;
          if (updatedConv) return { ...item, ...updatedConv };
          return {
            ...item,
            title: item.title === 'New Conversation' ? fallbackTitle : item.title,
            updated_at: new Date().toISOString(),
          };
        })
      );
    });
  }, []);

  const handleDeleteConversation = useCallback(
    async (conversationId) => {
      await deleteConversation(conversationId);
      const remaining = conversations.filter((c) => c.id !== conversationId);
      setConversations(remaining);

      if (activeConversationId === conversationId) {
        messageRequestSeqRef.current += 1;
        setMessagesError('');
        setIsLoadingMessages(false);
        if (remaining.length > 0) {
          await loadMessagesForConversation(remaining[0].id);
        } else {
          setActiveConversationId(null);
          setMessages([]);
        }
      }
    },
    [activeConversationId, conversations, loadMessagesForConversation]
  );

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null;
  const activeTitle = activeConversation?.title || 'EcoGuide AI Tutor';

  return (
    <AppShell
      pageTitle="EcoGuide Assistant"
      brandTo="/student-dashboard"
      navItems={navItems}
      showFooter={false}
      fullHeight
      band={studentBand}
    >
      <div className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col px-2 py-2 sm:px-4 sm:py-3">
        <div className="flex min-h-0 flex-1 overflow-hidden rounded-card border border-border bg-surface shadow-eco-md">
          <ConversationSidebar
            conversations={conversations}
            activeConversationId={activeConversationId}
            isLoading={isLoadingConversations}
            isCreating={isCreatingChat}
            error={conversationsError}
            isDesktopOpen={isDesktopSidebarOpen}
            isMobileOpen={isMobileDrawerOpen}
            onCloseMobile={() => setIsMobileDrawerOpen(false)}
            onSelectConversation={handleSelectConversation}
            onNewChat={() => {
              handleCreateConversation().catch(() => {});
            }}
            onDeleteConversation={handleDeleteConversation}
            onRetry={() => loadAllConversations(activeConversationId)}
          />

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface-muted px-3 py-2.5 sm:px-5 sm:py-3">
              <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(true)}
                  aria-label="Open conversation history"
                  className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control border border-border bg-surface text-text hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
                >
                  <PanelLeft className="h-5 w-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setIsDesktopSidebarOpen((prev) => !prev)}
                  aria-label={
                    isDesktopSidebarOpen
                      ? 'Collapse conversation sidebar'
                      : 'Expand conversation sidebar'
                  }
                  aria-expanded={isDesktopSidebarOpen}
                  title={isDesktopSidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
                  className="hidden min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control border border-border bg-surface text-text hover:bg-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-flex"
                >
                  {isDesktopSidebarOpen ? (
                    <PanelLeftClose className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate('/student-dashboard')}
                  aria-label="Back to dashboard"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Back</span>
                </Button>

                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary"
                    aria-hidden="true"
                  >
                    <Leaf className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h1 className="m-0 truncate font-display text-base font-bold text-text sm:text-lg">
                      {activeTitle}
                    </h1>
                    <p className="m-0 truncate text-xs text-text-muted sm:text-sm">
                      EcoGuide • NCERT &amp; Environmental Science Tutor
                    </p>
                  </div>
                </div>
              </div>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={isCreatingChat}
                disabled={isSending}
                onClick={() => {
                  handleCreateConversation().catch(() => {});
                }}
                aria-label="Start a new chat"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>New Chat</span>
              </Button>
            </div>

            {actionError && (
              <div className="shrink-0 border-b border-border-subtle px-4 py-2">
                <Alert tone="danger" onDismiss={() => setActionError('')}>
                  {actionError}
                </Alert>
              </div>
            )}

            <ChatPanel
              conversationId={activeConversationId}
              onEnsureConversation={handleCreateConversation}
              onConversationUpdated={handleConversationUpdated}
              messages={messages}
              setMessages={setMessages}
              isLoading={isSending}
              setIsLoading={setIsSending}
              isLoadingHistory={isLoadingMessages}
              historyError={messagesError}
              onRetryHistory={
                activeConversationId
                  ? () => loadMessagesForConversation(activeConversationId)
                  : null
              }
              variant="page"
              autoFocusInput
            />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
