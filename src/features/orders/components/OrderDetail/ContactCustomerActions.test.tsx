import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ContactCustomerActions } from './ContactCustomerActions';

const mutateAsync = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const perms = vi.hoisted(() => ({ canEditOrders: true }));

vi.mock('sonner', () => ({ toast }));
vi.mock('../../hooks/useOrders', () => ({ useAddOrderNote: () => ({ mutateAsync, isPending: false }) }));
vi.mock('@/hooks/usePermissions', () => ({ usePermissions: () => ({ canEditOrders: perms.canEditOrders }) }));

const shipping = { courier: null, tracking_number: null, tracking_url: null };
const base = {
  orderId: '7', orderNumber: 'UP-7', orderStatus: 'printing' as const, customerName: 'Asha Rao',
  contactPhone: '+919876543210', needsManualUpdate: true, shipping,
};

beforeEach(() => {
  mutateAsync.mockReset(); toast.success.mockReset(); toast.error.mockReset();
  perms.canEditOrders = true;
});

describe('ContactCustomerActions', () => {
  it('renders call and sms links with the phone and encoded body', () => {
    render(<ContactCustomerActions {...base} />);
    expect(screen.getByRole('link', { name: /call/i })).toHaveAttribute('href', 'tel:+919876543210');
    const sms = screen.getByRole('link', { name: /send sms/i }).getAttribute('href') ?? '';
    expect(sms.startsWith('sms:+919876543210?&body=')).toBe(true);
    expect(decodeURIComponent(sms)).toContain('UP-7');
    expect(screen.getByText('Needs manual update')).toBeInTheDocument();
  });

  it('shows the neutral heading when not flagged', () => {
    render(<ContactCustomerActions {...base} needsManualUpdate={false} />);
    expect(screen.getByText('Contact customer')).toBeInTheDocument();
    expect(screen.queryByText('Needs manual update')).toBeNull();
  });

  it('disables call and sms with a reason when there is no phone', () => {
    render(<ContactCustomerActions {...base} contactPhone={null} />);
    expect(screen.queryByRole('link', { name: /call/i })).toBeNull();
    expect(screen.getByRole('button', { name: /^call$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^send sms$/i })).toBeDisabled();
    expect(screen.getByTestId('no-phone-reason')).toBeInTheDocument();
  });

  it('copies the message to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<ContactCustomerActions {...base} />);
    fireEvent.click(screen.getByRole('button', { name: /copy message/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0][0]).toContain('UP-7');
    expect(toast.success).toHaveBeenCalled();
  });

  it('logs a call note', async () => {
    mutateAsync.mockResolvedValue({ success: true });
    render(<ContactCustomerActions {...base} />);
    fireEvent.click(screen.getByRole('button', { name: /log call/i }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({
      id: '7', content: 'Contacted customer by call (status: Printing)',
    }));
    expect(toast.success).toHaveBeenCalledWith('Contact logged');
  });

  it('logs an SMS note', async () => {
    mutateAsync.mockResolvedValue({ success: true });
    render(<ContactCustomerActions {...base} />);
    fireEvent.click(screen.getByRole('button', { name: /log sms/i }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({
      id: '7', content: 'Contacted customer by SMS (status: Printing)',
    }));
  });

  it('shows an error toast when logging fails', async () => {
    mutateAsync.mockRejectedValue(new Error('x'));
    render(<ContactCustomerActions {...base} />);
    fireEvent.click(screen.getByRole('button', { name: /log call/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('Failed to log contact'));
  });

  it.each(['*21*+919876543210#', '+91987654321?body=x', '12345', '+9198765432101234567', 'abc'])(
    'treats invalid phone %s as no phone',
    (contactPhone) => {
      render(<ContactCustomerActions {...base} contactPhone={contactPhone} />);
      expect(screen.queryByRole('link', { name: /call/i })).toBeNull();
      expect(screen.queryByRole('link', { name: /send sms/i })).toBeNull();
      expect(screen.getByRole('button', { name: /^call$/i })).toBeDisabled();
      expect(screen.getByRole('button', { name: /^send sms$/i })).toBeDisabled();
      expect(screen.getByTestId('no-phone-reason')).toBeInTheDocument();
    },
  );

  it('accepts a phone with spaces and dashes', () => {
    render(<ContactCustomerActions {...base} contactPhone="+91 98765-43210" />);
    expect(screen.getByRole('link', { name: /call/i })).toHaveAttribute('href', 'tel:+919876543210');
  });

  it('hides the log buttons without orders.edit but keeps call/sms/copy', () => {
    perms.canEditOrders = false;
    render(<ContactCustomerActions {...base} />);
    expect(screen.queryByRole('button', { name: /log call/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /log sms/i })).toBeNull();
    expect(screen.getByRole('link', { name: /call/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /send sms/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copy message/i })).toBeInTheDocument();
  });
});
