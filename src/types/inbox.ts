export type ConversationStatus = 'bot' | 'waiting' | 'staff';
export type ConversationFilter = 'attention' | 'waiting' | 'all';

export interface Conversation {
  id: string;
  display_name: string;
  phone: string | null;
  status: ConversationStatus;
  assigned_admin: { id: string; name: string } | null;
  unread_count: number;
  last_message_preview: string | null;
  last_message_at: string | null;
  waiting_since: string | null;
  window_expires_at: string | null;
}

export type MessageStatus = 'received' | 'pending' | 'sent' | 'delivered' | 'read' | 'failed';
export type MediaStatus = 'pending' | 'stored' | 'rejected' | 'failed';

export interface MessageMedia {
  status: MediaStatus;
  filename: string | null;
  mime_type: string | null;
  size: number | null;
  previewable: boolean;
}

export interface InboxMessage {
  id: string;
  direction: 'in' | 'out';
  sender: 'customer' | 'bot' | 'staff';
  admin_name: string | null;
  type: string;
  body: string | null;
  status: MessageStatus;
  error_code: number | null;
  created_at: string;
  media: MessageMedia | null;
}

export interface MessageThread {
  items: InboxMessage[];
  has_more: boolean;
}

export interface InboxCustomer {
  id: string;
  name: string | null;
  phone: string | null;
  whatsapp_opt_in: boolean;
}

export interface InboxOrder {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  payment_method: string | null;
  total_amount: number;
  refund_amount: number | null;
  created_at: string;
}

export interface ConversationDetail {
  conversation: Conversation;
  /** Server time minus browser time when the response arrived. */
  clock_offset_ms: number;
  customer: InboxCustomer | null;
  orders: InboxOrder[] | null;
}

export interface InboxSummary {
  waiting_count: number;
  unread_conversations: number;
}

export interface SignedMedia {
  url: string;
  expires_in: number;
  filename: string | null;
  mime_type: string | null;
  previewable: boolean;
}
