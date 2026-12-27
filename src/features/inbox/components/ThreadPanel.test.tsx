import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { ThreadPanel, type PendingSend } from './ThreadPanel';
import { useAuthStore } from '@/store/authStore';
import type { AdminUser, ConversationDetail, MessageThread, Permission } from '@/types';

const api = vi.hoisted(() => ({
  getConversation: vi.fn(),
  getConversations: vi.fn(),
  getInboxSummary: vi.fn(),
  getMessages: vi.fn(),
  sendMessage: vi.fn(),
  takeOverConversation: vi.fn(),
  closeConversation: vi.fn(),
  markConversationRead: vi.fn(),
  getMessageMedia: vi.fn(),
}));
vi.mock('@/lib/api/inbox', () => api);
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

function detail(overrides: Partial<ConversationDetail['conversation']> = {}): ConversationDetail {
  return {
    conversation: {
      id: '5', display_name: '<b>Asha</b>', phone: '+919999999999', status: 'waiting', assigned_admin: null,
      unread_count: 2, last_message_preview: 'hi', last_message_at: null, waiting_since: null,
      window_expires_at: new Date(Date.now() + 3_600_000).toISOString(), ...overrides,
    },
    clock_offset_ms: 0,
    customer: null,
    orders: null,
  };
}

const pendingSends = new Map<string, PendingSend>();

function Harness() {
  const [draft, setDraft] = useState('');
  return <ThreadPanel conversationId="5" draft={draft} onDraftChange={setDraft} pendingSends={pendingSends} onBack={() => {}} />;
}

function setup(permissions: Permission[], client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  useAuthStore.setState({ user: { id: '1', role: 'customer_support', permissions } as AdminUser });
  render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>,
  );
}

const reply = () => screen.getByLabelText<HTMLTextAreaElement>('Reply message');
const type = (value: string) => fireEvent.change(reply(), { target: { value } });
const sendButton = () => screen.getByRole('button', { name: 'Send reply' });
const refAt = (call: number): string => api.sendMessage.mock.calls[call][1].client_ref;

async function failOnce(text: string) {
  type(text);
  fireEvent.click(sendButton());
  await waitFor(() => expect(sendButton()).toBeEnabled());
}

function setUnread(client: QueryClient, unread_count: number) {
  act(() => {
    client.setQueryData<ConversationDetail>(['inbox', 'detail', '5'], (current) =>
      current && { ...current, conversation: { ...current.conversation, unread_count } });
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  pendingSends.clear();
  api.getConversation.mockResolvedValue(detail());
  api.getMessages.mockResolvedValue({
    has_more: false,
    items: [{ id: '10', direction: 'in', sender: 'customer', admin_name: null, type: 'text', body: '<img src=x>', status: 'received', error_code: null, created_at: '2026-12-26T10:00:00Z', media: null }],
  });
  api.markConversationRead.mockResolvedValue(detail({ unread_count: 0 }).conversation);
});
afterEach(cleanup);

describe('ThreadPanel permissions', () => {
  it('is read-only without inbox.reply and never marks read', async () => {
    setup(['inbox.view']);
    expect(await screen.findByText('<img src=x>')).toBeInTheDocument();
    expect(screen.getByText(/view-only access/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Reply message')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Take over' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    expect(api.markConversationRead).not.toHaveBeenCalled();
  });

  it('marks read up to the newest message with inbox.reply', async () => {
    setup(['inbox.view', 'inbox.reply']);
    await waitFor(() => expect(api.markConversationRead).toHaveBeenCalledWith('5', '10'));
    expect(api.markConversationRead).toHaveBeenCalledTimes(1);
  });
});

describe('ThreadPanel sending', () => {
  it('keeps the text and reuses client_ref on retry, then clears on success', async () => {
    api.sendMessage.mockRejectedValueOnce({ message: 'Network Error', status: 0 });
    setup(['inbox.view', 'inbox.reply']);
    await screen.findByLabelText('Reply message');
    fireEvent.change(reply(), { target: { value: 'hello' } });
    const button = screen.getByRole('button', { name: 'Send reply' });
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeEnabled());
    expect(reply().value).toBe('hello');

    api.sendMessage.mockResolvedValueOnce({
      message: { id: '11', direction: 'out', sender: 'staff', admin_name: 'Me', type: 'text', body: 'hello', status: 'sent', error_code: null, created_at: '2026-12-26T10:01:00Z', media: null },
      conversation: detail({ status: 'staff' }).conversation,
    });
    fireEvent.click(button);
    await waitFor(() => expect(reply().value).toBe(''));
    const [first, second] = api.sendMessage.mock.calls;
    expect(second[1].client_ref).toBe(first[1].client_ref);
  });

  it('disables the box after 409 window_closed and keeps the text', async () => {
    api.sendMessage.mockRejectedValue({ message: 'closed', status: 409, code: 'window_closed' });
    setup(['inbox.view', 'inbox.reply']);
    await screen.findByLabelText('Reply message');
    fireEvent.change(reply(), { target: { value: 'hello' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    await waitFor(() => expect(reply()).toBeDisabled());
    expect(reply().value).toBe('hello');
    expect(screen.getByText(/reply window is closed/)).toBeInTheDocument();
  });

  it('offers a forced take over when assigned to someone else', async () => {
    api.getConversation.mockResolvedValue(detail({ status: 'staff', unread_count: 0, assigned_admin: { id: '2', name: 'Ravi' } }));
    api.takeOverConversation.mockResolvedValue(detail().conversation);
    setup(['inbox.view', 'inbox.reply']);
    expect(await screen.findByText(/Assigned to Ravi\. Take over to reply/)).toBeInTheDocument();
    expect(reply()).toBeDisabled();
    fireEvent.click(screen.getAllByRole('button', { name: 'Take over' })[0]);
    await waitFor(() => expect(api.takeOverConversation).toHaveBeenCalledWith('5', true));
  });
});

describe('pending send ref (L1)', () => {
  beforeEach(() => {
    api.sendMessage.mockRejectedValue({ message: 'timeout', status: 0 });
  });

  it('survives an edit that is changed back before the message shows up', async () => {
    setup(['inbox.view', 'inbox.reply']);
    await screen.findByLabelText('Reply message');
    await failOnce('hello');
    type('hello there');
    type('hello');
    await failOnce('hello');
    expect(refAt(1)).toBe(refAt(0));
  });

  it('is replaced when different text is sent', async () => {
    setup(['inbox.view', 'inbox.reply']);
    await screen.findByLabelText('Reply message');
    await failOnce('hello');
    await failOnce('hello there');
    expect(refAt(1)).not.toBe(refAt(0));
  });

  it('is dropped when the message appears after the draft was changed, keeping the draft', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    setup(['inbox.view', 'inbox.reply'], client);
    await screen.findByLabelText('Reply message');
    await failOnce('hello');
    type('something else');
    act(() => {
      client.setQueryData<MessageThread>(['inbox', 'messages', '5'], (current) =>
        current && {
          ...current,
          items: [...current.items, { id: '11', direction: 'out', sender: 'staff', admin_name: 'Me', type: 'text', body: 'hello', status: 'sent', error_code: null, created_at: '2026-12-26T10:01:00Z', media: null }],
        });
    });
    await screen.findByText('hello');
    expect(reply().value).toBe('something else');
    await failOnce('hello');
    expect(refAt(1)).not.toBe(refAt(0));
  });

  it('is dropped and the draft cleared once the message appears in the thread', async () => {
    const landed = { id: '11', direction: 'out', sender: 'staff', admin_name: 'Me', type: 'text', body: 'hello', status: 'sent', error_code: null, created_at: '2026-12-26T10:01:00Z', media: null };
    const before = await api.getMessages();
    api.sendMessage.mockImplementationOnce(async () => {
      api.getMessages.mockResolvedValue({ has_more: false, items: [...before.items, landed] });
      throw { message: 'timeout', status: 0 };
    });
    setup(['inbox.view', 'inbox.reply']);
    await screen.findByLabelText('Reply message');
    type('hello');
    fireEvent.click(sendButton());
    await waitFor(() => expect(reply().value).toBe(''));
    await failOnce('hello');
    expect(refAt(1)).not.toBe(refAt(0));
    expect(api.sendMessage.mock.calls[1][1]).toEqual({ body: 'hello', client_ref: refAt(1) });
  });
});

describe('mark read (L2)', () => {
  it('calls again when the count is raised late for the same message, without looping', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    setup(['inbox.view', 'inbox.reply'], client);
    await waitFor(() => expect(api.markConversationRead).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(client.getQueryData<ConversationDetail>(['inbox', 'detail', '5'])?.conversation.unread_count).toBe(0));
    setUnread(client, 2);
    await waitFor(() => expect(api.markConversationRead).toHaveBeenCalledTimes(2));
  });

  it('does not repeat when the server answers with the same count', async () => {
    api.markConversationRead.mockResolvedValue(detail({ unread_count: 2 }).conversation);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    setup(['inbox.view', 'inbox.reply'], client);
    await waitFor(() => expect(api.markConversationRead).toHaveBeenCalledTimes(1));
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(api.markConversationRead).toHaveBeenCalledTimes(1);
    setUnread(client, 3);
    await waitFor(() => expect(api.markConversationRead).toHaveBeenCalledTimes(2));
  });

  it('never calls without inbox.reply, however the count changes', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    setup(['inbox.view'], client);
    await screen.findByText('<img src=x>');
    for (const count of [0, 1, 5]) setUnread(client, count);
    fireEvent(document, new Event('visibilitychange'));
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(api.markConversationRead).not.toHaveBeenCalled();
  });
});

describe('rejected files', () => {
  it.each([
    [null, 'File not saved. Ask the customer to email it or resend later.'],
    [131052, /too large to receive/],
    [900001, /reached its daily file limit/],
  ])('explains a rejected file with error code %s', async (errorCode, text) => {
    api.getMessages.mockResolvedValue({
      has_more: false,
      items: [{ id: '10', direction: 'in', sender: 'customer', admin_name: null, type: 'document', body: null, status: 'received', error_code: errorCode, created_at: '2026-12-26T10:00:00Z', media: { status: 'rejected', filename: 'a.pdf', mime_type: null, size: null, previewable: false } }],
    });
    setup(['inbox.view']);
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});
