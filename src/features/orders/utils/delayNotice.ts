import type { OrderStatus } from '@/types';

export const DELAY_NOTICE_STATUSES: readonly OrderStatus[] = [
  'confirmed',
  'artwork_pending',
  'artwork_approved',
  'printing',
  'ready_to_dispatch',
];

export const DELAY_REASON_MAX = 300;
export const DELAY_NOTICE_RECENT_CODE = 'delay_notice_recent';

export function canNotifyDelay(status: OrderStatus, canEditOrders: boolean): boolean {
  return canEditOrders && DELAY_NOTICE_STATUSES.includes(status);
}

const IST_OFFSET_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

/** Tomorrow's calendar date in IST as YYYY-MM-DD; the backend requires the new date to be after today in IST. */
export function tomorrowIst(now: number = Date.now()): string {
  return new Date(now + IST_OFFSET_MS + DAY_MS).toISOString().slice(0, 10);
}

export function isDelayNoticeRecent(err: unknown): boolean {
  return (err as { code?: string } | undefined)?.code === DELAY_NOTICE_RECENT_CODE;
}

export function describeDelayNoticeError(err: unknown): string {
  const e = err as { message?: string } | undefined;
  return e?.message || 'Could not send the delay notice. Please try again.';
}

export function formatDelayDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
}
