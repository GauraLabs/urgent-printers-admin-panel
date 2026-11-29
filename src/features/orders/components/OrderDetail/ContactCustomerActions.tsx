'use client';

import { Phone, MessageSquare, Copy, CheckCheck, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { buttonVariants, Button } from '@/components/ui/button';
import { usePermissions } from '@/hooks/usePermissions';
import { useAddOrderNote } from '../../hooks/useOrders';
import { buildStatusSms, buildSmsHref, buildTelHref, normalizePhone } from '../../lib/buildStatusSms';
import { ORDER_STATUS_LABELS } from '@/lib/constants/orderStatuses';
import { cn } from '@/lib/utils/cn';
import type { OrderStatus, OrderShippingInfo } from '@/types';

interface Props {
  orderId: string;
  orderNumber: string;
  orderStatus: OrderStatus;
  customerName: string | null;
  contactPhone: string | null;
  needsManualUpdate: boolean;
  shipping: Pick<OrderShippingInfo, 'courier' | 'tracking_number' | 'tracking_url'>;
}

export function ContactCustomerActions({
  orderId,
  orderNumber,
  orderStatus,
  customerName,
  contactPhone,
  needsManualUpdate,
  shipping,
}: Props) {
  const { canEditOrders } = usePermissions();
  const addNote = useAddOrderNote();

  const phone = normalizePhone(contactPhone);
  const telHref = phone ? buildTelHref(phone) : null;
  const message = buildStatusSms({
    status: orderStatus,
    orderNumber,
    customerName,
    courier: shipping.courier,
    trackingNumber: shipping.tracking_number,
    trackingUrl: shipping.tracking_url,
  });
  const smsHref = phone ? buildSmsHref(phone, message) : null;
  const linkClass = buttonVariants({ variant: needsManualUpdate ? 'default' : 'outline', size: 'sm' });

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      toast.success('Message copied');
    } catch {
      toast.error('Could not copy the message');
    }
  }

  async function logContacted(method: 'call' | 'SMS') {
    try {
      await addNote.mutateAsync({
        id: orderId,
        content: `Contacted customer by ${method} (status: ${ORDER_STATUS_LABELS[orderStatus]})`,
      });
      toast.success('Contact logged');
    } catch {
      toast.error('Failed to log contact');
    }
  }

  return (
    <div
      data-testid="contact-customer-actions"
      className={cn(
        'rounded-xl border p-4',
        needsManualUpdate
          ? 'border-[var(--warning-border)] bg-[var(--warning-bg)]'
          : 'border-[var(--border)] bg-[var(--surface)]',
      )}
    >
      <div className="mb-3 flex items-start gap-2">
        {needsManualUpdate && <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[var(--warning)]" />}
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {needsManualUpdate ? 'Needs manual update' : 'Contact customer'}
          </h3>
          {needsManualUpdate && (
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              No email and no WhatsApp. Update this customer by call or SMS from your phone.
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {telHref ? (
          <a href={telHref} className={linkClass}>
            <Phone /> Call
          </a>
        ) : (
          <Button size="sm" variant="outline" disabled>
            <Phone /> Call
          </Button>
        )}
        {smsHref ? (
          <a href={smsHref} className={linkClass}>
            <MessageSquare /> Send SMS
          </a>
        ) : (
          <Button size="sm" variant="outline" disabled>
            <MessageSquare /> Send SMS
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={copyMessage}>
          <Copy /> Copy message
        </Button>
        {canEditOrders && (
          <>
            <Button size="sm" variant="outline" onClick={() => logContacted('call')} disabled={addNote.isPending}>
              <CheckCheck /> Log call
            </Button>
            <Button size="sm" variant="outline" onClick={() => logContacted('SMS')} disabled={addNote.isPending}>
              <CheckCheck /> Log SMS
            </Button>
          </>
        )}
      </div>

      {!phone && (
        <p data-testid="no-phone-reason" className="mt-2 text-xs text-[var(--text-muted)]">
          No valid phone number on file for this customer or the shipping address, so calling and SMS are unavailable.
        </p>
      )}

      <p className="mt-3 rounded-md bg-[var(--surface-secondary)] px-2.5 py-2 text-[11px] text-[var(--text-secondary)]" data-testid="sms-preview">
        {message}
      </p>
    </div>
  );
}
