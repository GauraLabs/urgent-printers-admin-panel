import type { OrderStatus } from '@/types';

export interface BuildStatusSmsInput {
  status: OrderStatus;
  orderNumber: string;
  trackingUrl?: string | null;
  trackingNumber?: string | null;
  courier?: string | null;
  customerName?: string | null;
}

const SIGNATURE = '- Urgent Printers';

// Non-GSM characters (rupee sign, em dash, smart quotes) would switch the SMS to UCS-2 and split it.
function toAscii(value: string): string {
  return value
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function clean(value: string | null | undefined): string {
  return value ? toAscii(value) : '';
}

function firstName(name: string | null | undefined): string {
  const cleaned = clean(name);
  if (cleaned.toLowerCase() === 'unknown') return '';
  return cleaned.split(' ')[0] ?? '';
}

export function buildStatusSms(input: BuildStatusSmsInput): string {
  const order = clean(input.orderNumber);
  const name = firstName(input.customerName);
  const hi = name ? `Hi ${name}, ` : 'Hi, ';
  const trackingUrl = clean(input.trackingUrl);
  const trackingNumber = clean(input.trackingNumber);
  const courier = clean(input.courier);

  let body: string;
  switch (input.status) {
    case 'placed':
      body = `${hi}we have received your order ${order}. We will confirm it shortly.`;
      break;
    case 'confirmed':
      body = `${hi}your order ${order} is confirmed. We will share the artwork proof with you soon.`;
      break;
    case 'artwork_pending':
      body = `${hi}the artwork proof for order ${order} is ready. We will call or message you to share it for your approval.`;
      break;
    case 'artwork_approved':
      body = `${hi}thank you for approving the artwork for order ${order}. It is now going into production.`;
      break;
    case 'printing':
      body = `${hi}your order ${order} is being printed.`;
      break;
    case 'ready_to_dispatch':
      body = `${hi}your order ${order} is printed and ready to dispatch. We will send tracking details soon.`;
      break;
    case 'shipped': {
      const via = courier ? ` via ${courier}` : '';
      const parts = [`${hi}your order ${order} has been shipped${via}.`];
      if (trackingNumber) parts.push(`Tracking no: ${trackingNumber}.`);
      if (trackingUrl) parts.push(`Track it here: ${trackingUrl}`);
      body = parts.join(' ');
      break;
    }
    case 'delivered':
      body = `${hi}your order ${order} has been delivered. Thank you for choosing us!`;
      break;
    case 'cancelled':
      body = `${hi}your order ${order} has been cancelled. Please contact us if you have any questions.`;
      break;
    case 'refund_initiated':
      body = `${hi}the refund for order ${order} has been initiated. It usually reaches your account in 5-7 working days.`;
      break;
    case 'refunded':
      body = `${hi}the refund for order ${order} has been completed. Please check your account.`;
      break;
  }

  const capitalised = body.charAt(0).toUpperCase() + body.slice(1);
  return `${capitalised} ${SIGNATURE}`;
}

const PHONE_PATTERN = /^\+?\d{7,15}$/;

export function normalizePhone(phone: string | null | undefined): string | null {
  const stripped = (phone ?? '').replace(/[\s-]+/g, '');
  return PHONE_PATTERN.test(stripped) ? stripped : null;
}

export function buildSmsHref(phone: string, message: string): string | null {
  const valid = normalizePhone(phone);
  return valid ? `sms:${valid}?&body=${encodeURIComponent(message)}` : null;
}

export function buildTelHref(phone: string): string | null {
  const valid = normalizePhone(phone);
  return valid ? `tel:${valid}` : null;
}
