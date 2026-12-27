'use client';

import Link from 'next/link';
import { Badge, StatusBadge } from '@/components/common/StatusBadge';
import { ORDER_STATUS_LABELS } from '@/lib/constants/orderStatuses';
import { ROUTES } from '@/lib/constants/routes';
import { formatDate } from '@/lib/utils/formatDate';
import { formatPrice } from '@/lib/utils/formatPrice';
import { usePermissions } from '@/hooks/usePermissions';
import type { ConversationDetail, InboxOrder, OrderStatus } from '@/types';

function isOrderStatus(status: string): status is OrderStatus {
  return status in ORDER_STATUS_LABELS;
}

const humanise = (value: string) => value.replace(/_/g, ' ');

function OrderCard({ order }: { order: InboxOrder }) {
  return (
    <li className="rounded-lg border border-border p-2.5">
      <div className="flex items-center justify-between gap-2">
        <Link href={ROUTES.ORDER_DETAIL(order.id)} className="truncate text-[12px] font-semibold text-primary hover:underline">
          {order.order_number}
        </Link>
        <span className="text-[12px] font-medium text-foreground">{formatPrice(order.total_amount)}</span>
      </div>
      <p className="text-[11px] text-muted-foreground">{formatDate(order.created_at)}</p>
      <div className="mt-1">
        {isOrderStatus(order.status) ? <StatusBadge status={order.status} /> : <Badge label={humanise(order.status)} />}
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">
        Payment: {humanise(order.payment_status)}
        {order.payment_method ? ` (${humanise(order.payment_method)})` : ''}
        {order.refund_amount ? ` · Refund ${formatPrice(order.refund_amount)}` : ''}
      </p>
    </li>
  );
}

export function ContactPanel({ detail }: { detail: ConversationDetail }) {
  const { can, canViewCustomers } = usePermissions();
  const { conversation, customer, orders } = detail;

  return (
    <div className="space-y-4 p-3 text-[12px]">
      <section>
        <p className="break-words text-[13px] font-semibold text-foreground">{conversation.display_name}</p>
        {conversation.phone ? (
          <a href={`tel:${conversation.phone}`} className="text-primary hover:underline">{conversation.phone}</a>
        ) : (
          <p className="text-muted-foreground">Number not shared by WhatsApp</p>
        )}
      </section>

      <section className="space-y-1">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Account</h3>
        {customer ? (
          <>
            <p className="break-words text-foreground">{customer.name || 'Unnamed customer'}</p>
            {customer.phone && <p className="text-muted-foreground">{customer.phone}</p>}
            <p className="text-muted-foreground">
              WhatsApp order updates: {customer.whatsapp_opt_in ? 'on' : 'off'}
            </p>
            {canViewCustomers && (
              <Link href={ROUTES.CUSTOMER_DETAIL(customer.id)} className="text-primary hover:underline">View profile</Link>
            )}
          </>
        ) : (
          <p className="text-muted-foreground">No account matches this number.</p>
        )}
      </section>

      {can('orders.view') && orders !== null && (
        <section className="space-y-2">
          <h3 className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Recent orders</h3>
          {orders.length === 0 ? (
            <p className="text-muted-foreground">No orders found.</p>
          ) : (
            <ul className="space-y-2">
              {orders.map((order) => <OrderCard key={order.id} order={order} />)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
