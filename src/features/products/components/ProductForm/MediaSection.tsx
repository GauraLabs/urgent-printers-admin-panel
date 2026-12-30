'use client';

import { useState, useCallback, useEffect, useImperativeHandle, forwardRef } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, X, ArrowUp, ArrowDown, Film, AlertCircle, Loader2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils/cn';
import { uploadMedia, deleteMedia } from '@/lib/api/media';
import { ImageQualityBadge } from '@/components/common/ImageQualityBadge';
import { probeImageDimensions, getImageQualityTier, IMAGE_GUIDANCE, type ImageDimensions, type ImageQualityTier } from '@/lib/utils/imageQuality';
import type { ProductImageURLSet, MediaUploadImageResult, MediaUploadVideoResult } from '@/types/product';

const MAX_VIDEO_MB = 150;
const RECOMMENDED_MAX_IMAGE_BYTES = 10 * 1024 * 1024;

// ── Image item state machine ───────────────────────────────────────────────────
type ImageItem =
  | { status: 'uploading'; tempId: string; blobUrl: string; progress: number }
  | { status: 'done';      tempId: string; blobUrl: string; result: MediaUploadImageResult }
  | { status: 'error';     tempId: string; blobUrl: string; message: string };

type VideoItem =
  | { status: 'uploading'; blobUrl: string; progress: number }
  | { status: 'done';      blobUrl: string; result: MediaUploadVideoResult }
  | { status: 'error';     blobUrl: string; message: string };

// ── Helpers — use real variant URLs from the backend, no guessing ─────────────
function fromExistingImage(img: ProductImageURLSet): ImageItem {
  return {
    status: 'done',
    tempId: img.key,
    blobUrl: img.thumb,   // show thumb in the 96px grid cell
    result: {
      type: 'image',
      key: img.key,
      original: { url: img.original, width: 0, height: 0, size_bytes: 0 },
      variants: {
        thumb: { url: img.thumb,    width: 300,  height: 300 },
        md:    { url: img.md,       width: 800,  height: 533 },
        lg:    { url: img.lg,       width: 1600, height: 1067 },
      },
    },
  };
}

function fromExistingVideo(
  key: string,
  videoUrl: string,
  thumbnailUrl: string,
): VideoItem {
  return {
    status: 'done',
    blobUrl: thumbnailUrl,   // poster shown in the video preview box
    result: {
      type: 'video',
      key,
      video: { url: videoUrl, size_bytes: 0, duration_seconds: 0 },
      thumbnail: { url: thumbnailUrl, width: 1280, height: 720 },
    },
  };
}

// ── Public handle exposed via ref ──────────────────────────────────────────────
export interface MediaSectionHandle {
  cleanupNewUploads: () => Promise<void>;
}

// ── Props ──────────────────────────────────────────────────────────────────────
interface MediaSectionProps {
  context?: string;
  maxImages?: number;
  minImages?: number;
  videoLabel?: string;
  initialImages?: ProductImageURLSet[];
  initialVideoKey?: string | null;
  initialVideoUrl?: string | null;
  initialVideoThumbnailUrl?: string | null;
  hasAttemptedSubmit?: boolean;
  onImagesChange?: (keys: string[]) => void;
  onVideoChange?: (key: string | null) => void;
}

export const MediaSection = forwardRef<MediaSectionHandle, MediaSectionProps>(function MediaSection({
  context = 'product',
  maxImages = 8,
  minImages = 0,
  videoLabel = 'Product Video',
  initialImages = [],
  initialVideoKey = null,
  initialVideoUrl = null,
  initialVideoThumbnailUrl = null,
  hasAttemptedSubmit = false,
  onImagesChange,
  onVideoChange,
}: MediaSectionProps, ref: React.Ref<MediaSectionHandle>) {
  const [images, setImages] = useState<ImageItem[]>(() =>
    initialImages.map(fromExistingImage)
  );
  const [video, setVideo] = useState<VideoItem | null>(
    initialVideoKey && initialVideoUrl && initialVideoThumbnailUrl
      ? fromExistingVideo(initialVideoKey, initialVideoUrl, initialVideoThumbnailUrl)
      : null
  );
  // Non-blocking, client-only nicety — keyed by tempId, never sent to the backend.
  const [dimensionInfo, setDimensionInfo] = useState<Record<string, { dims: ImageDimensions; tier: ImageQualityTier }>>({});

  // Expose cleanup handle — deletes only media uploaded in this session.
  useImperativeHandle(ref, () => ({
    async cleanupNewUploads() {
      const existingKeys = new Set(initialImages.map((i) => i.key));
      const newImageKeys = images
        .filter((i): i is Extract<ImageItem, { status: 'done' }> =>
          i.status === 'done' && !existingKeys.has(i.result.key)
        )
        .map((i) => i.result.key);

      const newVideoKey =
        video?.status === 'done' && !initialVideoKey
          ? video.result.key
          : null;

      await Promise.allSettled([
        ...newImageKeys.map((k) => deleteMedia(k)),
        newVideoKey ? deleteMedia(newVideoKey) : Promise.resolve(),
      ]);
    },
  }));

  // Notify parent of done image keys in current order
  useEffect(() => {
    const keys = images
      .filter((i): i is Extract<ImageItem, { status: 'done' }> => i.status === 'done')
      .map((i) => i.result.key);
    onImagesChange?.(keys);
  }, [images]); // eslint-disable-line react-hooks/exhaustive-deps

  // Notify parent of video key
  useEffect(() => {
    if (!video) { onVideoChange?.(null); return; }
    if (video.status === 'done') onVideoChange?.(video.result.key);
  }, [video]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Image actions ────────────────────────────────────────────────────────────
  function moveImage(idx: number, dir: 'up' | 'down') {
    setImages((prev) => {
      const next = [...prev];
      const swap = dir === 'up' ? idx - 1 : idx + 1;
      if (swap < 0 || swap >= next.length) return prev;
      [next[idx], next[swap]] = [next[swap], next[idx]];
      return next;
    });
  }

  function removeImage(idx: number) {
    const item = images[idx];
    // Do NOT eagerly delete from storage here — this removes the item from
    // this form's local state only. If `item` is part of a saved product's
    // `image_keys`, deleting the object now would destroy a live asset even
    // if the admin never clicks Save (or the save is blocked/cancelled), or
    // the guard just below rejects the submit for an unrelated reason (e.g.
    // dropping below the photo minimum). Once removed here, the key is no
    // longer written back by the next successful save (see save()'s
    // image_keys payload, sourced from this component's own state via
    // onImagesChange) — so it naturally becomes unreferenced and is swept up
    // by the nightly `cleanup_orphan_media_task` Celery job (see
    // app/workers/media_tasks.py on the backend), which deletes any stored
    // object no product/category/banner/testimonial/proof row still points
    // at. That job is a full reconciliation against current DB state, not a
    // narrow "session-only" cleanup, so this covers a photo removed from a
    // months-old published product exactly the same as one added and
    // removed a second later — neither ever gets deleted until the record
    // that used to reference it is actually saved without it.
    URL.revokeObjectURL(item.blobUrl);
    setImages((prev) => prev.filter((_, i) => i !== idx));
    setDimensionInfo((prev) => {
      if (!(item.tempId in prev)) return prev;
      const next = { ...prev };
      delete next[item.tempId];
      return next;
    });
  }

  const onImageDrop = useCallback((files: File[]) => {
    files.slice(0, maxImages - images.length).forEach((file) => {
      if (file.size > RECOMMENDED_MAX_IMAGE_BYTES) {
        // Explicit inline style, not just `toast.warning`'s default richColors
        // styling — sonner's own amber tokens for the `warning` type live in
        // an unlayered stylesheet it injects itself, while this app's
        // `--warning*` tokens are emitted inside Tailwind v4's `@layer theme`,
        // so a shared/global override attempt (e.g. via toastOptions.classNames)
        // would silently lose that cascade-layer fight. An inline style always
        // wins, so this guarantees the app's own amber (not sonner's slightly
        // different default amber) regardless of that layering.
        toast.warning(
          `This image is ${(file.size / 1024 / 1024).toFixed(1)}MB — files under 10MB are recommended for faster load times.`,
          {
            style: {
              background: 'var(--warning-bg)',
              borderColor: 'var(--warning-border)',
              color: 'var(--warning)',
            },
          }
        );
      }

      const blobUrl = URL.createObjectURL(file);
      const tempId = crypto.randomUUID();

      setImages((prev) => [
        ...prev,
        { status: 'uploading', tempId, blobUrl, progress: 0 },
      ]);

      probeImageDimensions(file)
        .then((dims) => {
          const { tier } = getImageQualityTier(dims, IMAGE_GUIDANCE.square.thresholds);
          setDimensionInfo((prev) => ({ ...prev, [tempId]: { dims, tier } }));
        })
        .catch(() => {
          // Advisory only — if the browser can't read dimensions, just skip the badge.
        });

      uploadMedia(file, context, (pct) => {
        setImages((prev) =>
          prev.map((item) =>
            item.tempId === tempId && item.status === 'uploading'
              ? { ...item, progress: pct }
              : item
          )
        );
      })
        .then((result) => {
          if (result.type !== 'image') return;
          setImages((prev) =>
            prev.map((item) =>
              item.tempId === tempId
                ? { status: 'done', tempId, blobUrl, result }
                : item
            )
          );
        })
        .catch((err: Error) => {
          setImages((prev) =>
            prev.map((item) =>
              item.tempId === tempId
                ? { status: 'error', tempId, blobUrl, message: err.message ?? 'Upload failed' }
                : item
            )
          );
        });
    });
  }, [context, images.length]);

  // ── Video actions ────────────────────────────────────────────────────────────
  function removeVideo() {
    // Same reasoning as removeImage — no eager deleteMedia() call here.
    if (video) URL.revokeObjectURL(video.blobUrl);
    setVideo(null);
  }

  const [videoSizeError, setVideoSizeError] = useState<string | null>(null);

  const onVideoDrop = useCallback((files: File[]) => {
    const file = files[0];
    if (!file) return;
    setVideoSizeError(null);
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      setVideoSizeError(`Video is too large (${(file.size / 1024 / 1024).toFixed(0)} MB). Maximum is ${MAX_VIDEO_MB} MB.`);
      return;
    }
    const blobUrl = URL.createObjectURL(file);
    setVideo({ status: 'uploading', blobUrl, progress: 0 });

    uploadMedia(file, context, (pct) => {
      setVideo((prev) =>
        prev?.status === 'uploading' ? { ...prev, progress: pct } : prev
      );
    })
      .then((result) => {
        if (result.type !== 'video') return;
        setVideo({ status: 'done', blobUrl, result });
      })
      .catch((err: Error) => {
        setVideo({ status: 'error', blobUrl, message: err.message ?? 'Upload failed' });
      });
  }, [context]);

  // ── Dropzones ────────────────────────────────────────────────────────────────
  const { getRootProps: imgRootProps, getInputProps: imgInputProps, isDragActive: imgDrag } = useDropzone({
    onDrop: onImageDrop,
    accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.webp'] },
    multiple: true,
    disabled: images.length >= maxImages,
  });

  const { getRootProps: vidRootProps, getInputProps: vidInputProps, isDragActive: vidDrag } = useDropzone({
    onDrop: onVideoDrop,
    accept: { 'video/*': ['.mp4', '.mov', '.webm'] },
    maxFiles: 1,
    multiple: false,
    disabled: !!video,
  });

  // ── Render ───────────────────────────────────────────────────────────────────
  const doneImageCount = images.filter((i) => i.status === 'done').length;
  const belowMinImages = minImages > 0 && doneImageCount < minImages;
  // Only style this as a warning once the admin has actually tried to submit —
  // showing red "N more required" on a blank new-product form before anyone
  // has touched it reads as an error for something that hasn't happened yet.
  const showAsWarning = belowMinImages && hasAttemptedSubmit;

  return (
    <div className="space-y-5">
      {/* Minimum-photo requirement + live status */}
      {minImages > 0 && (
        <p className={cn(
          'flex items-center gap-1.5 text-xs',
          showAsWarning ? 'text-destructive' : 'text-muted-foreground'
        )}>
          {showAsWarning && <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />}
          {showAsWarning
            ? `${minImages - doneImageCount} more photo${minImages - doneImageCount === 1 ? '' : 's'} required — minimum ${minImages}.`
            : belowMinImages
              ? `${doneImageCount}/${minImages} photos uploaded.`
              : `Minimum of ${minImages} photo${minImages === 1 ? '' : 's'} met (${doneImageCount}/${maxImages}).`}
        </p>
      )}

      {/* Image grid */}
      {images.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {images.map((item, i) => {
            const info = item.status === 'done' ? dimensionInfo[item.tempId] : undefined;
            return (
            <div key={item.tempId} className="flex flex-col items-center gap-1 w-24 flex-shrink-0">
              <div className="relative group w-24 h-24">
              <img
                src={item.blobUrl}
                alt={`Image ${i + 1}`}
                className={cn(
                  'w-full h-full object-cover rounded-lg border',
                  item.status === 'error' ? 'border-destructive' : 'border-border'
                )}
              />

              {/* Primary badge */}
              {i === 0 && item.status === 'done' && (
                <span className="absolute top-1 left-1 text-[9px] font-bold px-1.5 py-0.5 bg-primary text-primary-foreground rounded leading-none">
                  Primary
                </span>
              )}

              {/* Upload progress overlay */}
              {item.status === 'uploading' && (
                <div className="absolute inset-0 bg-black/60 rounded-lg flex flex-col items-center justify-center gap-1">
                  <Loader2 className="h-4 w-4 text-white animate-spin" />
                  <div className="w-14 h-1 bg-white/30 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-white rounded-full transition-all"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>
                  <span className="text-[9px] text-white">{item.progress}%</span>
                </div>
              )}

              {/* Error overlay */}
              {item.status === 'error' && (
                <div className="absolute inset-0 bg-destructive/70 rounded-lg flex flex-col items-center justify-center gap-1 p-1">
                  <AlertCircle className="h-4 w-4 text-white" />
                  <span className="text-[9px] text-white text-center leading-tight">{item.message}</span>
                </div>
              )}

              {/* Hover controls (done only) */}
              {item.status === 'done' && (
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100 pointer-coarse:bg-transparent pointer-coarse:items-end pointer-coarse:pb-1 transition-opacity rounded-lg flex items-center justify-center gap-1.5">
                  <button type="button" onClick={() => moveImage(i, 'up')} disabled={i === 0}
                    aria-label={`Move image ${i + 1} up`}
                    className="p-1 pointer-coarse:p-1.5 bg-white/20 pointer-coarse:bg-black/60 hover:bg-white/40 rounded disabled:opacity-25 transition-colors">
                    <ArrowUp className="h-3 w-3 text-white" />
                  </button>
                  <button type="button" onClick={() => moveImage(i, 'down')} disabled={i === images.length - 1}
                    aria-label={`Move image ${i + 1} down`}
                    className="p-1 pointer-coarse:p-1.5 bg-white/20 pointer-coarse:bg-black/60 hover:bg-white/40 rounded disabled:opacity-25 transition-colors">
                    <ArrowDown className="h-3 w-3 text-white" />
                  </button>
                  <button type="button" onClick={() => removeImage(i)}
                    aria-label={`Remove image ${i + 1}`}
                    className="p-1 pointer-coarse:p-1.5 bg-red-500/90 hover:bg-red-600 rounded transition-colors">
                    <X className="h-3 w-3 text-white" />
                  </button>
                </div>
              )}

              {/* Remove button for error state */}
              {item.status === 'error' && (
                <button type="button" onClick={() => removeImage(i)}
                  aria-label={`Remove image ${i + 1}`}
                  className="touch-hit absolute -top-1.5 -right-1.5 w-5 h-5 bg-destructive rounded-full flex items-center justify-center">
                  <X className="h-3 w-3 text-white" />
                </button>
              )}

              {/* Position label */}
              {i > 0 && item.status === 'done' && (
                <span className="absolute bottom-1 right-1 text-[9px] font-medium px-1 py-0.5 bg-black/50 text-white rounded leading-none">
                  {i + 1}
                </span>
              )}

              {/* Quality-tier corner flag (non-blocking) — only surfaced when below the recommended size */}
              {info && info.tier !== 'good' && (
                <span
                  title={`${info.dims.width}×${info.dims.height}px — ${info.tier === 'poor' ? 'below recommended size, may look blurry' : 'usable, not ideal'}`}
                  className={cn(
                    'absolute top-1 right-1 flex items-center justify-center w-4 h-4 rounded-full',
                    info.tier === 'poor' ? 'bg-destructive' : 'bg-amber-500'
                  )}
                >
                  <AlertTriangle className="h-2.5 w-2.5 text-white" />
                </span>
              )}
              </div>

              {/* Detected dimensions + quality tier, always shown once known */}
              {info && (
                <ImageQualityBadge dims={info.dims} tier={info.tier} compact className="text-[9px] gap-1" />
              )}
            </div>
            );
          })}
        </div>
      )}

      {images.length > 0 && (
        <p className="text-[11px] text-muted-foreground">
          First image is the primary / cover. Hover to reorder or remove. Each image is stored as thumb, medium, and full-quality variants.
        </p>
      )}

      {/* Image dropzone */}
      {images.length < maxImages && (
        <div className="space-y-1.5">
          <p className="text-[11px] text-muted-foreground">{IMAGE_GUIDANCE.square.hint}</p>
          <div {...imgRootProps()} className={cn(
            'border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors',
            imgDrag ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted/30'
          )}>
            <input aria-label="Upload images" {...imgInputProps()} />
            <Upload className="h-6 w-6 mx-auto mb-1.5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {imgDrag ? 'Drop images here' : 'Drag & drop or click to upload images'}
            </p>
            <p className="text-[11px] text-muted-foreground/70 pointer-coarse:text-muted-foreground mt-0.5">
              {minImages > 0
                ? `Upload at least ${minImages} photo${minImages === 1 ? '' : 's'} (up to ${maxImages}). JPG, PNG, or WebP. Recommended: under 10MB per image.`
                : `JPG, PNG, WebP · Recommended: under 10MB per image · Up to ${maxImages - images.length} more · Variants generated automatically`}
            </p>
          </div>
        </div>
      )}

      {/* Video */}
      <div className="pt-3 border-t border-border space-y-3">
        <p className="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <Film className="h-3.5 w-3.5 text-muted-foreground" />
          {videoLabel}
          <span className="text-muted-foreground font-normal">— optional</span>
        </p>

        {video ? (
          <div className="relative rounded-lg overflow-hidden border border-border bg-black aspect-video max-w-xs">
            {/* Show thumbnail or video preview */}
            {video.status === 'done' ? (
              <video src={video.result.video.url} controls poster={video.result.thumbnail.url}
                className="w-full h-full object-contain" />
            ) : (
              <video src={video.blobUrl} controls className="w-full h-full object-contain" />
            )}

            {/* Progress overlay */}
            {video.status === 'uploading' && (
              <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center gap-2">
                <Loader2 className="h-6 w-6 text-white animate-spin" />
                <div className="w-32 h-1.5 bg-white/30 rounded-full overflow-hidden">
                  <div className="h-full bg-white rounded-full transition-all" style={{ width: `${video.progress}%` }} />
                </div>
                <span className="text-xs text-white">Uploading {video.progress}%</span>
              </div>
            )}

            {video.status === 'error' && (
              <div className="absolute inset-0 bg-destructive/70 flex flex-col items-center justify-center gap-1 p-4">
                <AlertCircle className="h-6 w-6 text-white" />
                <span className="text-xs text-white text-center">{video.message}</span>
              </div>
            )}

            <button type="button" onClick={removeVideo}
              aria-label="Remove video"
              className="touch-hit absolute top-2 right-2 p-1 bg-black/60 hover:bg-red-600 rounded-full transition-colors" title="Remove video">
              <X className="h-3.5 w-3.5 text-white" />
            </button>

            {video.status === 'done' && (
              <span className="absolute bottom-2 left-2 text-[10px] font-medium px-1.5 py-0.5 bg-black/60 text-white rounded">
                {Math.round(video.result.video.duration_seconds)}s · thumbnail auto-generated
              </span>
            )}
          </div>
        ) : (
          <div {...vidRootProps()} className={cn(
            'border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors',
            vidDrag ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted/30'
          )}>
            <input aria-label="Upload video" {...vidInputProps()} />
            <Film className="h-6 w-6 mx-auto mb-1.5 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              {vidDrag ? 'Drop video here' : 'Drag & drop or click to upload video'}
            </p>
            <p className="text-[11px] text-muted-foreground/70 pointer-coarse:text-muted-foreground mt-0.5">
              MP4, MOV, WebM · Max {MAX_VIDEO_MB} MB · Thumbnail extracted automatically
            </p>
          </div>
        )}

        {videoSizeError && (
          <p className="flex items-center gap-1.5 text-xs text-destructive mt-1">
            <AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />
            {videoSizeError}
          </p>
        )}
      </div>
    </div>
  );
});
