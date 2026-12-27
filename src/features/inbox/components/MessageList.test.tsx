import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MessageList } from './MessageList';
import type { InboxMessage } from '@/types';

const rejected = (type: string, body: string | null): InboxMessage => ({
  id: '1', direction: 'in', sender: 'customer', admin_name: null, type, body, status: 'received',
  error_code: 900002, created_at: '2026-12-27T10:00:00Z',
  media: { status: 'rejected', filename: null, mime_type: null, size: null, previewable: false },
});

const show = (message: InboxMessage) =>
  render(<MessageList messages={[message]} hasMore={false} isLoadingOlder={false} onLoadOlder={() => {}} />);

afterEach(cleanup);

describe.each([
  ['image', 'a photo'],
  ['document', 'a document'],
  ['audio', 'a voice note'],
])('unaccepted %s', (type, kind) => {
  it.each([null, 'Please print this'])('shows a note and no file actions (caption: %s)', (caption) => {
    const { container } = show(rejected(type, caption));
    expect(
      screen.getByText(
        `Customer sent ${kind}. Files aren't accepted on WhatsApp. Ask them to upload it on their order page or email support@urgentprinters.com.`,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Preview|Download/ })).toBeNull();
    expect(container.textContent).not.toMatch(/null|undefined|Attachment|File not saved/);
    if (caption) expect(screen.getByText(caption)).toBeInTheDocument();
    else expect(container.querySelectorAll('li p')).toHaveLength(2);
  });
});
