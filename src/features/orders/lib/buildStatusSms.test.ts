import { describe, expect, it } from 'vitest';
import { buildStatusSms, buildSmsHref, buildTelHref } from './buildStatusSms';
import type { OrderStatus } from '@/types';

const STATUSES: OrderStatus[] = [
  'placed', 'confirmed', 'artwork_pending', 'artwork_approved', 'printing',
  'ready_to_dispatch', 'shipped', 'delivered', 'cancelled', 'refund_initiated', 'refunded',
];
const TRACKING = { trackingUrl: 'https://track.example.com/AWB123', trackingNumber: 'AWB123', courier: 'Delhivery' };

describe('buildStatusSms', () => {
  it.each(STATUSES)('%s: contains order number and signature, plain ASCII, single SMS', (status) => {
    const withTracking = buildStatusSms({ status, orderNumber: 'UP-1001', customerName: 'Asha Rao', ...TRACKING });
    const without = buildStatusSms({ status, orderNumber: 'UP-1001' });
    for (const msg of [withTracking, without]) {
      expect(msg).toContain('UP-1001');
      expect(msg.endsWith('- Urgent Printers')).toBe(true);
      expect(/^[\x20-\x7E]+$/.test(msg)).toBe(true);
      expect(msg.length).toBeLessThanOrEqual(160);
    }
  });

  it('shipped with tracking includes courier, number and link', () => {
    const msg = buildStatusSms({ status: 'shipped', orderNumber: 'UP-1', ...TRACKING });
    expect(msg).toContain('via Delhivery');
    expect(msg).toContain('Tracking no: AWB123');
    expect(msg).toContain('https://track.example.com/AWB123');
  });

  it('shipped without tracking omits tracking text gracefully', () => {
    const msg = buildStatusSms({ status: 'shipped', orderNumber: 'UP-1', trackingUrl: null, trackingNumber: '', courier: null });
    expect(msg).toBe('Hi, your order UP-1 has been shipped. - Urgent Printers');
    expect(msg).not.toContain('Track');
  });

  it('shipped with only a tracking number omits the link', () => {
    const msg = buildStatusSms({ status: 'shipped', orderNumber: 'UP-1', trackingNumber: 'X9' });
    expect(msg).toContain('Tracking no: X9.');
    expect(msg).not.toContain('http');
  });

  it('ignores tracking for non-shipped statuses', () => {
    expect(buildStatusSms({ status: 'printing', orderNumber: 'UP-1', ...TRACKING })).not.toContain('AWB123');
  });

  it('uses only the first name', () => {
    expect(buildStatusSms({ status: 'printing', orderNumber: 'UP-1', customerName: 'Asha Rao' })).toMatch(/^Hi Asha, /);
  });

  it.each([null, undefined, '', '   '])('uses a bare greeting when the name is %j', (customerName) => {
    const msg = buildStatusSms({ status: 'printing', orderNumber: 'UP-1', customerName });
    expect(msg).toMatch(/^Hi, your order/);
    expect(msg).not.toContain('Unknown');
  });

  it.each(['Unknown', 'unknown', ' UNKNOWN '])('treats the literal %j as no name', (customerName) => {
    const msg = buildStatusSms({ status: 'printing', orderNumber: 'UP-1', customerName });
    expect(msg).toBe('Hi, your order UP-1 is being printed. - Urgent Printers');
  });

  it.each(STATUSES)('%s: nameless message stays within 160 characters', (status) => {
    expect(buildStatusSms({ status, orderNumber: 'UP-1001', ...TRACKING }).length).toBeLessThanOrEqual(160);
  });

  it('strips non-ASCII characters from dynamic values', () => {
    const msg = buildStatusSms({ status: 'shipped', orderNumber: 'UP-1', customerName: 'Zoë', courier: 'Blue—Dart ₹' });
    expect(/^[\x20-\x7E]+$/.test(msg)).toBe(true);
    expect(msg).not.toContain('₹');
    expect(msg).not.toContain('—');
  });
});

describe('href builders', () => {
  it('builds a tel link', () => {
    expect(buildTelHref('+919876543210')).toBe('tel:+919876543210');
  });

  it('builds an sms link with ?&body= and URL-encodes the message', () => {
    const msg = buildStatusSms({ status: 'shipped', orderNumber: 'UP-1', ...TRACKING });
    const href = buildSmsHref('+919876543210', msg) ?? '';
    expect(href.startsWith('sms:+919876543210?&body=')).toBe(true);
    const body = href.slice('sms:+919876543210?&body='.length);
    expect(body).not.toMatch(/[ &?#]/);
    expect(body).toContain('https%3A%2F%2Ftrack.example.com%2FAWB123');
    expect(decodeURIComponent(body)).toBe(msg);
  });
});

describe('phone validation', () => {
  it('returns null hrefs for invalid phones', () => {
    for (const bad of ['*21*123#', '+919876543210?body=x', '123', '', '+1234567890123456']) {
      expect(buildTelHref(bad)).toBeNull();
      expect(buildSmsHref(bad, 'hi')).toBeNull();
    }
  });

  it('strips spaces and dashes from valid phones', () => {
    expect(buildTelHref('+91 98765-43210')).toBe('tel:+919876543210');
  });
});
