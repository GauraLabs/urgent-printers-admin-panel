import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StockEditDialog } from './StockEditDialog';
import * as client from '@/lib/api/client';
import { toast } from 'sonner';
import type { ProductSummary } from '@/types';

vi.mock('@/lib/api/client');
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const mocked = vi.mocked(client);

const P = { id: '7', name: 'Cards', track_inventory: true, stock_quantity: 100, images: [], sides_options: [], pricing_tiers: [] } as unknown as ProductSummary;

function setup() {
  const onOpenChange = vi.fn();
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(<QueryClientProvider client={qc}><StockEditDialog product={P} onOpenChange={onOpenChange} /></QueryClientProvider>);
  return onOpenChange;
}

beforeEach(() => vi.clearAllMocks());

describe('StockEditDialog', () => {
  it('sends an atomic adjust delta', async () => {
    mocked.patch.mockResolvedValue({ ...P });
    const close = setup();
    fireEvent.change(screen.getByLabelText(/Units to add/), { target: { value: '-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update stock' }));
    await waitFor(() => expect(mocked.patch).toHaveBeenCalledWith('/admin/products/7/stock', { adjust: -20 }));
    await waitFor(() => expect(close).toHaveBeenCalledWith(false));
  });

  it('sends set with the expected loaded value', async () => {
    mocked.patch.mockResolvedValue({ ...P });
    setup();
    fireEvent.click(screen.getByRole('button', { name: 'Set exact count' }));
    fireEvent.change(screen.getByLabelText('New stock count'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update stock' }));
    await waitFor(() => expect(mocked.patch).toHaveBeenCalledWith('/admin/products/7/stock', { set: 500, expected: 100 }));
  });

  it('on 409 stays open and shows the live stock', async () => {
    mocked.patch.mockRejectedValue({ status: 409, code: 'stock_changed', message: 'x', current_stock_quantity: 60 });
    const close = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Set exact count' }));
    fireEvent.change(screen.getByLabelText('New stock count'), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Update stock' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('now 60');
    expect(screen.getByTestId('stock-current')).toHaveTextContent('60');
    expect(close).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
