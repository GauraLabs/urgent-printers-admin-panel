import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { OrdersTable } from './OrdersTable';
import type { Order } from '@/types';

const setNeedsManualUpdate = vi.hoisted(() => vi.fn());
const filters = vi.hoisted(() => ({ page: 1, page_size: 20, needs_manual_update: undefined as boolean | undefined }));

const mk = (id: string, flagged: boolean): Order => ({
  id, order_number: `UP-${id}`, status: 'placed', customer_id: 1, customer_name: 'A', customer_email: null,
  customer_phone: '+911', customer_whatsapp_opt_in: false, needs_manual_update: flagged, total_amount: 10,
  currency: 'INR', coupon_code: null, discount_amount: 0, subtotal: 10, refund_unconfirmed: false,
  turnaround: 'standard', created_at: '2026-01-01T00:00:00Z', updated_at: '',
});

vi.mock('next/link', () => ({ default: ({ children, href }: { children: React.ReactNode; href: string }) => <a href={href}>{children}</a> }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/common/DateRangePicker', () => ({ DateRangePicker: () => null }));
vi.mock('./UpdateStatusDialog', () => ({ UpdateStatusDialog: () => null }));
vi.mock('../hooks/useOrders', () => ({
  useCancelOrder: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useOrders: () => ({
    query: { data: { items: [mk('1', true), mk('2', false)], total: 2 }, isLoading: false },
    filters, setPage: vi.fn(), setSearch: vi.fn(), setStatus: vi.fn(), setTurnaround: vi.fn(),
    setDateRange: vi.fn(), setNeedsManualUpdate, sorting: [], setSorting: vi.fn(),
  }),
}));

describe('OrdersTable manual-update', () => {
  it('shows the badge only on flagged rows', () => {
    render(<OrdersTable />);
    expect(screen.getAllByText('Needs manual update', { selector: 'span' })).toHaveLength(1);
  });

  it('toggling the filter calls the setter', () => {
    render(<OrdersTable />);
    fireEvent.click(screen.getByRole('checkbox', { name: /needs manual update/i }));
    expect(setNeedsManualUpdate).toHaveBeenCalledWith(true);
  });
});
