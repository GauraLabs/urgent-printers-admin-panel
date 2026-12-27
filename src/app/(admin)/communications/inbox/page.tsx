import { Suspense } from 'react';
import type { Metadata } from 'next';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { InboxView } from '@/features/inbox/components/InboxView';

export const metadata: Metadata = { title: 'Inbox' };

export default function InboxPage() {
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <InboxView />
    </Suspense>
  );
}
