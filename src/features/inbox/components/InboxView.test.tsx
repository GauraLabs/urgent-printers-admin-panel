import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { InboxView } from './InboxView';
import { useAuthStore } from '@/store/authStore';
import type { AdminUser, Conversation } from '@/types';

const nav = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const state = { search: '' };
  const go = (href: string) => {
    state.search = href.split('?')[1] ?? '';
    listeners.forEach((l) => l());
  };
  return { listeners, state, router: { push: go, replace: go } };
});

vi.mock('next/navigation', async () => {
  const { useSyncExternalStore } = await import('react');
  return {
    useRouter: () => nav.router,
    useSearchParams: () => {
      const search = useSyncExternalStore(
        (l) => {
          nav.listeners.add(l);
          return () => nav.listeners.delete(l);
        },
        () => nav.state.search,
      );
      return new URLSearchParams(search);
    },
  };
});

const conversation = (id: string, name: string): Conversation => ({
  id, display_name: name, phone: null, status: 'staff', assigned_admin: null, unread_count: 0,
  last_message_preview: null, last_message_at: null, waiting_since: null,
  window_expires_at: new Date(Date.now() + 3_600_000).toISOString(),
});
const chats = [conversation('1', 'Asha'), conversation('2', 'Bala')];

const api = vi.hoisted(() => ({
  getConversation: vi.fn(),
  getConversations: vi.fn(),
  getMessages: vi.fn(),
  getInboxSummary: vi.fn(),
  sendMessage: vi.fn(),
  takeOverConversation: vi.fn(),
  closeConversation: vi.fn(),
  markConversationRead: vi.fn(),
  getMessageMedia: vi.fn(),
}));
vi.mock('@/lib/api/inbox', () => api);
vi.mock('sonner', () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

afterEach(cleanup);

const reply = () => screen.getByLabelText<HTMLTextAreaElement>('Reply message');
const open = async (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(name) }));
  await waitFor(() => expect(screen.getByText(`message for ${name}`)).toBeInTheDocument());
};

describe('switching chats while a send is pending', () => {
  it('clears only the sent chat draft and leaves the other untouched', async () => {
    api.getConversations.mockResolvedValue({ items: chats, page: 1, page_size: 30, total: 2, total_pages: 1 });
    api.getConversation.mockImplementation(async (id: string) => ({
      conversation: chats[Number(id) - 1], clock_offset_ms: 0, customer: null, orders: null,
    }));
    api.getMessages.mockImplementation(async (id: string) => ({
      has_more: false,
      items: [{ id, direction: 'in', sender: 'customer', admin_name: null, type: 'text', body: `message for ${chats[Number(id) - 1].display_name}`, status: 'received', error_code: null, created_at: '2026-12-26T10:00:00Z', media: null }],
    }));
    let resolveSend: (value: unknown) => void = () => {};
    api.sendMessage.mockReturnValue(new Promise((resolve) => { resolveSend = resolve; }));
    useAuthStore.setState({ user: { id: '1', role: 'customer_support', permissions: ['inbox.view', 'inbox.reply'] } as AdminUser });
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <InboxView />
      </QueryClientProvider>,
    );

    await screen.findByRole('button', { name: /Asha/ });
    await open('Asha');
    fireEvent.change(reply(), { target: { value: 'for asha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply' }));
    await waitFor(() => expect(api.sendMessage).toHaveBeenCalledWith('1', expect.objectContaining({ body: 'for asha' })));

    await open('Bala');
    expect(reply().value).toBe('');
    fireEvent.change(reply(), { target: { value: 'for bala' } });
    await act(async () => {
      resolveSend({
        message: { id: '9', direction: 'out', sender: 'staff', admin_name: 'Me', type: 'text', body: 'for asha', status: 'sent', error_code: null, created_at: '2026-12-26T10:01:00Z', media: null },
        conversation: chats[0],
      });
    });
    expect(reply().value).toBe('for bala');

    await open('Asha');
    expect(reply().value).toBe('');
    await open('Bala');
    expect(reply().value).toBe('for bala');
    expect(api.sendMessage).toHaveBeenCalledTimes(1);
  });
});
