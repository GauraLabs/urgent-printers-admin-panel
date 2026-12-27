'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  closeConversation,
  getConversation,
  getConversations,
  getInboxSummary,
  getMessages,
  markConversationRead,
  sendMessage,
  takeOverConversation,
  type ConversationListParams,
} from '@/lib/api/inbox';
import { mergeMessages, refreshThread } from '../utils/inbox';
import type { Conversation, ConversationDetail, MessageThread } from '@/types';

export const inboxKeys = {
  summary: ['inbox', 'summary'] as const,
  lists: ['inbox', 'list'] as const,
  list: (params: ConversationListParams) => ['inbox', 'list', params] as const,
  detail: (id: string) => ['inbox', 'detail', id] as const,
  messages: (id: string) => ['inbox', 'messages', id] as const,
};

// TanStack pauses refetchInterval in background tabs by default.
const POLL = { staleTime: 0, refetchOnWindowFocus: true } as const;

export function useInboxSummary(enabled: boolean) {
  return useQuery({
    queryKey: inboxKeys.summary,
    queryFn: getInboxSummary,
    refetchInterval: 30_000,
    enabled,
    ...POLL,
  });
}

export function useConversations(params: ConversationListParams) {
  return useQuery({
    queryKey: inboxKeys.list(params),
    queryFn: () => getConversations(params),
    refetchInterval: 15_000,
    placeholderData: keepPreviousData,
    ...POLL,
  });
}

export function useConversation(id: string) {
  return useQuery({
    queryKey: inboxKeys.detail(id),
    queryFn: () => getConversation(id),
    refetchInterval: 10_000,
    ...POLL,
  });
}

export function useThread(id: string) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: inboxKeys.messages(id),
    queryFn: () =>
      refreshThread(
        () => qc.getQueryData<MessageThread>(inboxKeys.messages(id)),
        (beforeId) => getMessages(id, { before_id: beforeId }),
      ),
    refetchInterval: 10_000,
    ...POLL,
  });
}

export function useLoadOlder(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (beforeId: string) => getMessages(id, { before_id: beforeId }),
    onSuccess: (older) => {
      qc.setQueryData<MessageThread>(inboxKeys.messages(id), (current) =>
        current
          ? { items: mergeMessages(older.items, current.items), has_more: older.has_more }
          : older,
      );
    },
  });
}

function applyConversation(qc: QueryClient, conversation: Conversation) {
  qc.setQueryData<ConversationDetail>(inboxKeys.detail(conversation.id), (current) =>
    current ? { ...current, conversation } : current,
  );
}

function refreshInbox(qc: QueryClient, id: string) {
  void qc.invalidateQueries({ queryKey: inboxKeys.detail(id) });
  void qc.invalidateQueries({ queryKey: inboxKeys.lists });
  void qc.invalidateQueries({ queryKey: inboxKeys.summary });
}

export function useSendMessage(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { body: string; client_ref: string }) => sendMessage(id, vars),
    onSuccess: ({ message, conversation }) => {
      applyConversation(qc, conversation);
      qc.setQueryData<MessageThread>(inboxKeys.messages(id), (current) =>
        current ? { ...current, items: mergeMessages(current.items, [message]) } : current,
      );
    },
    onSettled: () => {
      refreshInbox(qc, id);
      void qc.invalidateQueries({ queryKey: inboxKeys.messages(id) });
    },
  });
}

export function useTakeOver(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (force: boolean) => takeOverConversation(id, force),
    onSuccess: (conversation) => applyConversation(qc, conversation),
    onSettled: () => refreshInbox(qc, id),
  });
}

export function useCloseConversation(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => closeConversation(id),
    onSuccess: (conversation) => applyConversation(qc, conversation),
    onSettled: () => refreshInbox(qc, id),
  });
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

/** Never call the endpoint without inbox.reply: unread belongs to the staff who can answer. */
export function useMarkRead(
  id: string,
  options: { canReply: boolean; unreadCount: number; latestMessageId: string | undefined },
) {
  const { canReply, unreadCount, latestMessageId } = options;
  const qc = useQueryClient();
  const visible = useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === 'visible',
    () => false,
  );
  const lastMarked = useRef<string | null>(null);

  useEffect(() => {
    // Forget the last call once read, so a count raised late for the same message is sent again.
    if (unreadCount === 0) lastMarked.current = null;
    if (!canReply || !visible || unreadCount === 0 || !latestMessageId) return;
    // Keyed on the count too; an unchanged answer from the server does not call again.
    const attempt = `${latestMessageId}:${unreadCount}`;
    if (lastMarked.current === attempt) return;
    lastMarked.current = attempt;
    markConversationRead(id, latestMessageId)
      .then((conversation) => {
        // The count left over is already answered for; applying it must not call again.
        if (lastMarked.current === attempt) lastMarked.current = `${latestMessageId}:${conversation.unread_count}`;
        applyConversation(qc, conversation);
        void qc.invalidateQueries({ queryKey: inboxKeys.lists });
        void qc.invalidateQueries({ queryKey: inboxKeys.summary });
      })
      .catch(() => {
        lastMarked.current = null;
      });
  }, [id, canReply, visible, unreadCount, latestMessageId, qc]);
}
