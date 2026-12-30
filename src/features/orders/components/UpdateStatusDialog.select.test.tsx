import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UpdateStatusDialog } from './UpdateStatusDialog';

const mutateAsync = vi.fn().mockResolvedValue({ success: true });

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('../hooks/useOrders', () => ({ useUpdateOrderStatus: () => ({ mutateAsync, isPending: false }) }));

describe('UpdateStatusDialog status picker', () => {
  it('shows the status label and submits the stored value', async () => {
    render(<UpdateStatusDialog open onOpenChange={vi.fn()} orderId="9" orderNumber="UP-9" currentStatus="printing" initialStatus="ready_to_dispatch" />);
    const picker = screen.getByRole('combobox', { name: 'New status' });
    expect(picker).toHaveTextContent('Ready to Dispatch');
    expect(picker).not.toHaveTextContent('ready_to_dispatch');
    fireEvent.click(screen.getByRole('button', { name: 'Update Status' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ status: 'ready_to_dispatch' })));
  });
});
