import type { InboxMessage, MessageThread } from '@/types';

export const PREVIEWABLE_MIME_TYPES: ReadonlySet<string> = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const MAX_MESSAGE_LENGTH = 4096;

/** Backend code for a customer file that was not kept because file support is switched off. */
export const FILES_NOT_ACCEPTED_CODE = 900002;

export function mergeMessages(current: InboxMessage[], incoming: InboxMessage[]): InboxMessage[] {
  const byId = new Map<string, InboxMessage>();
  for (const m of current) byId.set(m.id, m);
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => Number(a.id) - Number(b.id));
}

/**
 * Folds the latest page into what is already loaded. If more messages arrived
 * than one page holds, pages backwards until the two ranges meet so no gap is
 * left between older and new messages.
 */
export async function refreshThread(
  getCached: () => MessageThread | undefined,
  fetchPage: (beforeId?: string) => Promise<MessageThread>,
  maxPages = 10,
): Promise<MessageThread> {
  const latest = await fetchPage();
  const cached = getCached();
  if (!cached || cached.items.length === 0) return latest;

  const newestCached = Number(cached.items[cached.items.length - 1].id);
  let fetched = latest.items;
  let hasMore = latest.has_more;
  for (let page = 1; hasMore && fetched.length > 0 && Number(fetched[0].id) > newestCached; page += 1) {
    if (page >= maxPages) return { items: fetched, has_more: true };
    const previous = await fetchPage(fetched[0].id);
    fetched = mergeMessages(previous.items, fetched);
    hasMore = previous.has_more;
  }

  const current = getCached() ?? cached;
  return { items: mergeMessages(current.items, fetched), has_more: current.has_more };
}

export function windowRemainingMs(
  expiresAt: string | null,
  clockOffsetMs: number,
  now: number = Date.now(),
): number {
  if (!expiresAt) return 0;
  return Math.max(0, Date.parse(expiresAt) - (now + clockOffsetMs));
}

export function formatRemaining(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${totalSeconds % 60}s`;
  return `${totalSeconds}s`;
}

export function formatFileSize(bytes: number | null): string {
  if (bytes === null) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function createClientRef(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // randomUUID only exists in secure contexts (not plain http over a LAN IP).
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
