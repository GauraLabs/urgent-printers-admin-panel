'use client';

import { useEffect, useState } from 'react';
import { Clock, Info, Loader2, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { formatRemaining, MAX_MESSAGE_LENGTH, windowRemainingMs } from '../utils/inbox';

interface ReplyFooterProps {
  canReply: boolean;
  draft: string;
  onDraftChange: (text: string) => void;
  onSend: () => void;
  isSending: boolean;
  windowExpiresAt: string | null;
  clockOffsetMs: number;
  /** The server refused a send as out of window for this expiry. */
  closedByServer: boolean;
  assignedToOther: string | null;
  onTakeOver: () => void;
  isTakingOver: boolean;
  phone: string | null;
}

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function ReplyFooter({
  canReply,
  draft,
  onDraftChange,
  onSend,
  isSending,
  windowExpiresAt,
  clockOffsetMs,
  closedByServer,
  assignedToOther,
  onTakeOver,
  isTakingOver,
  phone,
}: ReplyFooterProps) {
  const now = useNow(1000);
  const remaining = closedByServer ? 0 : windowRemainingMs(windowExpiresAt, clockOffsetMs, now);
  const windowClosed = remaining <= 0;
  const disabled = windowClosed || assignedToOther !== null;

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    // On touch keyboards Enter should insert a new line.
    if (window.matchMedia?.('(pointer: coarse)').matches) return;
    e.preventDefault();
    if (!disabled && !isSending) onSend();
  }

  return (
    <div className="space-y-2 border-t border-border p-3">
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground" role="status">
        <Clock className="h-3 w-3 flex-shrink-0" />
        {windowClosed ? (
          <span>
            The 24 hour reply window is closed. It reopens when the customer messages again.
            {phone && (
              <>
                {' '}To reach them now, call{' '}
                <a href={`tel:${phone}`} className="text-primary underline underline-offset-2">{phone}</a>.
              </>
            )}
          </span>
        ) : (
          <span>Reply window closes in {formatRemaining(remaining)}</span>
        )}
      </p>

      {!canReply ? (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
          <p>You have view-only access to the inbox. The &ldquo;Reply on WhatsApp&rdquo; permission is required to reply, take over or close chats. Opening a chat does not mark it as read.</p>
        </div>
      ) : (
        <>
          {assignedToOther !== null && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-[12px] text-muted-foreground">
              <span>Assigned to {assignedToOther}. Take over to reply.</span>
              <Button size="xs" variant="outline" disabled={isTakingOver} onClick={onTakeOver}>Take over</Button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <Textarea
              value={draft}
              onChange={(e) => onDraftChange(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={disabled}
              readOnly={isSending}
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder="Type a reply"
              aria-label="Reply message"
              className="max-h-32 min-h-10 resize-none"
            />
            <Button onClick={onSend} disabled={disabled || isSending || !draft.trim()} aria-label="Send reply">
              {isSending ? <Loader2 className="animate-spin" /> : <Send />}
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
