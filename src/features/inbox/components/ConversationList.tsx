'use client';

import { ChevronLeft, ChevronRight, MessageCircle, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { formatTimeAgo } from '@/lib/utils/formatDate';
import { cn } from '@/lib/utils/cn';
import type { useConversations } from '../hooks/useInbox';
import type { Conversation, ConversationFilter } from '@/types';

const FILTERS: { value: ConversationFilter; label: string; empty: string }[] = [
  { value: 'attention', label: 'Needs attention', empty: 'No chats need attention right now.' },
  { value: 'waiting', label: 'Waiting', empty: 'No customer is waiting for a reply.' },
  { value: 'all', label: 'All', empty: 'No WhatsApp chats yet.' },
];

interface ConversationListProps {
  query: ReturnType<typeof useConversations>;
  filter: ConversationFilter;
  onFilterChange: (filter: ConversationFilter) => void;
  search: string;
  onSearchChange: (search: string) => void;
  page: number;
  onPageChange: (page: number) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function StatusLine({ conversation }: { conversation: Conversation }) {
  if (conversation.status === 'waiting') {
    return (
      <Badge
        variant="warning"
        label={conversation.waiting_since ? `Waiting ${formatTimeAgo(conversation.waiting_since).replace(' ago', '')}` : 'Waiting'}
      />
    );
  }
  if (conversation.status === 'staff') {
    return <Badge variant="info" label={conversation.assigned_admin?.name ?? 'Unassigned'} />;
  }
  return <Badge variant="default" label="Bot" />;
}

export function ConversationList({
  query,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  page,
  onPageChange,
  selectedId,
  onSelect,
}: ConversationListProps) {
  const { data, isLoading, isError, refetch } = query;
  const empty = search.trim()
    ? 'No chats match your search.'
    : FILTERS.find((f) => f.value === filter)?.empty;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="space-y-2 border-b border-border p-2">
        <Tabs value={filter} onValueChange={(v) => onFilterChange(v as ConversationFilter)}>
          <TabsList className="w-full">
            {FILTERS.map((f) => (
              <TabsTrigger key={f.value} value={f.value} className="flex-1 px-2 text-[12px]">
                {f.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search name or phone"
            aria-label="Search chats"
            className="pl-8"
          />
        </div>
        {isError && data && <p className="text-[11px] text-destructive">Could not refresh the list. Retrying.</p>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {isLoading ? (
          <LoadingSkeleton rows={6} className="p-2" />
        ) : !data ? (
          <EmptyState
            message="Could not load chats."
            icon={<MessageCircle className="h-5 w-5" />}
            action={<Button variant="outline" size="sm" onClick={() => void refetch()}>Retry</Button>}
          />
        ) : data.items.length === 0 ? (
          <EmptyState message={empty} icon={<MessageCircle className="h-5 w-5" />} />
        ) : (
          <ul>
            {data.items.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => onSelect(c.id)}
                  aria-current={selectedId === c.id ? 'true' : undefined}
                  className={cn(
                    'w-full cursor-pointer border-b border-border/60 px-3 py-2.5 text-left transition-colors hover:bg-muted/50',
                    selectedId === c.id && 'bg-muted',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold text-foreground">{c.display_name}</span>
                    <span className="flex-shrink-0 text-[10px] text-muted-foreground">
                      {c.last_message_at ? formatTimeAgo(c.last_message_at) : ''}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={cn('truncate text-[12px] text-muted-foreground', c.unread_count > 0 && 'font-medium text-foreground')}>
                      {c.last_message_preview ?? ''}
                    </span>
                    {c.unread_count > 0 && (
                      <span
                        aria-label={`${c.unread_count} unread`}
                        className="flex h-4 min-w-4 flex-shrink-0 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground"
                      >
                        {c.unread_count > 99 ? '99+' : c.unread_count}
                      </span>
                    )}
                  </div>
                  <div className="mt-1">
                    <StatusLine conversation={c} />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {data && (data.total_pages > 1 || page > 1) && (
        <div className="flex items-center justify-between border-t border-border p-2 text-[12px] text-muted-foreground">
          <Button variant="ghost" size="icon-sm" aria-label="Previous page" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
            <ChevronLeft />
          </Button>
          <span>Page {page} of {Math.max(data.total_pages, 1)}</span>
          <Button variant="ghost" size="icon-sm" aria-label="Next page" disabled={page >= data.total_pages} onClick={() => onPageChange(page + 1)}>
            <ChevronRight />
          </Button>
        </div>
      )}
    </div>
  );
}
