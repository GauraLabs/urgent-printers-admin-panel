'use client';

import { useCallback, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { MessageCircle, ShieldAlert } from 'lucide-react';
import { EmptyState } from '@/components/common/EmptyState';
import { PageHeader } from '@/components/layout/PageHeader';
import { useDebounce } from '@/hooks/useDebounce';
import { usePermissions } from '@/hooks/usePermissions';
import { ROUTES } from '@/lib/constants/routes';
import { cn } from '@/lib/utils/cn';
import { useConversations } from '../hooks/useInbox';
import { ConversationList } from './ConversationList';
import { ThreadPanel, type PendingSend } from './ThreadPanel';
import type { ConversationFilter } from '@/types';

export function InboxView() {
  const { can } = usePermissions();

  if (!can('inbox.view')) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-24 text-center">
        <ShieldAlert className="h-8 w-8 text-muted-foreground" />
        <p className="text-[14px] font-semibold text-foreground">Access restricted</p>
        <p className="max-w-sm text-[13px] text-muted-foreground">
          You need the &ldquo;View WhatsApp Inbox&rdquo; permission to read customer chats.
        </p>
      </div>
    );
  }

  return <InboxWorkspace />;
}

function InboxWorkspace() {
  const router = useRouter();
  const param = useSearchParams().get('conversation');
  const selectedId = param && /^\d+$/.test(param) ? param : null;
  const [filter, setFilter] = useState<ConversationFilter>('attention');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [pendingSends] = useState(() => new Map<string, PendingSend>());
  const debouncedSearch = useDebounce(search.trim());
  const conversations = useConversations({ status: filter, search: debouncedSearch || undefined, page });

  const updateDraft = useCallback(
    (update: (current: string) => string) => {
      if (!selectedId) return;
      setDrafts((current) => ({ ...current, [selectedId]: update(current[selectedId] ?? '') }));
    },
    [selectedId],
  );

  function select(id: string) {
    const href = `${ROUTES.COMM_INBOX}?conversation=${id}`;
    if (selectedId) router.replace(href, { scroll: false });
    else router.push(href, { scroll: false });
  }

  return (
    <div>
      <PageHeader
        title="Inbox"
        description="WhatsApp chats with customers. Replies are expected 12 PM to 9 PM IST, every day."
        className={cn('mb-4', selectedId && 'hidden md:flex')}
      />
      <div
        className={cn(
          'flex min-h-96 overflow-hidden rounded-xl border border-border bg-card md:h-[calc(100dvh-11rem)]',
          selectedId ? 'h-[calc(100dvh-6.5rem)]' : 'h-[calc(100dvh-13rem)]',
        )}
      >
        <div className={cn('w-full min-w-0 flex-shrink-0 md:w-72 md:border-r md:border-border lg:w-80', selectedId && 'hidden md:block')}>
          <ConversationList
            query={conversations}
            filter={filter}
            onFilterChange={(value) => { setFilter(value); setPage(1); }}
            search={search}
            onSearchChange={(value) => { setSearch(value); setPage(1); }}
            page={page}
            onPageChange={setPage}
            selectedId={selectedId}
            onSelect={select}
          />
        </div>
        {selectedId ? (
          <ThreadPanel
            key={selectedId}
            conversationId={selectedId}
            draft={drafts[selectedId] ?? ''}
            onDraftChange={updateDraft}
            pendingSends={pendingSends}
            onBack={() => router.replace(ROUTES.COMM_INBOX, { scroll: false })}
          />
        ) : (
          <div className="hidden flex-1 items-center justify-center md:flex">
            <EmptyState message="Select a chat to read it." icon={<MessageCircle className="h-5 w-5" />} />
          </div>
        )}
      </div>
    </div>
  );
}
