import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { NotifyDelayDialog } from './NotifyDelayDialog';
import { tomorrowIst } from '../utils/delayNotice';

const mutateAsync = vi.fn();
const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), warning: vi.fn() }));

vi.mock('sonner', () => ({ toast }));
vi.mock('../hooks/useOrders', () => ({ useNotifyOrderDelay: () => ({ mutateAsync, isPending: false }) }));

function setup(customerHasEmail = true) {
  const onOpenChange = vi.fn();
  const onRecentlyNotified = vi.fn();
  render(
    <NotifyDelayDialog
      open
      onOpenChange={onOpenChange}
      orderId="42"
      orderNumber="UP-42"
      customerHasEmail={customerHasEmail}
      onRecentlyNotified={onRecentlyNotified}
    />,
  );
  return { onOpenChange, onRecentlyNotified };
}

const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send notice' }));

beforeEach(() => {
  mutateAsync.mockReset();
  Object.values(toast).forEach((f) => typeof f === 'function' && 'mockReset' in f && f.mockReset());
});

describe('NotifyDelayDialog', () => {
  it('sends nulls when both fields are blank', async () => {
    mutateAsync.mockResolvedValue({ customer_has_email: true });
    const { onOpenChange } = setup();
    send();
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync).toHaveBeenCalledWith({ id: '42', reason: null, new_expected_date: null });
    expect(toast.success).toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('sends the trimmed reason and date, and shows the word-for-word hint, counter and preview', async () => {
    mutateAsync.mockResolvedValue({ customer_has_email: true });
    setup();
    expect(screen.getByText(/word-for-word/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: '  Machine repair ' } });
    expect(screen.getByText('17/300')).toBeInTheDocument();
    const date = tomorrowIst();
    const input = screen.getByLabelText(/New expected delivery date/);
    expect(input).toHaveAttribute('min', date);
    fireEvent.change(input, { target: { value: date } });
    const preview = screen.getByTestId('delay-preview');
    expect(preview).toHaveTextContent('A quick update on your order');
    expect(preview).toHaveTextContent('Your order #UP-42 is taking a little longer than planned: Machine repair.');
    expect(preview).toHaveTextContent('We now expect it to reach you by');
    expect(preview).toHaveTextContent('Sorry for the wait, and thank you for your patience.');
    send();
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(mutateAsync).toHaveBeenCalledWith({ id: '42', reason: 'Machine repair', new_expected_date: date });
  });

  it('previews the no-reason, no-date wording', () => {
    setup();
    const preview = screen.getByTestId('delay-preview');
    expect(preview).toHaveTextContent('Your order #UP-42 is taking a little longer than planned.');
    expect(preview).toHaveTextContent("We'll update you as soon as it moves.");
    expect(preview).not.toHaveTextContent('We now expect');
  });

  it('blocks reasons over 300 characters', async () => {
    setup();
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'x'.repeat(301) } });
    send();
    expect(await screen.findByText(/at most 300/)).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('blocks a date that is not in the future', async () => {
    setup();
    fireEvent.change(screen.getByLabelText(/New expected delivery date/), { target: { value: '2020-01-01' } });
    send();
    expect(await screen.findByText('Pick a date after today')).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it('warns before sending when the customer has no email, and again in the toast', async () => {
    mutateAsync.mockResolvedValue({ customer_has_email: false });
    setup(false);
    expect(screen.getByRole('note')).toHaveTextContent(/no email on file/i);
    send();
    await waitFor(() => expect(toast.warning).toHaveBeenCalled());
    expect(toast.warning.mock.calls[0][1].description).toMatch(/Call or SMS/);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('shows no warning note when the customer has an email', () => {
    setup(true);
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('on delay_notice_recent shows the server message and flags the order as recently notified', async () => {
    mutateAsync.mockRejectedValue({ status: 409, code: 'delay_notice_recent', message: 'Already notified; try again in 5 hours' });
    const { onRecentlyNotified, onOpenChange } = setup();
    send();
    await waitFor(() => expect(onRecentlyNotified).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith('Already notified; try again in 5 hours');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('shows other server errors inline and keeps the dialog open', async () => {
    mutateAsync.mockRejectedValue({ status: 409, code: 'delay_notice_not_allowed', message: 'Order is already shipped' });
    const { onRecentlyNotified, onOpenChange } = setup();
    send();
    expect(await screen.findByRole('alert')).toHaveTextContent('Order is already shipped');
    expect(onRecentlyNotified).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});
