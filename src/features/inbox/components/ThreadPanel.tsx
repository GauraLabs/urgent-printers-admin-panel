'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, Info, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuthStore } from '@/store/authStore';
import {
  useCloseConversation,
  useConversation,
  useLoadOlder,
  useMarkRead,
  useSendMessage,
  useTakeOver,
  useThread,
} from '../hooks/useInbox';
import { createClientRef } from '../utils/inbox';
import { ContactPanel } from './ContactPanel';
import { MessageList } from './MessageList';
import { ReplyFooter } from './ReplyFooter';
import type { ApiError } from '@/types';

export interface PendingSend {
  body: string;
  client_ref: string;
  /** Newest message loaded when the attempt was made. */
  after_id: number;
}

interface ThreadPanelProps {
  conversationId: string;
  draft: string;
  onDraftChange: (update: (current: string) => string) => void;
  /** Lives above this component so a retry after switching chats reuses the ref. */
  pendingSends: Map<string, PendingSend>;
  onBack: () => void;
}

export function ThreadPanel({ conversationId, draft, onDraftChange, pendingSends, onBack }: ThreadPanelProps) {
  const { can } = usePermissions();
  const canReply = can('inbox.reply');
  const userId = useAuthStore((s) => s.user?.id);
  const detail = useConversation(conversationId);
  const thread = useThread(conversationId);
  const loadOlder = useLoadOlder(conversationId);
  const send = useSendMessage(conversationId);
  const takeOver = useTakeOver(conversationId);
  const close = useCloseConversation(conversationId);
  const [closedExpiry, setClosedExpiry] = useState<string | null | undefined>(undefined);
  const [confirmClose, setConfirmClose] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const messages = thread.data?.items ?? [];
  useMarkRead(conversationId, {
    canReply,
    unreadCount: detail.data?.conversation.unread_count ?? 0,
    latestMessageId: messages[messages.length - 1]?.id,
  });

  // A send whose response was lost can still have reached the server. Once it shows
  // up here, the ref is spent: reusing it would silently send nothing.
  useEffect(() => {
    const pending = pendingSends.get(conversationId);
    if (!pending) return;
    const landed = thread.data?.items.find(
      (m) =>
        Number(m.id) > pending.after_id &&
        m.sender === 'staff' &&
        m.body === pending.body &&
        m.status !== 'pending',
    );
    if (!landed) return;
    pendingSends.delete(conversationId);
    if (landed.status !== 'failed') {
      onDraftChange((current) => (current.trim() === pending.body ? '' : current));
    }
  }, [thread.data, conversationId, pendingSends, onDraftChange]);

  const backButton = (
    <Button variant="ghost" size="icon-sm" className="md:hidden" aria-label="Back to chats" onClick={onBack}>
      <ArrowLeft />
    </Button>
  );

  if (!detail.data || !thread.data) {
    const error = (detail.error ?? thread.error) as ApiError | null;
    return (
      <div className="flex h-full min-w-0 flex-1 flex-col p-3">
        <div>{backButton}</div>
        {error ? (
          <EmptyState
            message={error.status === 404 ? 'This chat no longer exists.' : 'Could not load this chat.'}
            icon={<MessageCircle className="h-5 w-5" />}
            action={
              <Button variant="outline" size="sm" onClick={() => { void detail.refetch(); void thread.refetch(); }}>
                Retry
              </Button>
            }
          />
        ) : (
          <LoadingSkeleton rows={6} className="mt-2" />
        )}
      </div>
    );
  }

  const { conversation, clock_offset_ms } = detail.data;
  const assignee = conversation.assigned_admin;
  const assignedToOther = assignee && assignee.id !== String(userId) ? assignee.name : null;
  const assignedToMe = conversation.status === 'staff' && assignee !== null && !assignedToOther;

  async function handleSend() {
    const body = draft.trim();
    if (!body || send.isPending) return;
    const previous = pendingSends.get(conversationId);
    const pending =
      previous?.body === body
        ? previous
        : { body, client_ref: createClientRef(), after_id: Number(messages[messages.length - 1]?.id ?? 0) };
    pendingSends.set(conversationId, pending);
    // The chat may have been switched and a newer attempt started before this one settles.
    const forgetAttempt = () => {
      if (pendingSends.get(conversationId)?.client_ref === pending.client_ref) pendingSends.delete(conversationId);
    };
    const expiryAtSend = conversation.window_expires_at;

    try {
      const { message } = await send.mutateAsync({ body, client_ref: pending.client_ref });
      // A stored failure would be returned again for the same ref, so a retry needs a new one.
      forgetAttempt();
      if (message.status === 'failed') {
        toast.error('WhatsApp did not confirm delivery. Your text has been kept; check the chat before sending it again.');
        return;
      }
      onDraftChange((current) => (current.trim() === body ? '' : current));
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === 'window_closed') {
        // The server may have stored this attempt as failed under the same ref.
        forgetAttempt();
        setClosedExpiry(expiryAtSend);
        toast.error('The 24 hour reply window has closed. The message was not sent.');
      } else if (apiErr.code === 'conversation_assigned') {
        toast.error('Someone else is handling this chat. Take over to reply.');
      } else {
        toast.error(apiErr.message || 'Message not sent. Your text has been kept.');
      }
    }
  }

  async function handleTakeOver(force: boolean) {
    try {
      await takeOver.mutateAsync(force);
      toast.success('Chat assigned to you');
    } catch (err) {
      const apiErr = err as ApiError;
      toast.error(
        apiErr.code === 'conversation_assigned'
          ? 'Someone else just took this chat. Press Take over again to reassign it.'
          : apiErr.message || 'Could not take over the chat',
      );
    }
  }

  async function handleClose() {
    try {
      await close.mutateAsync();
      toast.success('Chat closed');
    } catch (err) {
      toast.error((err as ApiError).message || 'Could not close the chat');
    } finally {
      setConfirmClose(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-border px-3 py-2">
          {backButton}
          <div className="min-w-32 flex-1">
            <p className="truncate text-[13px] font-semibold text-foreground">{conversation.display_name}</p>
            <p className="truncate text-[11px] text-muted-foreground">
              {conversation.status === 'bot'
                ? 'With the menu bot'
                : conversation.status === 'waiting'
                  ? 'Waiting for the team'
                  : assignee
                    ? `Assigned to ${assignedToMe ? 'you' : assignee.name}`
                    : 'With the team, unassigned'}
            </p>
          </div>
          {canReply && !assignedToMe && (
            <Button variant="outline" size="sm" disabled={takeOver.isPending} onClick={() => void handleTakeOver(assignedToOther !== null)}>
              Take over
            </Button>
          )}
          {canReply && conversation.status !== 'bot' && (
            <Button variant="outline" size="sm" disabled={close.isPending} onClick={() => setConfirmClose(true)}>
              Close
            </Button>
          )}
          <Button variant="ghost" size="icon-sm" className="xl:hidden" aria-label="Customer details" onClick={() => setDetailsOpen(true)}>
            <Info />
          </Button>
        </div>

        {(detail.isError || thread.isError) && (
          <p className="border-b border-border bg-destructive/10 px-3 py-1 text-[11px] text-destructive">
            Could not refresh this chat. Retrying.
          </p>
        )}

        <MessageList
          messages={messages}
          hasMore={thread.data.has_more}
          isLoadingOlder={loadOlder.isPending}
          onLoadOlder={() =>
            loadOlder.mutate(messages[0].id, { onError: () => { toast.error('Could not load earlier messages'); } })
          }
        />

        <ReplyFooter
          canReply={canReply}
          draft={draft}
          onDraftChange={(text) => onDraftChange(() => text)}
          onSend={() => void handleSend()}
          isSending={send.isPending}
          windowExpiresAt={conversation.window_expires_at}
          clockOffsetMs={clock_offset_ms}
          closedByServer={closedExpiry !== undefined && closedExpiry === conversation.window_expires_at}
          assignedToOther={assignedToOther}
          onTakeOver={() => void handleTakeOver(true)}
          isTakingOver={takeOver.isPending}
          phone={conversation.phone}
        />
      </div>

      <aside className="hidden w-72 flex-shrink-0 overflow-y-auto border-l border-border xl:block">
        <ContactPanel detail={detail.data} />
      </aside>

      <Sheet open={detailsOpen} onOpenChange={setDetailsOpen}>
        <SheetContent side="right" className="overflow-y-auto">
          <SheetHeader className="pb-0">
            <SheetTitle>Customer details</SheetTitle>
          </SheetHeader>
          <ContactPanel detail={detail.data} />
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title="Close this chat?"
        description="It goes back to the menu bot and leaves the attention list. The customer is not sent a message."
        confirmLabel="Close chat"
        variant="warning"
        onConfirm={() => void handleClose()}
        isLoading={close.isPending}
      />
    </div>
  );
}
