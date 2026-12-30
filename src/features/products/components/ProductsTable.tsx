'use client';

import { useIsNarrow } from '@/hooks/useIsNarrow';
import { useState } from 'react';
import { type ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { Plus, MoreHorizontal, Pencil, Trash2, Star, Percent, FolderInput, Boxes } from 'lucide-react';
import { toast } from 'sonner';
import { DataTable } from '@/components/common/DataTable';
import { SearchInput } from '@/components/common/SearchInput';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { selectLabel } from '@/lib/utils/selectLabel';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useProducts, useDeleteProduct } from '../hooks/useProducts';
import { useCategories } from '@/features/categories/hooks/useCategories';
import { ProductStatusBadge, ProductBadgeLabel, Badge } from '@/components/common/StatusBadge';
import { StockBadge } from './StockBadge';
import { StockEditDialog } from './StockEditDialog';
import { BulkDiscountDialog } from './BulkDiscountDialog';
import { BulkMoveCategoryDialog } from './BulkMoveCategoryDialog';
import { categoryOptions, categoryPath } from '@/features/categories/utils/categoryTree';
import { usePermissions } from '@/hooks/usePermissions';
import { formatPrice } from '@/lib/utils/formatPrice';
import { formatDate } from '@/lib/utils/formatDate';
import { cn } from '@/lib/utils/cn';
import { ROUTES } from '@/lib/constants/routes';
import type { ProductSummary, ProductStatus, StockFilter, BulkDiscountAction } from '@/types';

const STATUS_FILTER_LABELS: Record<string, string> = { active: 'Active', draft: 'Draft', archived: 'Archived' };
const STOCK_FILTER_LABELS: Record<string, string> = { out: 'Out of stock', low: 'Low', in: 'In stock' };

const DISCOUNT_CHIP = {
  scheduled: { label: 'Scheduled', variant: 'info' },
  active: { label: 'Active', variant: 'success' },
  expired: { label: 'Ended', variant: 'default' },
} as const;

export function DiscountChip({ product }: { product: ProductSummary }) {
  const chip = product.discount.status === 'none' ? null : DISCOUNT_CHIP[product.discount.status];
  if (!chip) return <span className="text-xs text-[var(--text-muted)]">—</span>;
  const pct = product.discount.max_percent;
  return (
    <Badge
      label={pct != null && pct >= 1 ? `${chip.label} · up to ${pct}%` : chip.label}
      variant={chip.variant}
      dot={false}
    />
  );
}

export function ProductsTable() {
  const isNarrow = useIsNarrow();
  const { query, filters, sorting, setSorting, setPage, setSearch, setStatus, setStock, setCategory } = useProducts();
  const { data: categories } = useCategories();
  const deleteMutation = useDeleteProduct();
  const [deleteProduct, setDeleteProduct] = useState<ProductSummary | null>(null);
  const { canManageProducts } = usePermissions();
  const [moveSelected, setMoveSelected] = useState<{ rows: ProductSummary[]; clear: () => void } | null>(null);
  const [stockEdit, setStockEdit] = useState<ProductSummary | null>(null);
  const [bulk, setBulk] = useState<{ action: BulkDiscountAction; selected: ProductSummary[] } | null>(null);

  async function handleDelete() {
    if (!deleteProduct) return;
    try {
      await deleteMutation.mutateAsync(deleteProduct.id);
      toast.success(`"${deleteProduct.name}" archived`);
      setDeleteProduct(null);
    } catch {
      toast.error('Failed to archive product');
    }
  }

  const columns: ColumnDef<ProductSummary, unknown>[] = [
    {
      id: 'name',
      accessorKey: 'name',
      header: 'Product',
      enableSorting: true,
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="flex items-center gap-3 w-[62vw] max-w-[260px] md:w-auto md:max-w-none md:min-w-[200px]">
            <div className="w-9 h-9 rounded-md bg-[var(--surface-secondary)] border border-[var(--border)] flex items-center justify-center flex-shrink-0 text-[var(--text-muted)]">
              {p.primary_image_url ? (
                <img src={p.primary_image_url} alt={p.name} className="w-full h-full object-cover rounded-md" />
              ) : (
                <span className="text-xs">📄</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Link href={ROUTES.PRODUCT_DETAIL(p.id)} className="text-xs font-semibold text-[var(--text-primary)] hover:underline truncate max-md:whitespace-normal">
                  <span className="max-md:line-clamp-2">{p.name}</span>
                </Link>
                {p.is_featured && <Star className="h-3 w-3 text-yellow-500 fill-yellow-500 flex-shrink-0" />}
              </div>
              <p className="text-[11px] text-[var(--text-muted)] max-md:truncate">
                {p.category_id ? (categoryPath(categories ?? [], p.category_id) || `Cat #${p.category_id}`) : '—'}
              </p>
              {isNarrow && (
                <div className="mt-1 flex items-center gap-2">
                  <ProductStatusBadge status={p.status} />
                  <span className="text-[11px] font-medium tabular-nums">{formatPrice(p.min_price)}</span>
                </div>
              )}
            </div>
          </div>
        );
      },
    },
    {
      id: 'status',
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const p = row.original;
        return (
          <div className="flex items-center gap-1.5 flex-wrap">
            <ProductStatusBadge status={p.status} />
            {p.badge && p.badge !== 'none' && <ProductBadgeLabel badge={p.badge} />}
          </div>
        );
      },
    },
    {
      id: 'min_price',
      accessorKey: 'min_price',
      header: () => (
        <span title="Lowest per-piece tier price before size, paper and finish options. Customers see the price including the cheapest options. Sorting compares per-piece prices.">
          Lowest tier price
        </span>
      ),
      enableSorting: true,
      cell: ({ row }) => {
        const p = row.original;
        return <span className="text-xs font-medium tabular-nums">{formatPrice(p.min_price)}</span>;
      },
    },
    {
      id: 'stock',
      header: 'Stock',
      cell: ({ row }) => {
        const p = row.original;
        if (!p.track_inventory) return <span className="text-xs text-[var(--text-muted)]">Not tracked</span>;
        return (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium tabular-nums">{p.stock_quantity ?? 0}</span>
            <StockBadge status={p.stock_status} />
          </div>
        );
      },
    },
    {
      id: 'discount',
      header: 'Discount',
      cell: ({ row }) => <DiscountChip product={row.original} />,
    },
    {
      id: 'created_at',
      accessorKey: 'created_at',
      header: 'Created',
      enableSorting: true,
      cell: ({ row }) => (
        <span className="text-xs text-[var(--text-muted)]">{formatDate(row.original.created_at)}</span>
      ),
    },
    {
      id: 'actions',
      header: () => <span className="sr-only">Actions</span>,
      size: 48,
      cell: ({ row }) => {
        const p = row.original;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Actions for ${p.name}`}
              className="touch-target p-1.5 rounded-md hover:bg-[var(--surface-secondary)] transition-colors"
            >
              <MoreHorizontal className="h-4 w-4 text-[var(--text-muted)]" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem>
                <Link href={ROUTES.PRODUCT_DETAIL(p.id)} className="flex items-center gap-2 w-full">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Link>
              </DropdownMenuItem>
              {canManageProducts && p.track_inventory && (
                <DropdownMenuItem onClick={() => setStockEdit(p)}>
                  <Boxes className="h-3.5 w-3.5" /> Update stock
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setDeleteProduct(p)}
                className="text-[var(--danger)] focus:text-[var(--danger)]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={query.data?.items ?? []}
        isLoading={query.isLoading}
        page={filters.page}
        pageSize={filters.page_size}
        total={query.data?.total}
        onPageChange={setPage}
        sorting={sorting}
        onSortingChange={setSorting}
        compact
        enableRowSelection={canManageProducts}
        bulkActions={canManageProducts ? (rows, clear) => (
          <>
            <Button type="button" size="sm" variant="outline" onClick={() => setBulk({ action: 'apply', selected: rows })}>
              <Percent className="h-3.5 w-3.5" /> Apply discount…
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setBulk({ action: 'clear', selected: rows })}>
              Clear discount
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setMoveSelected({ rows, clear })}>
              <FolderInput className="h-3.5 w-3.5" /> Move to category…
            </Button>
          </>
        ) : undefined}
        getRowId={(row) => row.id}
        emptyMessage="No products found."
        emptyAction={
          <Link href={ROUTES.PRODUCT_NEW} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs bg-[var(--primary)] text-white rounded-lg hover:bg-[var(--primary-hover)] transition-colors">
            <Plus className="h-3.5 w-3.5" /> Add Product
          </Link>
        }
        toolbar={
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput placeholder="Search products…" onChange={setSearch} className="w-52" />
            <Select value={filters.status ?? ''} onValueChange={(v) => setStatus(v ? v as ProductStatus : undefined)}>
              <SelectTrigger size="sm" className="w-32" aria-label="Filter by status"><SelectValue>{selectLabel(STATUS_FILTER_LABELS, { placeholder: 'All statuses' })}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All statuses</SelectItem>
                {Object.entries(STATUS_FILTER_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filters.stock ?? ''} onValueChange={(v) => setStock(v ? v as StockFilter : undefined)}>
              <SelectTrigger size="sm" className="w-36" aria-label="Filter by stock"><SelectValue>{selectLabel(STOCK_FILTER_LABELS, { placeholder: 'All stock' })}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All stock</SelectItem>
                {Object.entries(STOCK_FILTER_LABELS).map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
              </SelectContent>
            </Select>
            {canManageProducts && (
              <Button type="button" size="sm" variant="outline" onClick={() => setBulk({ action: 'apply', selected: [] })}>
                <Percent className="h-3.5 w-3.5" /> Bulk discount…
              </Button>
            )}
            <Select value={filters.category_id ?? ''} onValueChange={(v) => setCategory(v || undefined)}>
              <SelectTrigger size="sm" className="w-48" aria-label="Filter by category"><SelectValue>{selectLabel(Object.fromEntries(categoryOptions(categories ?? []).map((c) => [c.id, c.label])), { placeholder: 'All categories', missing: categories ? 'Unknown category' : 'Loading…' })}</SelectValue></SelectTrigger>
              <SelectContent>
                <SelectItem value="">All categories</SelectItem>
                {categoryOptions(categories ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        }
      />

      {stockEdit && (
        <StockEditDialog key={stockEdit.id} product={stockEdit} onOpenChange={(v) => { if (!v) setStockEdit(null); }} />
      )}

      {bulk && (
        <BulkDiscountDialog
          open
          onOpenChange={(v) => { if (!v) setBulk(null); }}
          initialAction={bulk.action}
          selected={bulk.selected}
          categories={(categories ?? []).map((c) => ({ id: c.id, name: c.name }))}
          defaultCategoryId={filters.category_id}
        />
      )}

      {moveSelected && (
        <BulkMoveCategoryDialog
          open
          onOpenChange={(v) => { if (!v) setMoveSelected(null); }}
          selected={moveSelected.rows}
          onDone={moveSelected.clear}
        />
      )}

      <ConfirmDialog
        open={!!deleteProduct}
        onOpenChange={(v) => !v && setDeleteProduct(null)}
        title={`Archive "${deleteProduct?.name}"?`}
        description="The product will be archived and hidden from the storefront. It can be restored by changing its status back to Active."
        confirmLabel="Archive Product"
        onConfirm={handleDelete}
        isLoading={deleteMutation.isPending}
        variant="danger"
      />
    </>
  );
}
