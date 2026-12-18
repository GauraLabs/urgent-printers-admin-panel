import type { StockStatus } from '@/types';

export const STOCK_LABELS: Record<StockStatus, string> = {
  out: 'Out of stock',
  low: 'Low',
  in: 'In stock',
};

export const MAX_LINE_QUANTITY = 1_000_000;

function positiveInt(v: number | null | undefined): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 ? v : null;
}

export function effectiveMinOrder(
  minOrder: number | null | undefined,
  tierQuantities: ReadonlyArray<number>,
): number {
  const stored = positiveInt(minOrder);
  const tiers = tierQuantities.map(positiveInt).filter((q): q is number => q !== null);
  const value = stored ?? (tiers.length ? Math.min(...tiers) : 1);
  return Math.min(value, MAX_LINE_QUANTITY);
}

/** Mirrors the backend's app/services/stock.py so the form can preview status before saving. */
export function previewStockStatus(
  tracked: boolean,
  stock: number | null | undefined,
  threshold: number | null | undefined,
  minOrder: number,
): StockStatus | null {
  if (!tracked) return null;
  const available = Math.max(stock ?? 0, 0);
  if (available < minOrder) return 'out';
  if (threshold != null && available <= threshold) return 'low';
  return 'in';
}
