'use client';

import {
  useReactTable,
  getCoreRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type RowSelectionState,
  type VisibilityState,
} from '@tanstack/react-table';
import { useState } from 'react';
import { ChevronUp, ChevronDown, ChevronsUpDown, Settings2 } from 'lucide-react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils/cn';
import { EmptyState } from './EmptyState';

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  isLoading?: boolean;
  // server-side pagination
  page?: number;
  pageSize?: number;
  total?: number;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  // server-side sorting
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  // row selection
  enableRowSelection?: boolean;
  onSelectionChange?: (rows: TData[]) => void;
  // slots
  toolbar?: React.ReactNode;
  bulkActions?: (selectedRows: TData[], clearSelection: () => void) => React.ReactNode;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  compact?: boolean;
  getRowId?: (row: TData) => string;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  isLoading,
  page = 1,
  pageSize = 20,
  total,
  onPageChange,
  onPageSizeChange,
  sorting,
  onSortingChange,
  enableRowSelection,
  onSelectionChange,
  toolbar,
  bulkActions,
  emptyMessage,
  emptyAction,
  compact,
  getRowId,
}: DataTableProps<TData, TValue>) {
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});

  const selectionColumn: ColumnDef<TData, unknown> = {
    id: '__select',
    header: ({ table }) => (
      <Checkbox
        checked={table.getIsAllPageRowsSelected()}
        onCheckedChange={(v: boolean) => table.toggleAllPageRowsSelected(v)}
        aria-label="Select all"
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        checked={row.getIsSelected()}
        onCheckedChange={(v: boolean) => row.toggleSelected(v)}
        aria-label="Select row"
        onClick={(e: React.MouseEvent) => e.stopPropagation()}
      />
    ),
    size: 40,
    enableSorting: false,
  };

  const allColumns = enableRowSelection ? [selectionColumn, ...columns] : columns;

  const table = useReactTable({
    data,
    columns: allColumns,
    getCoreRowModel: getCoreRowModel(),
    manualPagination: true,
    manualSorting: true,
    manualFiltering: true,
    pageCount: total ? Math.ceil(total / pageSize) : undefined,
    state: {
      sorting: sorting ?? [],
      rowSelection,
      columnVisibility,
      pagination: { pageIndex: page - 1, pageSize },
    },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting ?? []) : updater;
      onSortingChange?.(next);
    },
    onRowSelectionChange: (updater) => {
      const next = typeof updater === 'function' ? updater(rowSelection) : updater;
      setRowSelection(next);
      if (onSelectionChange) {
        const selectedRows = Object.keys(next)
          .filter((k) => next[k])
          .map((k) => data[parseInt(k)]);
        onSelectionChange(selectedRows);
      }
    },
    onColumnVisibilityChange: setColumnVisibility,
    getRowId: getRowId ? (row) => getRowId(row) : undefined,
    enableRowSelection,
  });

  const selectedRows = table
    .getSelectedRowModel()
    .rows.map((r) => r.original);
  const hasSelection = selectedRows.length > 0;

  const totalPages = total ? Math.ceil(total / pageSize) : undefined;

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      {(toolbar || true) && (
        <div data-slot="toolbar" className="flex items-center gap-2">
          <div className="flex-1 min-w-0">{toolbar}</div>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Columns"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-border rounded-lg bg-card hover:bg-muted transition-colors text-muted-foreground hover:text-foreground font-medium"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Columns
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {table
                .getAllColumns()
                .filter((col) => col.getCanHide())
                .map((col) => (
                  <DropdownMenuCheckboxItem
                    key={col.id}
                    checked={col.getIsVisible()}
                    onCheckedChange={(v: boolean) => col.toggleVisibility(v)}
                  >
                    {typeof col.columnDef.header === 'string'
                      ? col.columnDef.header
                      : col.id}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}

      {/* Bulk actions bar */}
      {hasSelection && bulkActions && (
        <div className="flex flex-wrap items-center gap-3 px-4 py-2 bg-accent/50 border border-border rounded-lg text-sm">
          <span className="text-primary font-semibold text-xs">{selectedRows.length} selected</span>
          {bulkActions(selectedRows, () => setRowSelection({}))}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl overflow-hidden bg-card border border-border">
        <Table className={cn(compact && 'table-compact')}>
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id} className="bg-muted/40 hover:bg-muted/40 border-border">
                {hg.headers.map((header) => (
                  <TableHead
                    key={header.id}
                    style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                    className={cn(
                      'text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground py-3 px-4',
                      header.column.id === 'actions' && header.column.getIsLastColumn() && 'max-md:sticky max-md:right-0 max-md:bg-muted max-md:px-2'
                    )}
                  >
                    {header.isPlaceholder ? null : header.column.getCanSort() ? (
                      <button
                        className="flex items-center gap-1 pointer-coarse:min-h-10 hover:text-foreground transition-colors"
                        onClick={() => header.column.toggleSorting()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {header.column.getIsSorted() === 'asc' ? (
                          <ChevronUp className="h-3 w-3" />
                        ) : header.column.getIsSorted() === 'desc' ? (
                          <ChevronDown className="h-3 w-3" />
                        ) : (
                          <ChevronsUpDown className="h-3 w-3 opacity-40" />
                        )}
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isLoading ? (
              Array.from({ length: Math.min(pageSize, 8) }).map((_, i) => (
                <TableRow key={i} className="border-border/60">
                  {allColumns.map((_, j) => (
                    <TableCell key={j} className="px-4 py-3">
                      <Skeleton className="h-4 w-full rounded-md" style={{ animationDelay: `${i * 0.05}s` }} />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : table.getRowModel().rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={allColumns.length} className="h-48">
                  <div className="max-md:sticky max-md:left-0 max-md:w-[calc(100vw-4.5rem)] max-md:whitespace-normal">
                    <EmptyState message={emptyMessage} action={emptyAction} />
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              table.getRowModel().rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() && 'selected'}
                  className="border-border/60 hover:bg-muted/30 transition-colors duration-100"
                >
                  {row.getVisibleCells().map((cell) => (
                    <TableCell
                      key={cell.id}
                      className={cn(
                        'py-3 px-4 text-[13px] text-foreground',
                        cell.column.id === 'actions' && cell.column.getIsLastColumn() && 'max-md:sticky max-md:right-0 max-md:bg-card max-md:px-2 max-md:border-l max-md:border-border/60'
                      )}
                    >
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {/* Pagination */}
      {totalPages && totalPages > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div>
            Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total!)} of {total} results
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange?.(page - 1)}
              disabled={page <= 1}
            >
              Previous
            </Button>
            {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
              let p: number;
              if (totalPages <= 5) p = i + 1;
              else if (page <= 3) p = i + 1;
              else if (page >= totalPages - 2) p = totalPages - 4 + i;
              else p = page - 2 + i;
              return (
                <Button
                  key={p}
                  variant={p === page ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => onPageChange?.(p)}
                  className={cn('w-8 pointer-coarse:w-10 p-0', p !== page && 'max-sm:hidden')}
                >
                  {p}
                </Button>
              );
            })}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange?.(page + 1)}
              disabled={page >= totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
