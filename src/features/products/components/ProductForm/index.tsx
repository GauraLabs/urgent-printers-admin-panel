'use client';

import { useState, useRef, useEffect, useImperativeHandle, forwardRef } from 'react';
import { useForm, type FieldErrors } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { MediaSection, type MediaSectionHandle } from './MediaSection';
import { CustomizationSection } from './CustomizationSection';
import { InventorySection } from './InventorySection';
import { BasicInfoSection } from './BasicInfoSection';
import { PrintSpecsSection } from './PrintSpecsSection';
import { PricingSection } from './PricingSection';
import { TurnaroundSection, normaliseTurnaroundOptions } from './TurnaroundSection';
import { SeoSection } from './SeoSection';
import { DiscountWindowSection } from './DiscountWindowSection';
import { productSchema, buildProductPayload, getWindowEndInPastError, collectFieldErrors, sortTiersByQuantity, OUT_OF_RANGE, type ProductFormValues } from './schema';
import { humanizePath, codedErrorMessage, optionGroupFromMessage, quantityLimitFieldFromMessage } from '@/lib/api/validationErrors';
import { useSaveProduct, useDeleteProduct } from '../../hooks/useProducts';
import { useCategories } from '@/features/categories/hooks/useCategories';
import { ROUTES } from '@/lib/constants/routes';
import { cn } from '@/lib/utils/cn';
import type { ApiError, Product, ProductStatus } from '@/types';

export type { ProductFormValues } from './schema';

const PRODUCT_MIN_IMAGES = 1;
const PRODUCT_MAX_IMAGES = 8;

// Imperative `open()` lets a collapsed-by-default section (Inventory, SEO)
// be forced open from outside when a validation error lands inside it — see
// ProductForm's onInvalid handler. Sections that default open (everything
// else) never need this; forcing them is a harmless no-op.
export interface SectionHandle {
  open: () => void;
}

const Section = forwardRef<SectionHandle, { title: string; children: React.ReactNode; defaultOpen?: boolean }>(
  function Section({ title, children, defaultOpen = true }, ref) {
    const [open, setOpen] = useState(defaultOpen);
    useImperativeHandle(ref, () => ({ open: () => setOpen(true) }));
    return (
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl overflow-hidden">
        <button type="button" onClick={() => setOpen((v) => !v)} className="w-full flex items-center justify-between px-5 py-4 hover:bg-[var(--surface-secondary)] transition-colors">
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
          {open ? <ChevronUp className="h-4 w-4 text-[var(--text-muted)]" /> : <ChevronDown className="h-4 w-4 text-[var(--text-muted)]" />}
        </button>
        {open && <div className="px-5 pb-5 pt-1">{children}</div>}
      </div>
    );
  }
);

interface ProductFormProps {
  product?: Product;
}

export function ProductForm({ product }: ProductFormProps) {
  const router = useRouter();
  const saveMutation = useSaveProduct();
  const deleteMutation = useDeleteProduct();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const mediaRef = useRef<MediaSectionHandle>(null);
  // The stock the form last synced with the server; sent on every save so a stale form cannot overwrite live stock.
  const loadedStockRef = useRef<number | null>(product?.stock_quantity ?? null);
  const { data: categories } = useCategories();

  // Maps a top-level Zod error key to the collapsed-by-default Section it
  // lives in, so onInvalid can force that section open before scrolling to
  // it — otherwise `[data-field]` would resolve to an element inside a
  // `{open && ...}` subtree that was never rendered. Sections that default
  // open don't need an entry here.
  const sectionRefs = useRef<Record<string, SectionHandle | null>>({});

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: product ? {
      name: product.name,
      slug: product.slug,
      short_description: product.short_description ?? '',
      description: product.description ?? '',
      category_id: product.category_id ?? '',
      status: product.status,
      badge: product.badge ?? 'none',
      is_featured: product.is_featured,
      tags: product.tags,
      sizes: product.sizes,
      paper_types: product.paper_types,
      finishes: product.finishes,
      sides_options: product.sides_options,
      listing_quantity: product.listing_quantity ?? null,
      min_order_quantity: product.min_order_quantity ?? null,
      max_order_quantity: product.max_order_quantity ?? null,
      unit_label: product.unit_label || 'pcs',
      pricing_tiers: sortTiersByQuantity(product.pricing_tiers),
      discount_starts_at: product.discount_starts_at,
      discount_ends_at: product.discount_ends_at,
      turnaround_options: normaliseTurnaroundOptions(product.turnaround_options),
      seo: product.seo ?? { title: null, description: null, canonical_url: null },
      track_inventory: product.track_inventory,
      stock_quantity: product.stock_quantity,
      low_stock_threshold: product.low_stock_threshold,
      image_keys: product.image_keys ?? [],
      video_key: product.video_key,
      customization_mode: product.customization_mode,
      template_fields: product.template_fields,
    } : {
      status: 'draft',
      badge: 'none',
      is_featured: false,
      tags: ['printing', 'business', 'premium', 'fast-delivery'],
      sizes: [
        { label: '90 × 54 mm (Standard)', width: 90,  height: 54, unit: 'mm' as const, is_active: true, is_default: true,  price_multiplier: 1.0 },
        { label: '85 × 55 mm (Euro)',     width: 85,  height: 55, unit: 'mm' as const, is_active: true, is_default: false, price_multiplier: 1.0 },
        { label: '100 × 60 mm (Large)',   width: 100, height: 60, unit: 'mm' as const, is_active: true, is_default: false, price_multiplier: 1.1 },
      ],
      paper_types: [
        { label: '300 GSM Art Board',     gsm: 300, is_active: true, is_default: true,  price_multiplier: 1.0  },
        { label: '350 GSM Art Board',     gsm: 350, is_active: true, is_default: false, price_multiplier: 1.1  },
        { label: '400 GSM Premium Board', gsm: 400, is_active: true, is_default: false, price_multiplier: 1.25 },
        { label: '450 GSM Ultra Thick',   gsm: 450, is_active: true, is_default: false, price_multiplier: 1.4  },
      ],
      finishes: [
        { label: 'Gloss Lamination', is_active: true, is_default: true,  price_multiplier: 1.0  },
        { label: 'Matte Lamination', is_active: true, is_default: false, price_multiplier: 1.05 },
        { label: 'Soft Touch Matte', is_active: true, is_default: false, price_multiplier: 1.15 },
        { label: 'Spot UV',          is_active: true, is_default: false, price_multiplier: 1.3  },
      ],
      sides_options: [
        { label: 'Single Sided', is_active: true, is_default: true,  price_multiplier: 1.0  },
        { label: 'Double Sided', is_active: true, is_default: false, price_multiplier: 1.35 },
      ],
      listing_quantity: null,
      min_order_quantity: null,
      max_order_quantity: null,
      unit_label: 'pcs',
      pricing_tiers: [
        { quantity: 100,  price_per_unit: 12.00, mrp_per_unit: null, is_best_value: false },
        { quantity: 250,  price_per_unit: 9.00,  mrp_per_unit: null, is_best_value: false },
        { quantity: 500,  price_per_unit: 7.00,  mrp_per_unit: null, is_best_value: true  },
        { quantity: 1000, price_per_unit: 5.50,  mrp_per_unit: null, is_best_value: false },
        { quantity: 2500, price_per_unit: 4.20,  mrp_per_unit: null, is_best_value: false },
      ],
      discount_starts_at: null,
      discount_ends_at: null,
      turnaround_options: [
        { type: 'standard', days: 5, extra_cost: 0,   is_active: true  },
        { type: 'express',  days: 3, extra_cost: 200, is_active: false },
        { type: 'rush',     days: 1, extra_cost: 500, is_active: false },
      ],
      seo: { title: null, description: null, canonical_url: null },
      track_inventory: false,
      stock_quantity: null,
      low_stock_threshold: null,
      image_keys: [],
      video_key: null,
      customization_mode: 'none' as const,
      template_fields: [],
    },
  });

  const { watch, setValue, formState: { isDirty, isSubmitting, errors: formErrors } } = form;

  // Saved data that predates the backend's pricing bounds would otherwise only
  // fail on save with a generic error; validate once on load so every
  // offending field is flagged up front.
  const [loadInvalid, setLoadInvalid] = useState(false);
  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    form.trigger().then((ok) => { if (!cancelled) setLoadInvalid(!ok); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);
  const loadErrors = loadInvalid ? collectFieldErrors(formErrors) : [];
  const hasRangeError = loadErrors.some((f) => f.message.includes(OUT_OF_RANGE));
  const currentStatus = watch('status') as ProductStatus;

  // Storefront product URLs are /products/{categorySlug}/{productSlug} — the
  // preview link needs the *saved* category's slug (not the form's live,
  // possibly-unsaved category_id selection), same as it uses product.slug
  // rather than the form's live slug field.
  const previewCategorySlug = product
    ? categories?.find((c) => c.id === product.category_id)?.slug
    : undefined;
  const storefrontBaseUrl = process.env.NEXT_PUBLIC_STOREFRONT_URL ?? 'http://localhost:3000';
  const previewHref = product && previewCategorySlug
    ? `${storefrontBaseUrl}/products/${previewCategorySlug}/${product.slug}`
    : null;

  const FIELD_SECTION: Partial<Record<keyof ProductFormValues, string>> = {
    stock_quantity: 'inventory',
    low_stock_threshold: 'inventory',
  };

  function onInvalid(errors: FieldErrors<ProductFormValues>) {
    const firstKey = Object.keys(errors)[0] as keyof ProductFormValues | undefined;
    if (!firstKey) return;

    const sectionId = FIELD_SECTION[firstKey];
    if (sectionId) sectionRefs.current[sectionId]?.open();

    // Double rAF: the section-open state update above needs to commit and
    // paint before the target field exists in the DOM to scroll to.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = document.querySelector<HTMLElement>(`[data-field="${firstKey}"]`);
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const focusTarget = el.matches('input, select, textarea') ? el : el.querySelector<HTMLElement>('input, select, textarea');
        focusTarget?.focus({ preventScroll: true });
      });
    });
  }

  function submitAs(status: ProductStatus) {
    return (e: React.MouseEvent<HTMLButtonElement>) => {
      setHasAttemptedSubmit(true);
      return form.handleSubmit((v) => save(status, v), onInvalid)(e);
    };
  }

  async function save(status: ProductStatus, v: ProductFormValues) {
    // turnaround_options/image_keys are `.optional()` arrays in the Zod
    // schema (per-element bounds are validated, but an empty array is still
    // schema-valid), so the resolver alone won't catch a zero-length list —
    // these two need an explicit check after validation passes. The backend
    // rejects an empty turnaround_options list with a 422, so this catches it
    // client-side with a message an admin can act on instead of a raw API
    // failure. pricing_tiers has its own `.min(1, ...)` on the schema now
    // (see item 3 of the recent field-fix pass), so it's caught by the
    // resolver before `save()` (an onValid callback) is ever invoked.
    if ((v.turnaround_options ?? []).length === 0) {
      toast.error('At least one turnaround option is required');
      return;
    }
    if ((v.image_keys ?? []).length < PRODUCT_MIN_IMAGES) {
      toast.error('At least 1 photo is required');
      return;
    }

    const original = product
      ? { discount_starts_at: product.discount_starts_at, discount_ends_at: product.discount_ends_at }
      : undefined;
    const windowError = getWindowEndInPastError(v, original);
    if (windowError) {
      form.setError('discount_ends_at', { type: 'custom', message: windowError });
      toast.error(windowError);
      onInvalid({ discount_ends_at: { type: 'custom', message: windowError } });
      return;
    }

    const payload = buildProductPayload(v, status, original, product ? loadedStockRef.current : null);
    try {
      const saved = await saveMutation.mutateAsync({ id: product?.id, data: payload });
      if (product) {
        loadedStockRef.current = saved.stock_quantity;
        if (saved.stock_quantity !== (v.stock_quantity ?? null)) {
          setValue('stock_quantity', saved.stock_quantity, { shouldDirty: false });
        }
      }
      toast.success(product ? 'Product updated' : 'Product created');
      if (!product) router.push(ROUTES.PRODUCTS);
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.code === 'stock_changed') {
        const current = apiErr.current_stock_quantity;
        const msg = current != null
          ? `Nothing was saved: stock changed since you opened this page (now ${current}). The live stock is shown here; review it and save again.`
          : 'Nothing was saved: stock changed since you opened this page. Reload the product, review the live stock and save again.';
        if (current != null) {
          loadedStockRef.current = current;
          setValue('stock_quantity', current, { shouldDirty: true });
        }
        form.setError('stock_quantity', { type: 'server', message: msg });
        toast.error(msg);
        onInvalid({ stock_quantity: { type: 'server', message: msg } });
        return;
      }
      // 422 (Zod-mirroring pydantic validation) and 409 (e.g. duplicate slug
      // ConflictError) both carry a specific, actionable detail string —
      // surface it. Anything else (5xx, network errors) falls back to a
      // generic message rather than leaking a raw server string.
      const showDetail = apiErr.status === 422 || apiErr.status === 409;
      if (apiErr.code === 'discount_window_in_past') {
        form.setError('discount_ends_at', { type: 'server', message: 'Sale end must be in the future' });
        toast.error('Sale end must be in the future');
        return;
      }
      if (apiErr.code === 'discount_window_requires_mrp') {
        form.setError('discount_ends_at', { type: 'server', message: 'Add an MRP to at least one pricing tier to use a sale window' });
        toast.error('Add an MRP to at least one pricing tier to use a sale window');
        return;
      }
      if (apiErr.code === 'duplicate_option_label') {
        const msg = codedErrorMessage(apiErr.code) as string;
        const group = optionGroupFromMessage(apiErr.message);
        if (group) form.setError(group, { type: 'server', message: apiErr.message || msg });
        toast.error(apiErr.message || msg);
        return;
      }
      if (apiErr.code === 'quantity_limits_invalid') {
        const msg = apiErr.message || (codedErrorMessage(apiErr.code) as string);
        const field = quantityLimitFieldFromMessage(msg);
        form.setError(field, { type: 'server', message: msg });
        toast.error(msg);
        onInvalid({ [field]: { type: 'server', message: msg } });
        return;
      }
      if (apiErr.code === 'invalid_mrp' || apiErr.code === 'product_unpriceable') {
        const msg = codedErrorMessage(apiErr.code) as string;
        form.setError('pricing_tiers', { type: 'server', message: msg });
        toast.error(msg);
        return;
      }
      const coded = codedErrorMessage(apiErr.code);
      if (coded) {
        toast.error(coded);
        return;
      }
      if (apiErr.status === 422 && apiErr.fields && apiErr.fields.length > 0) {
        for (const f of apiErr.fields) {
          if (!f.path) continue;
          form.setError(f.path as Parameters<typeof form.setError>[0], { type: 'server', message: f.message });
        }
        toast.error(apiErr.message);
        return;
      }
      toast.error(showDetail ? apiErr.message : 'Failed to save product');
    }
  }

  async function handleDelete() {
    if (!product) return;
    try {
      await deleteMutation.mutateAsync(product.id);
      toast.success(`"${product.name}" archived`);
      router.push(ROUTES.PRODUCTS);
    } catch {
      toast.error('Failed to archive product');
    }
  }

  return (
    <form onSubmit={(e) => e.preventDefault()} className="grid grid-cols-1 xl:grid-cols-3 gap-6">
      {/* Main sections */}
      <div className="xl:col-span-2 space-y-4">
        {loadErrors.length > 0 && (
          <div role="alert" data-testid="out-of-range-banner" className="rounded-xl border border-[var(--danger)] bg-[var(--danger-bg)] p-4 text-xs text-[var(--danger)]">
            <p className="font-semibold">{hasRangeError ? OUT_OF_RANGE : 'Some saved values need fixing before this product can be saved.'}</p>
            <ul className="mt-1.5 list-disc pl-4 space-y-0.5">
              {loadErrors.map((f) => (
                <li key={f.path}>{humanizePath(f.path)}: {f.message}</li>
              ))}
            </ul>
          </div>
        )}
        <Section title="Basic Information">
          <BasicInfoSection form={form} mode={product ? 'edit' : 'create'} />
        </Section>
        <Section title="Customization">
          <CustomizationSection form={form} />
        </Section>
        <Section title="Images & Video">
          <MediaSection
            ref={mediaRef}
            context="product"
            minImages={PRODUCT_MIN_IMAGES}
            maxImages={PRODUCT_MAX_IMAGES}
            hasAttemptedSubmit={hasAttemptedSubmit}
            initialImages={product?.images}
            initialVideoKey={product?.video_key}
            initialVideoUrl={product?.video_url}
            initialVideoThumbnailUrl={product?.video_thumbnail_url}
            onImagesChange={(keys) => setValue('image_keys', keys, { shouldDirty: true })}
            onVideoChange={(key) => setValue('video_key', key, { shouldDirty: true })}
          />
        </Section>
        <Section title="Print Specifications">
          <PrintSpecsSection form={form} />
        </Section>
        <Section title="Pricing Tiers *">
          <PricingSection form={form} />
        </Section>
        <Section title="Sale Window (IST)">
          <DiscountWindowSection form={form} status={product?.discount.status ?? 'none'} />
        </Section>
        <Section title="Turnaround Options">
          <TurnaroundSection form={form} />
        </Section>
        <Section title="Inventory" defaultOpen={false} ref={(el) => { sectionRefs.current.inventory = el; }}>
          <InventorySection form={form} />
        </Section>
        <Section title="SEO Settings" defaultOpen={false}>
          <SeoSection form={form} />
        </Section>
      </div>

      {/* Sticky sidebar */}
      <div className="xl:col-span-1">
        <div className="xl:sticky xl:top-20 space-y-4">
          {/* Status */}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-3">
            <div>
              <p className="text-xs text-[var(--text-muted)]">Status</p>
              <p className={cn('text-sm font-semibold capitalize mt-0.5', {
                'text-green-600': currentStatus === 'active',
                'text-orange-600': currentStatus === 'draft',
                'text-[var(--text-muted)]': currentStatus === 'archived',
              })}>
                {currentStatus}
              </p>
            </div>
            {isDirty && <p className="text-[11px] text-[var(--warning)]">Unsaved changes</p>}
          </div>

          {/* Actions */}
          <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-2">
            <Button
              type="button"
              className="w-full"
              disabled={isSubmitting || saveMutation.isPending}
              onClick={submitAs('active')}
            >
              {product ? 'Save Changes' : 'Publish Product'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={isSubmitting || saveMutation.isPending}
              onClick={submitAs('draft')}
            >
              Save as Draft
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="w-full text-muted-foreground"
              onClick={async () => {
                await mediaRef.current?.cleanupNewUploads();
                router.push(ROUTES.PRODUCTS);
              }}
            >
              Cancel
            </Button>
            {product && (
              <>
                {previewHref ? (
                  <a
                    href={previewHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center w-full px-3 py-1.5 pointer-coarse:min-h-10 text-xs border border-[var(--border)] rounded-md text-[var(--text-secondary)] hover:bg-[var(--surface-secondary)] transition-colors"
                  >
                    Preview ↗
                  </a>
                ) : (
                  <p
                    className="text-center text-[11px] text-[var(--text-muted)] px-3 py-1.5"
                    title="This product has no category assigned, so it has no storefront URL to preview."
                  >
                    Preview unavailable — no category assigned
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="flex items-center justify-center gap-1.5 w-full px-3 py-1.5 pointer-coarse:min-h-10 text-xs text-[var(--danger)] hover:bg-[var(--danger-bg)] rounded-md transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Product
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete "${product?.name}"?`}
        description="The product will be archived and hidden from the storefront. It can be restored by changing its status back to Active."
        confirmLabel="Delete Product"
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
        variant="danger"
      />
    </form>
  );
}
