import { describe, expect, it } from 'vitest';
import { formatRemaining, refreshThread, windowRemainingMs } from './inbox';
import type { InboxMessage, MessageThread } from '@/types';

const msg = (id: number, status: InboxMessage['status'] = 'received'): InboxMessage => ({
  id: String(id), direction: 'in', sender: 'customer', admin_name: null, type: 'text',
  body: `m${id}`, status, error_code: null, created_at: '2026-12-26T10:00:00Z', media: null,
});
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => msg(from + i));

function server(total: number, size = 3) {
  return async (beforeId?: string): Promise<MessageThread> => {
    const end = beforeId ? Number(beforeId) - 1 : total;
    const start = Math.max(1, end - size + 1);
    return { items: range(start, end), has_more: start > 1 };
  };
}

describe('refreshThread', () => {
  it('keeps older loaded messages and updates statuses', async () => {
    const cached: MessageThread = { items: range(1, 9), has_more: false };
    const result = await refreshThread(() => cached, async () => ({ items: [msg(9, 'read'), msg(10)], has_more: true }));
    expect(result.items.map((m) => m.id)).toEqual(range(1, 10).map((m) => m.id));
    expect(result.items[8].status).toBe('read');
    expect(result.has_more).toBe(false);
  });

  it('pages back so a burst leaves no gap', async () => {
    const cached: MessageThread = { items: range(4, 6), has_more: true };
    const result = await refreshThread(() => cached, server(14));
    expect(result.items.map((m) => Number(m.id))).toEqual(range(4, 14).map((m) => Number(m.id)));
    expect(result.has_more).toBe(true);
  });

  it('restarts from the latest messages when the gap is too large', async () => {
    const cached: MessageThread = { items: range(1, 3), has_more: false };
    const result = await refreshThread(() => cached, server(100), 2);
    expect(result.items[0].id).toBe('95');
    expect(result.has_more).toBe(true);
  });
});

describe('reply window', () => {
  it('uses the server clock', () => {
    const now = Date.parse('2026-12-26T10:00:00Z');
    expect(windowRemainingMs('2026-12-26T11:00:00Z', 30 * 60_000, now)).toBe(30 * 60_000);
    expect(windowRemainingMs('2026-12-26T09:00:00Z', 0, now)).toBe(0);
    expect(windowRemainingMs(null, 0, now)).toBe(0);
  });

  it('formats the time left', () => {
    expect(formatRemaining(23 * 3_600_000 + 4 * 60_000)).toBe('23h 4m');
    expect(formatRemaining(65_000)).toBe('1m 5s');
  });
});
