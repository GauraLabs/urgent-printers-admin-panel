import { get, post } from './client';
import type {
  Conversation,
  ConversationDetail,
  ConversationFilter,
  InboxCustomer,
  InboxMessage,
  InboxOrder,
  InboxSummary,
  MessageThread,
  PaginatedResponse,
  SignedMedia,
} from '@/types';

const BASE = '/admin/inbox';

type RawId = number | string;

interface RawConversation extends Omit<Conversation, 'id' | 'assigned_admin'> {
  id: RawId;
  assigned_admin: { id: RawId; name: string } | null;
}

interface RawMessage extends Omit<InboxMessage, 'id'> {
  id: RawId;
}

interface RawOrder extends Omit<InboxOrder, 'id' | 'total_amount' | 'refund_amount'> {
  id: RawId;
  total_amount: number | string;
  refund_amount: number | string | null;
}

interface RawDetail {
  conversation: RawConversation;
  server_time: string;
  customer: (Omit<InboxCustomer, 'id'> & { id: RawId }) | null;
  orders: RawOrder[] | null;
}

function toConversation(raw: RawConversation): Conversation {
  return {
    ...raw,
    id: String(raw.id),
    assigned_admin: raw.assigned_admin
      ? { id: String(raw.assigned_admin.id), name: raw.assigned_admin.name }
      : null,
  };
}

function toMessage(raw: RawMessage): InboxMessage {
  return { ...raw, id: String(raw.id) };
}

export async function getInboxSummary(): Promise<InboxSummary> {
  return get<InboxSummary>(`${BASE}/summary`);
}

export interface ConversationListParams {
  status: ConversationFilter;
  search?: string;
  page?: number;
  page_size?: number;
}

export async function getConversations(
  params: ConversationListParams,
): Promise<PaginatedResponse<Conversation>> {
  const res = await get<PaginatedResponse<RawConversation>>(`${BASE}/conversations`, {
    status: params.status,
    page: params.page ?? 1,
    page_size: params.page_size ?? 30,
    ...(params.search ? { search: params.search } : {}),
  });
  return { ...res, items: res.items.map(toConversation) };
}

export async function getConversation(id: string): Promise<ConversationDetail> {
  const res = await get<RawDetail>(`${BASE}/conversations/${id}`);
  return {
    conversation: toConversation(res.conversation),
    clock_offset_ms: Date.parse(res.server_time) - Date.now(),
    customer: res.customer ? { ...res.customer, id: String(res.customer.id) } : null,
    orders: res.orders
      ? res.orders.map((o) => ({
          ...o,
          id: String(o.id),
          total_amount: Number(o.total_amount),
          refund_amount: o.refund_amount === null ? null : Number(o.refund_amount),
        }))
      : null,
  };
}

export async function getMessages(
  conversationId: string,
  params: { before_id?: string; limit?: number } = {},
): Promise<MessageThread> {
  const res = await get<{ items: RawMessage[]; has_more: boolean }>(
    `${BASE}/conversations/${conversationId}/messages`,
    {
      limit: params.limit ?? 50,
      ...(params.before_id ? { before_id: Number(params.before_id) } : {}),
    },
  );
  return { has_more: res.has_more, items: res.items.map(toMessage) };
}

export async function sendMessage(
  conversationId: string,
  body: { body: string; client_ref: string },
): Promise<{ message: InboxMessage; conversation: Conversation }> {
  const res = await post<{ message: RawMessage; conversation: RawConversation }>(
    `${BASE}/conversations/${conversationId}/messages`,
    body,
  );
  return { message: toMessage(res.message), conversation: toConversation(res.conversation) };
}

export async function takeOverConversation(id: string, force: boolean): Promise<Conversation> {
  return toConversation(await post<RawConversation>(`${BASE}/conversations/${id}/take-over`, { force }));
}

export async function closeConversation(id: string): Promise<Conversation> {
  return toConversation(await post<RawConversation>(`${BASE}/conversations/${id}/close`));
}

export async function markConversationRead(id: string, upToMessageId: string): Promise<Conversation> {
  return toConversation(
    await post<RawConversation>(`${BASE}/conversations/${id}/read`, {
      up_to_message_id: Number(upToMessageId),
    }),
  );
}

export async function getMessageMedia(messageId: string): Promise<SignedMedia> {
  return get<SignedMedia>(`${BASE}/messages/${messageId}/media`);
}
