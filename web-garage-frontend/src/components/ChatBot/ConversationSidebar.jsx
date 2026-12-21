import React, { useEffect, useState } from 'react';
import { MessageSquare, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { Alert, Button, EmptyState, Modal, Skeleton } from '../ui/index.js';
import { formatTimestamp } from './chatApi.js';

function SidebarBody({
  conversations,
  activeConversationId,
  isLoading,
  isCreating,
  error,
  deletingId,
  onSelectConversation,
  onNewChat,
  onRequestDelete,
  onRetry,
  onCloseMobile,
}) {
  return (
    <div className="flex h-full flex-col bg-surface-muted">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border-subtle px-3 py-3">
        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={onNewChat}
          disabled={isCreating}
          className="flex-1 justify-center"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{isCreating ? 'Creating...' : 'New Chat'}</span>
        </Button>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close conversation sidebar"
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control text-text-muted hover:bg-surface hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:hidden"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {isLoading ? (
          <div className="space-y-2.5" role="status" aria-label="Loading conversations">
            <Skeleton variant="text" className="h-12 w-full rounded-control" />
            <Skeleton variant="text" className="h-12 w-full rounded-control" />
            <Skeleton variant="text" className="h-12 w-full rounded-control" />
          </div>
        ) : error ? (
          <div className="space-y-3">
            <Alert tone="danger" title="Could not load history">
              {error}
            </Alert>
            <Button type="button" variant="secondary" size="sm" onClick={onRetry} className="w-full">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        ) : conversations.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="h-6 w-6" />}
            title="No saved chats"
            description="Start a new chat to ask EcoGuide questions about NCERT science and sustainability."
            className="px-4 py-6"
          />
        ) : (
          <nav aria-label="Saved conversations">
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
              {conversations.map((conv) => {
                const isActive = conv.id === activeConversationId;
                const isDeleting = deletingId === conv.id;
                const timeLabel = formatTimestamp(conv.updated_at || conv.created_at);
                const fullDate = conv.updated_at || conv.created_at || '';

                return (
                  <li key={conv.id} className="group flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSelectConversation(conv.id)}
                      aria-current={isActive ? 'true' : undefined}
                      className={[
                        'flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center rounded-control border px-3 py-2 text-left transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        isActive
                          ? 'border-primary/40 bg-primary-soft text-on-primary-soft shadow-eco-sm'
                          : 'border-transparent bg-transparent text-text hover:border-border-subtle hover:bg-surface',
                      ].join(' ')}
                    >
                      <span className="w-full truncate text-sm font-semibold leading-snug">
                        {conv.title || 'New Conversation'}
                      </span>
                      {timeLabel && (
                        <span
                          title={fullDate}
                          className={[
                            'mt-0.5 text-xs leading-tight',
                            isActive ? 'text-on-primary-soft/80' : 'text-text-muted',
                          ].join(' ')}
                        >
                          {timeLabel}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => onRequestDelete(conv)}
                      aria-label={`Delete conversation ${conv.title || 'New Conversation'}`}
                      title="Delete conversation"
                      className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-control text-text-muted transition-colors duration-150 hover:bg-danger-soft hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 motion-reduce:transition-none"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}

/**
 * Responsive conversation history sidebar: collapsible on desktop, slide-over drawer on mobile.
 */
export function ConversationSidebar({
  conversations,
  activeConversationId,
  isLoading,
  isCreating,
  error,
  isDesktopOpen,
  isMobileOpen,
  onCloseMobile,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  onRetry,
}) {
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    if (!isMobileOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const handleConfirmDelete = async () => {
    if (!confirmTarget) return;
    setDeletingId(confirmTarget.id);
    setDeleteError('');
    try {
      await onDeleteConversation(confirmTarget.id);
      setConfirmTarget(null);
    } catch (err) {
      setDeleteError(err?.response?.data?.error || err?.message || 'Failed to delete conversation.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      {isDesktopOpen && (
        <aside
          aria-label="Conversation history"
          className="hidden h-full w-72 shrink-0 border-r border-border-subtle md:flex md:flex-col lg:w-80"
        >
          <SidebarBody
            conversations={conversations}
            activeConversationId={activeConversationId}
            isLoading={isLoading}
            isCreating={isCreating}
            error={error}
            deletingId={deletingId}
            onSelectConversation={onSelectConversation}
            onNewChat={onNewChat}
            onRequestDelete={(conv) => {
              setDeleteError('');
              setConfirmTarget(conv);
            }}
            onRetry={onRetry}
          />
        </aside>
      )}

      {isMobileOpen && (
        <div className="fixed inset-0 z-modal flex md:hidden" role="dialog" aria-modal="true" aria-label="Conversation history">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-[min(20rem,86vw)] flex-col border-r border-border bg-surface-muted shadow-eco-lg">
            <SidebarBody
              conversations={conversations}
              activeConversationId={activeConversationId}
              isLoading={isLoading}
              isCreating={isCreating}
              error={error}
              deletingId={deletingId}
              onSelectConversation={(id) => {
                onSelectConversation(id);
                onCloseMobile();
              }}
              onNewChat={() => {
                onNewChat();
                onCloseMobile();
              }}
              onRequestDelete={(conv) => {
                setDeleteError('');
                setConfirmTarget(conv);
              }}
              onRetry={onRetry}
              onCloseMobile={onCloseMobile}
            />
          </aside>
        </div>
      )}

      <Modal
        open={Boolean(confirmTarget)}
        onClose={() => {
          if (!deletingId) {
            setConfirmTarget(null);
            setDeleteError('');
          }
        }}
        title="Delete conversation?"
        description={
          confirmTarget
            ? `This will permanently remove "${confirmTarget.title || 'New Conversation'}" and all of its messages.`
            : undefined
        }
        size="sm"
        closeOnEscape={!deletingId}
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={Boolean(deletingId)}
              onClick={() => {
                setConfirmTarget(null);
                setDeleteError('');
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="md"
              loading={Boolean(deletingId)}
              onClick={handleConfirmDelete}
            >
              Delete
            </Button>
          </>
        }
      >
        {deleteError && <Alert tone="danger">{deleteError}</Alert>}
      </Modal>
    </>
  );
}

export default ConversationSidebar;
