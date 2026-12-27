'use client';

import { Fragment, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDate } from '@/lib/utils/formatDate';
import { cn } from '@/lib/utils/cn';
import { MessageAttachment } from './MessageAttachment';
import { FILES_NOT_ACCEPTED_CODE } from '../utils/inbox';
import type { InboxMessage } from '@/types';

const TYPE_LABELS: Record<string, string> = {
  image: 'Photo',
  document: 'Document',
  audio: 'Audio',
  video: 'Video',
  sticker: 'Sticker',
  location: 'Location',
  contacts: 'Contact card',
  reaction: 'Reaction',
  unsupported: 'Unsupported message',
};

function failureText(code: number | null): string {
  if (code === 131047) return 'Not delivered: the 24 hour window had closed';
  return code === null ? 'Not delivered' : `Not delivered (error ${code})`;
}

function MessageBubble({ message }: { message: InboxMessage }) {
  const outbound = message.direction === 'out';
  const failed = message.status === 'failed' && outbound;
  const senderLabel =
    message.sender === 'bot' ? 'Menu bot' : message.sender === 'staff' ? (message.admin_name ?? 'Staff') : null;

  return (
    <li className={cn('flex flex-col', outbound ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'max-w-[85%] space-y-1.5 rounded-xl border px-3 py-2 sm:max-w-[75%]',
          outbound ? 'border-primary/20 bg-primary/10' : 'border-border bg-muted/60',
          failed && 'border-destructive/50 bg-destructive/10',
        )}
      >
        {senderLabel && <p className="text-[10px] font-semibold text-muted-foreground">{senderLabel}</p>}
        <MessageAttachment message={message} />
        {message.body ? (
          <p className="whitespace-pre-wrap break-words text-[13px] text-foreground [overflow-wrap:anywhere]">{message.body}</p>
        ) : (
          !message.media && message.error_code !== FILES_NOT_ACCEPTED_CODE && <p className="text-[13px] italic text-muted-foreground">{TYPE_LABELS[message.type] ?? 'Message'}</p>
        )}
      </div>
      <p className={cn('mt-0.5 text-[10px]', failed ? 'font-medium text-destructive' : 'text-muted-foreground')}>
        {formatDate(message.created_at, 'h:mm a')}
        {outbound && ` · ${failed ? failureText(message.error_code) : message.status === 'pending' ? 'Sending' : message.status}`}
      </p>
    </li>
  );
}

interface MessageListProps {
  messages: InboxMessage[];
  hasMore: boolean;
  isLoadingOlder: boolean;
  onLoadOlder: () => void;
}

export function MessageList({ messages, hasMore, isLoadingOlder, onLoadOlder }: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const distanceFromBottom = useRef(0);
  const edges = useRef<{ first?: string; last?: string }>({});
  const [hasNewBelow, setHasNewBelow] = useState(false);
  const firstId = messages[0]?.id;
  const lastId = messages[messages.length - 1]?.id;

  function scrollToBottom() {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    distanceFromBottom.current = 0;
    setHasNewBelow(false);
  }

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const previous = edges.current;
    edges.current = { first: firstId, last: lastId };

    if (previous.last === undefined) {
      el.scrollTop = el.scrollHeight;
    } else if (previous.first !== firstId) {
      // Older messages were added above: keep the same content in view.
      el.scrollTop = el.scrollHeight - el.clientHeight - distanceFromBottom.current;
    } else if (previous.last !== lastId) {
      if (distanceFromBottom.current < 80) el.scrollTop = el.scrollHeight;
      else setHasNewBelow(true);
    }
    distanceFromBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight;
  }, [firstId, lastId]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    distanceFromBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom.current < 80 && hasNewBelow) setHasNewBelow(false);
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scrollRef} onScroll={handleScroll} className="h-full overflow-y-auto p-3">
        {hasMore && (
          <div className="mb-3 flex justify-center">
            <Button variant="outline" size="xs" disabled={isLoadingOlder} onClick={onLoadOlder}>
              {isLoadingOlder && <Loader2 className="animate-spin" />}
              Load earlier messages
            </Button>
          </div>
        )}
        {messages.length === 0 ? (
          <p className="py-10 text-center text-[13px] text-muted-foreground">No messages in this chat.</p>
        ) : (
          <ul className="space-y-2">
            {messages.map((message, i) => {
              const day = formatDate(message.created_at);
              return (
                <Fragment key={message.id}>
                  {(i === 0 || formatDate(messages[i - 1].created_at) !== day) && (
                    <li className="py-1 text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{day}</li>
                  )}
                  <MessageBubble message={message} />
                </Fragment>
              );
            })}
          </ul>
        )}
      </div>
      {hasNewBelow && (
        <Button size="xs" className="absolute bottom-2 left-1/2 -translate-x-1/2 shadow" onClick={scrollToBottom}>
          <ArrowDown /> New messages
        </Button>
      )}
    </div>
  );
}
