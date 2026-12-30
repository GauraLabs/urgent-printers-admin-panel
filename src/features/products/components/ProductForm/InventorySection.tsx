'use client';

import { useId } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { Switch } from '@/components/ui/switch';
import { Package, AlertTriangle } from 'lucide-react';
import { effectiveMinOrder, previewStockStatus } from '../../utils/stock';
import type { ProductFormValues } from './index';

interface Props { form: UseFormReturn<ProductFormValues> }

const inputCls = 'px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-ring/40 tabular-nums disabled:opacity-40 w-36';

export function InventorySection({ form }: Props) {
  const { register, watch, setValue, formState: { errors } } = form;
  const tracking = watch('track_inventory') ?? false;
  const stock = watch('stock_quantity') ?? null;
  const threshold = watch('low_stock_threshold') ?? null;
  const minOrderValue = watch('min_order_quantity');
  const tiers = watch('pricing_tiers');
  const minOrder = effectiveMinOrder(minOrderValue, (tiers ?? []).map((t) => t.quantity));
  const status = previewStockStatus(tracking, Number.isNaN(stock) ? null : stock, Number.isNaN(threshold) ? null : threshold, minOrder);
  const uid = useId();
  const trackingLabelId = `${uid}-tracking-label`;
  const stockId = `${uid}-stock`;
  const thresholdId = `${uid}-threshold`;

  return (
    <div className="space-y-4">
      {/* Toggle */}
      <label className="flex items-start gap-3 cursor-pointer">
        <Switch
          checked={tracking}
          onCheckedChange={(v) => {
            setValue('track_inventory', v, { shouldDirty: true });
            if (!v) {
              setValue('stock_quantity', null, { shouldDirty: true });
              setValue('low_stock_threshold', null, { shouldDirty: true });
            }
          }}
          size="sm"
          className="mt-0.5"
          aria-labelledby={trackingLabelId}
        />
        <div>
          <p id={trackingLabelId} className="text-sm font-medium text-foreground">Track inventory for this product</p>
          <p className="text-[12px] text-muted-foreground mt-0.5">
            Turn on if this product uses physical materials or has a limited stock. Leave off for made-to-order items.
          </p>
        </div>
      </label>

      {tracking && (
        <div className="pl-9 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div data-field="stock_quantity">
              <label htmlFor={stockId} className="block text-xs font-medium text-foreground mb-1.5">
                Current Stock (units)
              </label>
              <input
                id={stockId}
                {...register('stock_quantity', { valueAsNumber: true })}
                type="number"
                min={0}
                className={inputCls}
                placeholder="e.g. 500"
              />
              {errors.stock_quantity && <p className="mt-1 text-[11px] text-[var(--danger)]">{errors.stock_quantity.message}</p>}
            </div>
            <div data-field="low_stock_threshold">
              <label htmlFor={thresholdId} className="block text-xs font-medium text-foreground mb-1.5">
                Low Stock Alert at
              </label>
              <input
                id={thresholdId}
                {...register('low_stock_threshold', { valueAsNumber: true })}
                type="number"
                min={0}
                className={inputCls}
                placeholder="e.g. 50"
              />
              {errors.low_stock_threshold ? (
                <p className="mt-1 text-[11px] text-[var(--danger)]">{errors.low_stock_threshold.message}</p>
              ) : (
                <p className="mt-1 text-[11px] text-muted-foreground">Shows a Low badge when stock is at or below this.</p>
              )}
            </div>
          </div>

          <p className="text-[12px] text-muted-foreground">
            Stock is the number of units still available to sell. It goes down automatically when an order is placed and is
            restored if the order is cancelled or payment fails. If it drops below the minimum order quantity
            ({minOrder} {minOrder === 1 ? 'unit' : 'units'}), the product shows as Out of stock and cannot be ordered.
          </p>

          {status && (
            <div
              data-testid="stock-status-banner"
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs ${
                status === 'low'
                  ? 'bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-amber-700 dark:text-amber-400'
                  : status === 'out'
                    ? 'bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 text-red-700 dark:text-red-400'
                    : 'bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800/40 text-green-700 dark:text-green-400'
              }`}
            >
              {status === 'out' ? (
                <><AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" /> Out of stock ({stock ?? 0} available, minimum order is {minOrder}). Customers cannot order it.</>
              ) : status === 'low' ? (
                <><AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" /> Low stock: only {stock} units remaining.</>
              ) : (
                <><Package className="h-3.5 w-3.5 flex-shrink-0" /> In stock: {stock} units available.</>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
