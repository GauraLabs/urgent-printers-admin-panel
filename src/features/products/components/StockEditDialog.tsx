'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useUpdateStock } from '../hooks/useProducts';
import type { ApiError, ProductSummary } from '@/types';

interface Props {
  product: ProductSummary;
  onOpenChange: (open: boolean) => void;
}

type Mode = 'adjust' | 'set';

const inputCls = 'w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground tabular-nums focus:outline-none focus:ring-2 focus:ring-ring/40';

export function StockEditDialog({ product, onOpenChange }: Props) {
  const mutation = useUpdateStock();
  const [mode, setMode] = useState<Mode>('adjust');
  const [value, setValue] = useState('');
  const [current, setCurrent] = useState<number>(product.stock_quantity ?? 0);
  const [conflict, setConflict] = useState(false);

  const n = Number(value);
  const valid = value.trim() !== '' && Number.isInteger(n) && (mode === 'adjust' || n >= 0);
  const next = mode === 'set' ? n : Math.max(current + n, 0);

  async function submit() {
    if (!valid) return;
    try {
      await mutation.mutateAsync({
        id: product.id,
        data: mode === 'adjust' ? { adjust: n } : { set: n, expected: current },
      });
      toast.success(`Stock updated for "${product.name}"`);
      onOpenChange(false);
    } catch (err) {
      const e = err as ApiError;
      if (e.code === 'stock_changed') {
        if (e.current_stock_quantity != null) setCurrent(e.current_stock_quantity);
        setConflict(true);
        return;
      }
      toast.error(e.status === 422 || e.status === 403 ? e.message : 'Failed to update stock');
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Update stock</DialogTitle>
          <DialogDescription>
            {product.name}. Available now: <strong data-testid="stock-current">{current}</strong>. Orders reduce this automatically.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex gap-2" role="group" aria-label="Stock update mode">
            <Button type="button" size="sm" variant={mode === 'adjust' ? 'default' : 'outline'} onClick={() => { setMode('adjust'); setValue(''); }}>
              Add / remove
            </Button>
            <Button type="button" size="sm" variant={mode === 'set' ? 'default' : 'outline'} onClick={() => { setMode('set'); setValue(''); }}>
              Set exact count
            </Button>
          </div>
          <div>
            <label htmlFor={`stock-${product.id}`} className="block text-xs font-medium text-foreground mb-1.5">
              {mode === 'adjust' ? 'Units to add (negative to remove)' : 'New stock count'}
            </label>
            <input
              id={`stock-${product.id}`}
              type="number"
              step={1}
              min={mode === 'set' ? 0 : undefined}
              value={value}
              onChange={(e) => { setValue(e.target.value); setConflict(false); }}
              className={inputCls}
            />
            {valid && <p className="mt-1 text-[11px] text-muted-foreground">Stock will be {next}.</p>}
          </div>
          {conflict && (
            <p role="alert" className="text-xs text-[var(--danger)]">
              Stock changed while you were editing (now {current}). Check the number and save again.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" onClick={submit} disabled={!valid || mutation.isPending}>
            {mutation.isPending ? 'Saving…' : 'Update stock'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
