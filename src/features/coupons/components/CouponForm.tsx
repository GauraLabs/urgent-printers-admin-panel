'use client';

import { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { UserCheck, ShoppingCart, TrendingUp, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { selectLabel } from '@/lib/utils/selectLabel';
import { cn } from '@/lib/utils/cn';
import { useSaveCoupon } from '../hooks/useCoupons';
import { couponSchema, getPercentTypoWarning, type CouponFormValues } from './couponSchema';
import { ScopePicker } from './ScopePicker';
import { describeApiError } from '@/lib/api/validationErrors';
import { ROUTES } from '@/lib/constants/routes';
import type { Coupon, CouponTrigger } from '@/types';

const DISCOUNT_TYPE_LABELS: Record<string, string> = { percentage: 'Percentage (%)', fixed: 'Fixed Amount (₹)' };

// Empty optional number inputs → undefined (not NaN) so the schema above accepts them
const optNum = (v: string) => v === '' ? undefined : Number(v);
type FormValues = CouponFormValues;

const inputCls = 'w-full px-3 py-2 text-sm bg-[var(--surface)] border border-[var(--border)] rounded-lg text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]';
const labelCls = 'block text-xs font-medium text-[var(--text-primary)] mb-1.5';
const errorCls = 'mt-1 text-xs text-[var(--danger)]';

const TRIGGER_OPTIONS: {
  value: CouponTrigger | null;
  label: string;
  description: string;
  Icon: React.ElementType;
}[] = [
  { value: null,                  label: 'Manual only',        description: 'Admin creates code; customers enter it at checkout', Icon: Zap         },
  { value: 'on_signup',           label: 'On signup',          description: 'Auto-issued to every new customer when they register', Icon: UserCheck   },
  { value: 'on_nth_order',        label: 'On Nth order',       description: 'Auto-issued after a customer completes their Nth order', Icon: ShoppingCart },
  { value: 'on_spend_milestone',  label: 'On spend milestone', description: 'Auto-issued when lifetime spend crosses a threshold', Icon: TrendingUp   },
];

export function CouponForm({ coupon }: { coupon?: Coupon }) {
  const router = useRouter();
  const mutation = useSaveCoupon();
  const uid = useId();
  const fid = (name: string) => `${uid}-${name}`;

  const { register, handleSubmit, watch, setValue, trigger: validateAll, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(couponSchema),
    defaultValues: coupon ? {
      code: coupon.code,
      description: coupon.description ?? '',
      discount_type: coupon.discount_type,
      discount_value: coupon.discount_value,
      min_order_amount: coupon.min_order_amount ?? undefined,
      max_discount_amount: coupon.max_discount_amount ?? undefined,
      usage_limit: coupon.usage_limit ?? undefined,
      per_user_limit: coupon.per_user_limit ?? undefined,
      valid_from: coupon.valid_from.slice(0, 10),
      valid_until: coupon.valid_until?.slice(0, 10) ?? '',
      is_active: coupon.status === 'active',
      trigger: coupon.trigger,
      trigger_n: (coupon.trigger_config?.n as number | undefined),
      trigger_amount: (coupon.trigger_config?.amount as number | undefined),
      is_personal: coupon.is_personal,
      applies_to_discounted_items: coupon.applies_to_discounted_items,
      scope: coupon.applicable_product_ids.length + coupon.applicable_category_ids.length > 0 ? 'specific' : 'all',
      applicable_product_ids: coupon.applicable_product_ids,
      applicable_category_ids: coupon.applicable_category_ids,
    } : {
      discount_type: 'percentage',
      discount_value: 10,
      valid_from: new Date().toISOString().slice(0, 10),
      is_active: true,
      trigger: null,
      is_personal: false,
      applies_to_discounted_items: true,
      scope: 'all',
      applicable_product_ids: [],
      applicable_category_ids: [],
    },
  });

  useEffect(() => {
    if (coupon) void validateAll();
  }, [coupon, validateAll]);

  const discountType = watch('discount_type');
  const percentWarning = getPercentTypoWarning(discountType, watch('discount_value'));
  const trigger = watch('trigger');

  async function onSubmit(values: FormValues) {
    const trigger_config: Record<string, unknown> =
      values.trigger === 'on_nth_order'       ? { n: values.trigger_n } :
      values.trigger === 'on_spend_milestone' ? { amount: values.trigger_amount } :
      {};

    try {
      await mutation.mutateAsync({
        id: coupon?.id,
        data: {
          code: values.code,
          description: values.description,
          discount_type: values.discount_type,
          discount_value: values.discount_value,
          min_order_amount: values.min_order_amount,
          max_discount_amount: values.max_discount_amount,
          usage_limit: values.usage_limit,
          per_user_limit: values.per_user_limit,
          valid_from: values.valid_from,
          valid_until: values.valid_until || undefined,
          is_active: values.is_active,
          trigger: values.trigger,
          trigger_config,
          is_personal: values.is_personal,
          applies_to_discounted_items: values.applies_to_discounted_items,
          applicable_product_ids: values.scope === 'specific' ? values.applicable_product_ids : [],
          applicable_category_ids: values.scope === 'specific' ? values.applicable_category_ids : [],
        },
      });
      toast.success(coupon ? 'Coupon updated' : 'Coupon created');
      router.push(ROUTES.COUPONS);
    } catch (err) {
      toast.error(describeApiError(err, 'Failed to save coupon'));
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="max-w-2xl space-y-5">
      {/* Code + description */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor={fid('code')} className={labelCls}>Coupon Code *</label>
          <input id={fid('code')} {...register('code')} className={`${inputCls} font-mono uppercase tracking-wider`} placeholder="SAVE10" />
          {errors.code && <p className={errorCls}>{errors.code.message}</p>}
        </div>
        <div>
          <label htmlFor={fid('description')} className={labelCls}>Description</label>
          <input id={fid('description')} {...register('description')} className={inputCls} placeholder="10% off all orders" />
        </div>
      </div>

      {/* Discount */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-4">
        <p className="text-xs font-semibold text-[var(--text-primary)]">Discount</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label id={fid('discount_type-label')} className={labelCls}>Type *</label>
            <Select value={discountType} onValueChange={(v) => setValue('discount_type', (v ?? 'percentage') as 'percentage' | 'fixed', { shouldValidate: true })}>
              <SelectTrigger className="w-full" aria-labelledby={fid('discount_type-label')}><SelectValue>{selectLabel(DISCOUNT_TYPE_LABELS)}</SelectValue></SelectTrigger>
              <SelectContent>
                {Object.entries(DISCOUNT_TYPE_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label htmlFor={fid('discount_value')} className={labelCls}>Value * {discountType === 'percentage' ? '(%)' : '(₹)'}</label>
            <input id={fid('discount_value')} {...register('discount_value', { valueAsNumber: true })} type="number" step={discountType === 'percentage' ? '1' : '0.01'} className={inputCls} placeholder={discountType === 'percentage' ? '10' : '200'} />
            {errors.discount_value && <p className={errorCls}>{errors.discount_value.message}</p>}
            {!errors.discount_value && percentWarning && <p role="status" data-testid="percent-typo-warning" className="mt-1 text-xs text-[var(--warning)]">{percentWarning}</p>}
          </div>
          {discountType === 'percentage' && (
            <div>
              <label htmlFor={fid('max_discount_amount')} className={labelCls}>Max Discount (₹)</label>
              <input id={fid('max_discount_amount')} {...register('max_discount_amount', { setValueAs: optNum })} type="number" className={inputCls} placeholder="e.g. 1000" />
              {errors.max_discount_amount && <p className={errorCls}>{errors.max_discount_amount.message}</p>}
            </div>
          )}
        </div>
      </div>

      {/* Conditions */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-4">
        <p className="text-xs font-semibold text-[var(--text-primary)]">Conditions & Limits</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor={fid('min_order_amount')} className={labelCls}>Minimum Order (₹)</label>
            <input id={fid('min_order_amount')} {...register('min_order_amount', { setValueAs: optNum })} type="number" className={inputCls} placeholder="e.g. 500" />
            {errors.min_order_amount && <p className={errorCls}>{errors.min_order_amount.message}</p>}
          </div>
          <div>
            <label htmlFor={fid('usage_limit')} className={labelCls}>Total Usage Limit</label>
            <input id={fid('usage_limit')} {...register('usage_limit', { setValueAs: optNum })} type="number" className={inputCls} placeholder="Leave blank for unlimited" />
          </div>
          <div>
            <label htmlFor={fid('per_user_limit')} className={labelCls}>Per User Limit</label>
            <input id={fid('per_user_limit')} {...register('per_user_limit', { setValueAs: optNum })} type="number" className={inputCls} placeholder="e.g. 1" />
          </div>
        </div>
        <label className="flex items-center gap-3 cursor-pointer">
          <Switch
            checked={watch('applies_to_discounted_items') ?? true}
            onCheckedChange={(v) => setValue('applies_to_discounted_items', v, { shouldDirty: true })}
            size="sm"
          />
          <span className="text-sm text-[var(--text-primary)]">
            Applies to items already on discount
            <span className="block text-[11px] text-[var(--text-muted)] font-normal">
              {(watch('applies_to_discounted_items') ?? true)
                ? 'The coupon applies to the whole order subtotal'
                : 'Items sold below their MRP are excluded; the minimum order and the discount are calculated on the remaining items only'}
            </span>
          </span>
        </label>
      </div>

      {/* Scope */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-3" data-field="scope">
        <p className="text-xs font-semibold text-[var(--text-primary)]">Applies to</p>
        <ScopePicker
          scope={watch('scope')}
          productIds={watch('applicable_product_ids')}
          categoryIds={watch('applicable_category_ids')}
          onScope={(v) => setValue('scope', v, { shouldDirty: true, shouldValidate: true })}
          onProducts={(ids) => setValue('applicable_product_ids', ids, { shouldDirty: true, shouldValidate: true })}
          onCategories={(ids) => setValue('applicable_category_ids', ids, { shouldDirty: true, shouldValidate: true })}
        />
        {errors.scope && <p className={errorCls}>{errors.scope.message}</p>}
      </div>

      {/* Validity */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-4">
        <p className="text-xs font-semibold text-[var(--text-primary)]">Validity Period</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor={fid('valid_from')} className={labelCls}>Valid From *</label>
            <input id={fid('valid_from')} {...register('valid_from')} type="date" className={inputCls} />
            {errors.valid_from && <p className={errorCls}>{errors.valid_from.message}</p>}
          </div>
          <div>
            <label htmlFor={fid('valid_until')} className={labelCls}>Valid Until</label>
            <input id={fid('valid_until')} {...register('valid_until')} type="date" className={inputCls} />
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">Leave blank for no expiry</p>
            {errors.valid_until && <p className={errorCls}>{errors.valid_until.message}</p>}
          </div>
        </div>
      </div>

      {/* Automation trigger */}
      <div className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-4 space-y-4">
        <div>
          <p className="text-xs font-semibold text-[var(--text-primary)]">Automation trigger</p>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Manual coupons are entered at checkout. Triggered coupons are auto-issued to customers&apos; wallets.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {TRIGGER_OPTIONS.map(({ value, label, description, Icon }) => {
            const active = trigger === value;
            return (
              <button
                key={String(value)}
                type="button"
                onClick={() => {
                  setValue('trigger', value, { shouldDirty: true });
                  if (value !== null) setValue('is_personal', true);
                }}
                className={cn(
                  'flex items-start gap-2.5 p-3 border rounded-lg text-left transition-colors',
                  active
                    ? 'border-[var(--primary)] bg-[var(--primary)]/5'
                    : 'border-[var(--border)] hover:border-[var(--primary)]/50'
                )}
              >
                <Icon className={cn('h-4 w-4 mt-0.5 shrink-0', active ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]')} />
                <div>
                  <p className={cn('text-xs font-medium', active ? 'text-[var(--primary)]' : 'text-[var(--text-primary)]')}>{label}</p>
                  <p className="text-[10px] text-[var(--text-muted)] leading-tight mt-0.5">{description}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Trigger config */}
        {trigger === 'on_nth_order' && (
          <div className="max-w-xs">
            <label htmlFor={fid('trigger_n')} className={labelCls}>Issue after customer&apos;s N-th order</label>
            <input id={fid('trigger_n')} {...register('trigger_n', { setValueAs: optNum })} type="number" min={1} className={inputCls} placeholder="e.g. 3" />
          </div>
        )}
        {trigger === 'on_spend_milestone' && (
          <div className="max-w-xs">
            <label htmlFor={fid('trigger_amount')} className={labelCls}>Issue when lifetime spend exceeds (₹)</label>
            <input id={fid('trigger_amount')} {...register('trigger_amount', { setValueAs: optNum })} type="number" min={1} className={inputCls} placeholder="e.g. 5000" />
          </div>
        )}

        {/* Personal toggle — meaningful when trigger is set */}
        <label className="flex items-center gap-3 cursor-pointer">
          <Switch checked={watch('is_personal')} onCheckedChange={(v) => setValue('is_personal', v)} size="sm" />
          <span className="text-sm text-[var(--text-primary)]">
            Personal coupon
            <span className="block text-[11px] text-[var(--text-muted)] font-normal">
              {watch('is_personal')
                ? 'Only usable by the customer it was issued to'
                : 'Anyone who knows the code can use it'}
            </span>
          </span>
        </label>
      </div>

      {/* Status */}
      <label className="flex items-center gap-3 cursor-pointer">
        <Switch checked={watch('is_active')} onCheckedChange={(v) => setValue('is_active', v)} size="sm" />
        <span className="text-sm text-[var(--text-primary)]">Active (coupon is usable)</span>
      </label>

      <div className="flex gap-3 pt-2">
        <Button type="submit" disabled={isSubmitting || mutation.isPending}>
          {mutation.isPending ? 'Saving…' : coupon ? 'Save Changes' : 'Create Coupon'}
        </Button>
        <Button type="button" variant="outline" onClick={() => router.push(ROUTES.COUPONS)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
