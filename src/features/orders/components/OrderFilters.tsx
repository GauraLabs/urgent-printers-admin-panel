'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { selectLabel } from '@/lib/utils/selectLabel';
import { SearchInput } from '@/components/common/SearchInput';
import { DateRangePicker } from '@/components/common/DateRangePicker';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';
import { ORDER_STATUS_LABELS } from '@/lib/constants/orderStatuses';
import { formatApiDate } from '@/lib/utils/formatDate';
import type { OrderStatus, DateRange } from '@/types';

const TURNAROUND_LABELS: Record<string, string> = { standard: 'Standard', express: 'Express', rush: 'Rush' };

const STATUSES: OrderStatus[] = [
  'placed', 'confirmed', 'artwork_pending', 'artwork_approved',
  'printing', 'shipped', 'delivered', 'cancelled',
  'refund_initiated', 'refunded',
];

interface OrderFiltersProps {
  search?: string;
  status?: OrderStatus;
  turnaround?: string;
  onSearch: (v: string) => void;
  onStatus: (v: OrderStatus | undefined) => void;
  onTurnaround: (v: string | undefined) => void;
  onDateRange: (from?: string, to?: string) => void;
  needsManualUpdate: boolean;
  onNeedsManualUpdate: (v: boolean) => void;
  onClear: () => void;
  hasActiveFilters: boolean;
}

export function OrderFilters({
  search,
  status,
  turnaround,
  onSearch,
  onStatus,
  onTurnaround,
  onDateRange,
  needsManualUpdate,
  onNeedsManualUpdate,
  onClear,
  hasActiveFilters,
}: OrderFiltersProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchInput
        placeholder="Search orders, customers…"
        value={search}
        onChange={onSearch}
        className="w-56"
      />

      <Select
        value={status ?? ''}
        onValueChange={(v) => onStatus(v ? (v as OrderStatus) : undefined)}

      >
        <SelectTrigger aria-label="Filter by status" size="sm" className="w-auto min-w-40">
          <SelectValue>{selectLabel(ORDER_STATUS_LABELS, { placeholder: 'All statuses' })}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">All statuses</SelectItem>
          {STATUSES.map((s) => (
            <SelectItem key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select
        value={turnaround ?? ''}
        onValueChange={(v) => onTurnaround(v || undefined)}
      >
        <SelectTrigger aria-label="Filter by type" size="sm" className="w-36">
          <SelectValue>{selectLabel(TURNAROUND_LABELS, { placeholder: 'All types' })}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">All types</SelectItem>
          {Object.entries(TURNAROUND_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>

      <DateRangePicker
        onChange={(range: DateRange | undefined) =>
          onDateRange(
            range ? formatApiDate(range.from) : undefined,
            range ? formatApiDate(range.to) : undefined
          )
        }
        placeholder="Date range"
        className="h-7 text-xs"
      />

      <label className="flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-xs text-[var(--text-secondary)]">
        <input
          type="checkbox"
          checked={needsManualUpdate}
          onChange={(e) => onNeedsManualUpdate(e.target.checked)}
          className="h-3.5 w-3.5 cursor-pointer accent-[var(--primary)]"
        />
        Needs manual update
      </label>

      {hasActiveFilters && (
        <Button variant="ghost" size="sm" onClick={onClear} className="h-7 gap-1 text-[var(--text-muted)]">
          <X className="h-3.5 w-3.5" />
          Clear
        </Button>
      )}
    </div>
  );
}
