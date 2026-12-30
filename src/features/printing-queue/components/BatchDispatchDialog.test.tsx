import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BatchDispatchDialog } from './BatchDispatchDialog';
import type { PrintingQueueItem } from '@/lib/api/printingQueue';

const mutateAsync = vi.fn().mockResolvedValue([{ success: true }]);

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock('../hooks/usePrintingQueue', () => ({ useCreateShipmentsBulk: () => ({ mutateAsync, isPending: false }) }));
vi.mock('@/features/shipping/components/ManualShipmentDialog', () => ({ ManualShipmentDialog: () => null }));
vi.mock('@/lib/api/printingQueue', () => ({
  getServiceabilityBulk: vi.fn().mockResolvedValue([
    { order_id: '5', error: null, couriers: [{ courier_id: '1', name: 'Delhivery Surface', rate: 80, min_days: 3, max_days: 5 }] },
  ]),
}));

const orders = [{ id: '5', order_id: '5', order_number: 'UP-5', customer_name: 'A', product_name: 'Cards' }] as PrintingQueueItem[];

describe('BatchDispatchDialog courier picker', () => {
  it('shows the courier name and submits the courier id', async () => {
    render(<BatchDispatchDialog open onOpenChange={vi.fn()} orders={orders} onSuccess={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole('combobox')).toHaveTextContent('Delhivery Surface'));
    fireEvent.click(screen.getByRole('button', { name: /Create 1 Shipment/ }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith([{ order_id: '5', courier: '1' }]));
  });
});
