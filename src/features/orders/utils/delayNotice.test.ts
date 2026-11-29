import { describe, expect, it } from 'vitest';
import { canNotifyDelay, tomorrowIst } from './delayNotice';
import type { OrderStatus } from '@/types';

describe('canNotifyDelay', () => {
  it.each(['confirmed', 'artwork_pending', 'artwork_approved', 'printing', 'ready_to_dispatch'] as OrderStatus[])(
    'allows %s with orders.edit',
    (s) => expect(canNotifyDelay(s, true)).toBe(true),
  );
  it.each(['pending_payment', 'shipped', 'delivered', 'cancelled', 'refunded'] as OrderStatus[])(
    'hides %s',
    (s) => expect(canNotifyDelay(s, true)).toBe(false),
  );
  it('hides without orders.edit', () => expect(canNotifyDelay('printing', false)).toBe(false));
});

describe('tomorrowIst', () => {
  it('rolls over using the IST calendar day', () => {
    expect(tomorrowIst(Date.parse('2026-11-29T10:00:00Z'))).toBe('2026-11-30');
    expect(tomorrowIst(Date.parse('2026-11-29T19:00:00Z'))).toBe('2026-12-01');
  });
});
