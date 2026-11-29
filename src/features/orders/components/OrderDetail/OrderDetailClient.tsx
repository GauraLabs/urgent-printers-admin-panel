'use client';

import Link from 'next/link';
import { ArrowLeft, PackageX } from 'lucide-react';
import { useOrderDetail } from '../../hooks/useOrderDetail';
import { PageHeader } from '@/components/layout/PageHeader';
import { OrderActions } from './OrderActions';
import { OrderTimeline } from './OrderTimeline';
import { OrderProofs } from './OrderProofs';
import { OrderItems } from './OrderItems';
import { OrderCustomer } from './OrderCustomer';
import { OrderPayment } from './OrderPayment';
import { OrderShipping } from './OrderShipping';
import { OrderNotes } from './OrderNotes';
import { OrderCoupon } from './OrderCoupon';
import { ContactCustomerActions } from './ContactCustomerActions';
import { StatusBadge } from '@/components/common/StatusBadge';
import { PageSkeleton } from '@/components/common/LoadingSkeleton';
import { formatPrice } from '@/lib/utils/formatPrice';
import { ROUTES } from '@/lib/constants/routes';
import type { ApiError, OrderStatus } from '@/types';

export function OrderDetailClient({ id }: { id: string }) {
  const { data: order, isLoading, error } = useOrderDetail(id);

  if (isLoading) return <PageSkeleton />;

  const apiError = error as ApiError | null;
  const isNotFound = apiError?.status === 404;

  if (isNotFound) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <PackageX className="h-12 w-12 text-[var(--text-muted)] mb-4" />
        <h2 className="text-base font-semibold text-[var(--text-primary)] mb-1">Order not found</h2>
        <p className="text-sm text-[var(--text-secondary)] mb-6">
          No order with ID <span className="font-mono">{id}</span> exists.
        </p>
        <Link
          href={ROUTES.ORDERS}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to orders
        </Link>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <p className="text-sm text-[var(--danger)] mb-4">
          {apiError?.message ?? 'Failed to load order. Please try again.'}
        </p>
        <Link
          href={ROUTES.ORDERS}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to orders
        </Link>
      </div>
    );
  }

  if (!order) return null;

  return (
    <div>
      <PageHeader
        title={order.order_number}
        description={`${order.customer_name} · ${formatPrice(order.total_amount)}`}
        actions={
          <div className="flex items-center gap-2">
            <StatusBadge status={order.status as OrderStatus} />
            <Link
              href={ROUTES.ORDERS}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-[var(--border)] rounded-lg bg-[var(--surface)] text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All Orders
            </Link>
          </div>
        }
      />

      <OrderActions order={order} />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <OrderTimeline history={order.status_history} />
          {!['printing', 'shipped', 'delivered', 'cancelled', 'refund_initiated', 'refunded'].includes(order.status) && (
            <OrderProofs order={order} />
          )}
          <OrderItems items={order.items} />
        </div>

        <div className="space-y-4">
          <OrderCustomer
            customer_id={order.customer_id}
            customer_name={order.customer_name}
            customer_email={order.customer_email}
            customer_phone={order.customer_phone}
            customer_total_orders={order.customer_total_orders}
          />
          {(order.needs_manual_update || order.contact_phone) && (
            <ContactCustomerActions
              orderId={order.id}
              orderNumber={order.order_number}
              orderStatus={order.status}
              customerName={order.contact_name}
              contactPhone={order.contact_phone}
              needsManualUpdate={order.needs_manual_update}
              shipping={order.shipping}
            />
          )}
          <OrderPayment payment={order.payment} />
          <OrderShipping
            address={order.shipping_address}
            shipping={order.shipping}
            orderId={order.id}
            orderNumber={order.order_number}
            orderStatus={order.status}
          />

          {order.coupon_code && (
            <OrderCoupon
              code={order.coupon_code}
              discountAmount={order.discount_amount}
              snapshot={order.coupon_snapshot}
              appliedTo={order.coupon_applied_to}
            />
          )}
        </div>
      </div>

      <div className="mt-4">
        <OrderNotes orderId={order.id} notes={order.notes} />
      </div>
    </div>
  );
}
