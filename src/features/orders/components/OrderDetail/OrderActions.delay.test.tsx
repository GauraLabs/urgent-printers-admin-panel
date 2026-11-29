import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { OrderActions } from './OrderActions';
import type { OrderWithDetails } from '@/types';

const perms = vi.hoisted(() => ({ canEditOrders: true }));

vi.mock('@/hooks/usePermissions', () => ({
  usePermissions: () => ({ can: () => false, isSuperAdmin: false, canEditOrders: perms.canEditOrders }),
}));
vi.mock('../../hooks/useOrders', () => ({
  useCancelOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateOrderStatus: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useNotifyOrderDelay: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateRefund: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useResolveRefund: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('../UpdateStatusDialog', () => ({ UpdateStatusDialog: () => null }));
vi.mock('../RefundDialog', () => ({ RefundDialog: () => null }));
vi.mock('../ResolveRefundDialog', () => ({ ResolveRefundDialog: () => null }));

function order(status: string): OrderWithDetails {
  return {
    id: '1', order_number: 'UP-1', status, customer_email: 'a@b.com',
    payment: { amount: 100 },
  } as unknown as OrderWithDetails;
}

describe('OrderActions delay action', () => {
  it('shows for an allowed status with orders.edit', () => {
    perms.canEditOrders = true;
    render(<OrderActions order={order('printing')} />);
    expect(screen.getByRole('button', { name: /Notify of delay/ })).toBeEnabled();
  });

  it('is hidden without orders.edit', () => {
    perms.canEditOrders = false;
    render(<OrderActions order={order('printing')} />);
    expect(screen.queryByRole('button', { name: /Notify of delay/ })).not.toBeInTheDocument();
  });

  it('is hidden for a disallowed status', () => {
    perms.canEditOrders = true;
    render(<OrderActions order={order('shipped')} />);
    expect(screen.queryByRole('button', { name: /Notify of delay/ })).not.toBeInTheDocument();
  });
});
