'use client';

import { useState } from 'react';
import { Download, Eye, FileText, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { getMessageMedia } from '@/lib/api/inbox';
import { FILES_NOT_ACCEPTED_CODE, formatFileSize, PREVIEWABLE_MIME_TYPES } from '../utils/inbox';
import type { InboxMessage, MessageMedia, SignedMedia } from '@/types';

const FILE_KINDS: Record<string, string> = {
  image: 'a photo',
  document: 'a document',
  audio: 'a voice note',
  video: 'a video',
};

function canPreview(media: { previewable: boolean; mime_type: string | null }): boolean {
  return media.previewable && media.mime_type !== null && PREVIEWABLE_MIME_TYPES.has(media.mime_type);
}

function unavailableText(media: MessageMedia, errorCode: number | null): string | null {
  if (errorCode === 131052) return 'File is too large to receive here. Ask the customer to email it or upload it to their order.';
  if (errorCode === 900001) return 'File not saved. This chat reached its daily file limit. Ask the customer to email it or resend tomorrow.';
  switch (media.status) {
    case 'pending':
      return 'Receiving file…';
    case 'rejected':
      return 'File not saved. Ask the customer to email it or resend later.';
    case 'failed':
      return 'File could not be downloaded. Ask the customer to resend it.';
    default:
      return null;
  }
}

async function fetchSignedMedia(messageId: string): Promise<SignedMedia | null> {
  try {
    const signed = await getMessageMedia(messageId);
    if (!/^https?:\/\//i.test(signed.url)) throw new Error('Unsupported file link');
    return signed;
  } catch {
    toast.error('Could not open the file');
    return null;
  }
}

export function MessageAttachment({ message }: { message: InboxMessage }) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<SignedMedia | null>(null);
  const [previewBroken, setPreviewBroken] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const media = message.media;
  if (message.error_code === FILES_NOT_ACCEPTED_CODE) {
    return (
      <p className="rounded-lg border border-border bg-background/60 px-2.5 py-2 text-[12px] text-muted-foreground">
        Customer sent {FILE_KINDS[message.type] ?? 'a file'}. Files aren&apos;t accepted on WhatsApp. Ask them to
        upload it on their order page or email support@urgentprinters.com.
      </p>
    );
  }
  if (!media) return null;

  const name = media.filename ?? 'Attachment';
  const unavailable = unavailableText(media, message.error_code);
  const previewable = canPreview(media);

  async function download() {
    setBusy(true);
    const signed = await fetchSignedMedia(message.id);
    setBusy(false);
    setConfirming(false);
    if (!signed) return;
    const link = document.createElement('a');
    link.href = signed.url;
    link.rel = 'noopener noreferrer';
    link.download = signed.filename ?? name;
    link.click();
  }

  async function openPreview() {
    setBusy(true);
    const signed = await fetchSignedMedia(message.id);
    setBusy(false);
    if (!signed) return;
    if (!canPreview(signed)) {
      setConfirming(true);
      return;
    }
    setPreviewBroken(false);
    setPreview(signed);
  }

  return (
    <div className="rounded-lg border border-border bg-background/60 p-2 text-foreground">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="truncate text-[12px] font-medium">{name}</p>
          {media.size !== null && <p className="text-[10px] text-muted-foreground">{formatFileSize(media.size)}</p>}
        </div>
      </div>

      {unavailable ? (
        <p className="mt-1.5 text-[11px] text-muted-foreground">{unavailable}</p>
      ) : (
        <Button
          variant="outline"
          size="xs"
          className="mt-1.5"
          disabled={busy}
          onClick={() => (previewable ? void openPreview() : setConfirming(true))}
        >
          {busy ? <Loader2 className="animate-spin" /> : previewable ? <Eye /> : <Download />}
          {previewable ? 'Preview' : 'Download'}
        </Button>
      )}

      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="truncate pr-8">{name}</DialogTitle>
          </DialogHeader>
          {preview && (
            <>
              {previewBroken ? (
                <p className="py-10 text-center text-muted-foreground">The preview could not be loaded. Close and open it again.</p>
              ) : preview.mime_type === 'application/pdf' ? (
                <iframe src={preview.url} title={name} referrerPolicy="no-referrer" className="h-[65dvh] w-full rounded-lg border border-border" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.url} alt={name} referrerPolicy="no-referrer" onError={() => setPreviewBroken(true)} className="mx-auto max-h-[65dvh] max-w-full rounded-lg object-contain" />
              )}
              <a href={preview.url} target="_blank" rel="noopener noreferrer" className="text-[12px] text-primary underline underline-offset-2">
                Open in a new tab
              </a>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Download customer file?"
        description={`"${name}" was sent by a customer and has not been virus scanned. Only open it if you are expecting it.`}
        confirmLabel="Download"
        variant="warning"
        onConfirm={() => void download()}
        isLoading={busy}
      />
    </div>
  );
}
