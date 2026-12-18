import { describe, expect, it } from 'vitest';
import { effectiveMinOrder, previewStockStatus } from './stock';

describe('effectiveMinOrder', () => {
  it('uses the stored minimum, else the smallest tier, else 1', () => {
    expect(effectiveMinOrder(40, [100, 50])).toBe(40);
    expect(effectiveMinOrder(null, [100, 50])).toBe(50);
    expect(effectiveMinOrder(NaN, [])).toBe(1);
  });
  it('ignores non-positive/non-integer tier quantities and caps at the line maximum', () => {
    expect(effectiveMinOrder(null, [0, -5, 25, 1.5])).toBe(25);
    expect(effectiveMinOrder(null, [0, -1])).toBe(1);
    expect(effectiveMinOrder(5_000_000, [])).toBe(1_000_000);
    expect(effectiveMinOrder(null, [2_000_000])).toBe(1_000_000);
  });
});

describe('previewStockStatus', () => {
  it('is null when untracked', () => expect(previewStockStatus(false, 0, 5, 100)).toBeNull());
  it('is out when below the minimum order, treating null as 0', () => {
    expect(previewStockStatus(true, null, null, 1)).toBe('out');
    expect(previewStockStatus(true, 99, 5, 100)).toBe('out');
  });
  it('is low at or under the threshold, else in', () => {
    expect(previewStockStatus(true, 100, 100, 100)).toBe('low');
    expect(previewStockStatus(true, 101, 100, 100)).toBe('in');
  });
});
