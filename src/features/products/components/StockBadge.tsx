import { Badge } from '@/components/common/StatusBadge';
import { STOCK_LABELS } from '../utils/stock';
import type { StockStatus } from '@/types';

const VARIANT = { out: 'danger', low: 'warning', in: 'success' } as const;

export function StockBadge({ status }: { status: StockStatus | null }) {
  if (!status) return <span className="text-xs text-[var(--text-muted)]">Not tracked</span>;
  return <Badge label={STOCK_LABELS[status]} variant={VARIANT[status]} dot={false} />;
}
