'use client';

import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { AlertTriangle, Clock } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useNotifyOrderDelay } from '../hooks/useOrders';
import {
  DELAY_REASON_MAX,
  describeDelayNoticeError,
  formatDelayDate,
  isDelayNoticeRecent,
  tomorrowIst,
} from '../utils/delayNotice';

function makeSchema(minDate: string) {
  return z.object({
    reason: z.string().max(DELAY_REASON_MAX, `Reason can be at most ${DELAY_REASON_MAX} characters`),
    newDate: z.string().refine((v) => v === '' || v >= minDate, 'Pick a date after today'),
  });
}
type FormValues = z.infer<ReturnType<typeof makeSchema>>;

interface NotifyDelayDialogProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  orderId: string;
  orderNumber: string;
  customerHasEmail: boolean;
  onRecentlyNotified: () => void;
}

export function NotifyDelayDialog({
  open, onOpenChange, orderId, orderNumber, customerHasEmail, onRecentlyNotified,
}: NotifyDelayDialogProps) {
  const mutation = useNotifyOrderDelay();
  const uid = useId();
  const minDate = tomorrowIst();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(makeSchema(minDate)),
    defaultValues: { reason: '', newDate: '' },
  });

  const reason = watch('reason') ?? '';
  const newDate = watch('newDate') ?? '';
  const cleanReason = reason.trim().replace(/\s+/g, ' ');

  function handleOpenChange(v: boolean) {
    reset();
    setErrorMessage(null);
    onOpenChange(v);
  }

  async function onSubmit(values: FormValues) {
    setErrorMessage(null);
    try {
      const result = await mutation.mutateAsync({
        id: orderId,
        reason: values.reason.trim() || null,
        new_expected_date: values.newDate || null,
      });
      if (result.customer_has_email) {
        toast.success(`Delay notice sent for ${orderNumber}`);
      } else {
        toast.warning(`In-app delay notice sent for ${orderNumber}`, {
          description: 'This customer has no email on file. Call or SMS them to let them know.',
        });
      }
      handleOpenChange(false);
    } catch (err: unknown) {
      const message = describeDelayNoticeError(err);
      setErrorMessage(message);
      if (isDelayNoticeRecent(err)) {
        toast.error(message);
        onRecentlyNotified();
        handleOpenChange(false);
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[var(--warning-bg)] flex items-center justify-center flex-shrink-0">
              <Clock className="h-4 w-4 text-[var(--warning)]" />
            </div>
            <DialogTitle>Notify customer of delay</DialogTitle>
          </div>
          <DialogDescription>
            Sends {orderNumber}&apos;s customer an in-app notice{customerHasEmail ? ' and an email' : ''}. A notice can be sent once every 24 hours.
          </DialogDescription>
        </DialogHeader>

        {!customerHasEmail && (
          <div role="note" className="flex gap-2 p-3 text-xs rounded-lg border border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)]">
            <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-px" />
            <p>This customer has no email on file, so only an in-app notice will go out. Call or SMS them as well.</p>
          </div>
        )}

        {errorMessage && (
          <div role="alert" className="p-3 text-xs rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]">
            {errorMessage}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 pt-2">
          <div>
            <label htmlFor={`${uid}-reason`} className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
              Reason <span className="text-[var(--text-muted)] font-normal">(optional)</span>
            </label>
            <textarea
              id={`${uid}-reason`}
              {...register('reason')}
              rows={3}
              aria-describedby={`${uid}-reason-hint`}
              placeholder="e.g. Machine maintenance at our press"
              className="w-full px-3 py-2 text-sm bg-[var(--surface)] border border-[var(--border)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] resize-none"
            />
            <div className="mt-1 flex items-start justify-between gap-2 text-xs">
              <p id={`${uid}-reason-hint`} className="text-[var(--text-muted)]">
                The customer sees this word-for-word.
              </p>
              <span
                aria-live="polite"
                className={reason.length > DELAY_REASON_MAX ? 'text-[var(--danger)]' : 'text-[var(--text-muted)]'}
              >
                {`${reason.length}/${DELAY_REASON_MAX}`}
              </span>
            </div>
            {errors.reason && <p className="mt-1 text-xs text-[var(--danger)]">{errors.reason.message}</p>}
          </div>

          <div>
            <label htmlFor={`${uid}-date`} className="block text-xs font-medium text-[var(--text-primary)] mb-1.5">
              New expected delivery date <span className="text-[var(--text-muted)] font-normal">(optional)</span>
            </label>
            <input
              id={`${uid}-date`}
              type="date"
              min={minDate}
              {...register('newDate')}
              className="w-full px-3 py-2 text-sm bg-[var(--surface)] border border-[var(--border)] rounded-lg text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
            />
            {errors.newDate && <p className="mt-1 text-xs text-[var(--danger)]">{errors.newDate.message}</p>}
          </div>

          <div data-testid="delay-preview" className="p-3 text-xs space-y-1 rounded-lg bg-[var(--surface-2,var(--surface))] border border-[var(--border)] text-[var(--text-secondary,var(--text-muted))]">
            <p className="font-medium text-[var(--text-primary)]">Customer will be told: &ldquo;A quick update on your order&rdquo;</p>
            <p>
              Your order #{orderNumber} is taking a little longer than planned
              {cleanReason ? `: ${cleanReason}${/[.!?]$/.test(cleanReason) ? '' : '.'}` : '.'}
            </p>
            <p>
              {newDate
                ? `We now expect it to reach you by ${formatDelayDate(newDate)}.`
                : "We'll update you as soon as it moves."}
            </p>
            <p>Sorry for the wait, and thank you for your patience.</p>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Sending…' : 'Send notice'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
