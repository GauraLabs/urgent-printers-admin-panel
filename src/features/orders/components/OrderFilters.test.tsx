import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { OrderFilters } from './OrderFilters';

vi.mock('@/components/common/DateRangePicker', () => ({ DateRangePicker: () => null }));

const props = {
  onSearch: vi.fn(), onStatus: vi.fn(), onTurnaround: vi.fn(), onDateRange: vi.fn(),
  onClear: vi.fn(), hasActiveFilters: false,
};

describe('OrderFilters needs-manual-update toggle', () => {
  it('reflects the checked state and reports changes', () => {
    const onNeedsManualUpdate = vi.fn();
    const { rerender } = render(<OrderFilters {...props} needsManualUpdate={false} onNeedsManualUpdate={onNeedsManualUpdate} />);
    const box = screen.getByRole('checkbox', { name: /needs manual update/i });
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    expect(onNeedsManualUpdate).toHaveBeenCalledWith(true);
    rerender(<OrderFilters {...props} needsManualUpdate onNeedsManualUpdate={onNeedsManualUpdate} />);
    expect(screen.getByRole('checkbox', { name: /needs manual update/i })).toBeChecked();
  });
});
