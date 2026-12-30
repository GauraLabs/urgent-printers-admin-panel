import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DispatchOrderClient } from './DispatchOrderClient';

const mutateAsync = vi.fn().mockResolvedValue({});

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => ({ canManageShipping: true }) }));
vi.mock('@/features/shipping/hooks/useShipping', () => ({ useCreateShipment: () => ({ mutateAsync, isPending: false }) }));
vi.mock('@/features/shipping/components/ManualShipmentDialog', () => ({ ManualShipmentDialog: () => null }));
vi.mock('@/features/orders/components/OrderDetail/OrderItems', () => ({ OrderItems: () => null }));
vi.mock('@/features/orders/hooks/useOrderDetail', () => {
  const order = {
    id: '5', order_number: 'UP-5', customer_name: 'A', customer_email: 'a@example.com', items: [],
    status: 'ready_to_dispatch', total_amount: 100,
    shipping_address: { full_name: 'A', phone: '+919800000000', line1: '1 Road', line2: '', city: 'Pune', state: 'MH', pincode: '411001', country: 'India' },
  };
  return { useOrderDetail: () => ({ data: order, isLoading: false, error: null }) };
});
vi.mock('@/lib/api/shipping', () => ({
  checkServiceability: vi.fn().mockResolvedValue({
    is_serviceable: true,
    couriers: [{ courier_id: '1', name: 'Delhivery Surface', rate: 80, min_days: 3, max_days: 5, cod_available: false }],
  }),
}));

describe('DispatchOrderClient courier choice', () => {
  it('lists the courier by name and submits the courier id', async () => {
    render(<DispatchOrderClient orderId="5" />);
    fireEvent.click(screen.getByRole('button', { name: /Check Couriers/ }));
    fireEvent.click(await screen.findByRole('radio', { name: /Delhivery Surface/ }));
    fireEvent.click(screen.getByRole('button', { name: /Create Shipment/ }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ orderId: '5', courier: '1' })));
  });
});
