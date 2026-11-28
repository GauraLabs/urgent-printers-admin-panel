import { beforeEach, describe, expect, it, vi } from 'vitest';

const get = vi.hoisted(() => vi.fn());
vi.mock('./client', () => ({ get, post: vi.fn(), patch: vi.fn() }));

import { getOrders, normaliseListOrder, normaliseOrder } from './orders';

beforeEach(() => get.mockReset());

describe('list mapper', () => {
  it('maps the new contact fields', () => {
    const o = normaliseListOrder({
      id: 1, order_number: 'UP-1', status: 'placed', customer_phone: '+911', customer_whatsapp_opt_in: true,
      needs_manual_update: true, created_at: 'x',
    });
    expect(o).toMatchObject({ customer_phone: '+911', customer_whatsapp_opt_in: true, needs_manual_update: true });
  });

  it('defaults safely when fields are missing', () => {
    const o = normaliseListOrder({ id: 1, order_number: 'UP-1', status: 'placed', created_at: 'x' });
    expect(o).toMatchObject({ customer_phone: null, customer_whatsapp_opt_in: false, needs_manual_update: false });
  });
});

describe('detail mapper', () => {
  it('maps contact_phone and flags, normalising blank phone to null', () => {
    const d = normaliseOrder({ id: 2, order_number: 'UP-2', status: 'printing', contact_phone: '+912', customer_whatsapp_opt_in: true, needs_manual_update: true });
    expect(d).toMatchObject({ contact_phone: '+912', customer_whatsapp_opt_in: true, needs_manual_update: true });
    expect(normaliseOrder({ id: 2, contact_phone: '' }).contact_phone).toBeNull();
    expect(normaliseOrder({ id: 2 })).toMatchObject({ contact_phone: null, needs_manual_update: false });
  });
});

describe('detail mapper contact_name', () => {
  it('maps contact_name and normalises blank or missing to null', () => {
    expect(normaliseOrder({ id: 2, customer_name: 'Unknown', contact_name: 'Asha Rao' }).contact_name).toBe('Asha Rao');
    expect(normaliseOrder({ id: 2, contact_name: '  ' }).contact_name).toBeNull();
    expect(normaliseOrder({ id: 2, contact_name: null }).contact_name).toBeNull();
    expect(normaliseOrder({ id: 2 }).contact_name).toBeNull();
  });
});

describe('getOrders needs_manual_update param', () => {
  const empty = { items: [], total: 0, page: 1, page_size: 20, total_pages: 0 };

  it('sends needs_manual_update=true when set', async () => {
    get.mockResolvedValue(empty);
    await getOrders({ needs_manual_update: true });
    expect(get).toHaveBeenCalledWith('/admin/orders', expect.objectContaining({ needs_manual_update: 'true' }));
  });

  it('omits the param when false or unset', async () => {
    get.mockResolvedValue(empty);
    await getOrders({ needs_manual_update: false });
    await getOrders({});
    for (const call of get.mock.calls) expect(call[1]).not.toHaveProperty('needs_manual_update');
  });
});
