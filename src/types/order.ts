export type OrderStatus =
  | 'placed'
  | 'confirmed'
  | 'artwork_pending'
  | 'artwork_approved'
  | 'printing'
  | 'ready_to_dispatch'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refund_initiated'
  | 'refunded';

export type TurnaroundType = 'standard' | 'express' | 'rush';
export type ArtworkStatus = 'none' | 'sent_for_approval' | 'approved' | 'needs_revision';
export type ProofStatus = 'pending_review' | 'sent' | 'approved' | 'rejected' | 'superseded';

export type ShipmentStatus =
  | 'created'
  | 'picked_up'
  | 'in_transit'
  | 'out_for_delivery'
  | 'delivered'
  | 'rto'
  | 'cancelled';

export type ShipmentSource = 'shiprocket' | 'manual';

export interface OrderItemProof {
  id: number;
  order_item_id: string;
  file_key: string;
  original_filename: string;
  file_url: string;
  status: ProofStatus;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface PresignProofResponse {
  upload_url: string;
  file_key: string;
  proof_id: number;
}

export interface OrderItem {
  id: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  thumbnail_url: string | null;
  category_name: string | null;
  size_label: string | null;
  paper_label: string | null;
  finish_label: string | null;
  sides: string | null;
  turnaround_label: string | null;
  quantity: number;
  pack_size: number;
  unit_label: string;
  price_per_unit: number;
  mrp_per_unit: number | null;
  discount_per_unit: number | null;
  line_savings: number | null;
  turnaround_extra_cost: number;
  total_price: number;
  artwork_status: ArtworkStatus;
  artwork_file_key: string | null;
  artwork_filename: string | null;
  artwork_type: 'file' | 'template' | null;
  template_data: Record<string, string> | null;
  /** Whether this line was eligible for the order's coupon; null on legacy/couponless orders. */
  coupon_eligible?: boolean | null;
}

export interface OrderAddress {
  full_name: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  phone?: string | null;
}

export interface OrderPaymentInfo {
  method: string;
  provider: string;
  transaction_id: string;
  amount: number;
  currency: string;
  status: import('./payment').PaymentStatus;
  paid_at: string | null;
  refund_id: string | null;
  refund_amount: number | null;
  refunded_at: string | null;
  refund_unconfirmed: boolean;
}

export interface OrderShippingInfo {
  courier: string | null;
  tracking_number: string | null;
  tracking_url: string | null;
  estimated_delivery: string | null;
  dispatched_at: string | null;
  delivered_at: string | null;
  // Not yet returned by GET /admin/orders/{id} (AdminOrderShipping omits
  // shipment_status/shipment_source even though the Order model has both —
  // see urgent-printers-backend/app/schemas/order.py). Typed now so
  // OrderShipping.tsx picks them up as soon as the backend adds them;
  // normaliseOrder() defaults both to null until then.
  shipment_status: ShipmentStatus | null;
  shipment_source: ShipmentSource | null;
}

export interface OrderNote {
  id: string;
  order_id: string;
  admin_user_id: string;
  admin_user_name: string;
  content: string;
  created_at: string;
}

export interface OrderStatusHistory {
  status: OrderStatus;
  changed_at: string;
  changed_by_name: string | null;
  note: string | null;
}

export interface Order {
  id: string;
  order_number: string;
  status: OrderStatus;
  customer_id: number | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  customer_whatsapp_opt_in: boolean;
  needs_manual_update: boolean;
  total_amount: number;
  currency: string;
  coupon_code: string | null;
  discount_amount: number;
  subtotal: number;
  refund_unconfirmed: boolean;
  turnaround: string | string[] | null;
  created_at: string;
  updated_at: string;
}

/** Coupon terms frozen at order time (not the live coupon). Money fields arrive as strings. */
export interface CouponSnapshot {
  product_ids: string[];
  category_ids: string[];
  product_names: string[];
  category_names: string[];
  all_items: boolean;
  applies_to_discounted_items: boolean;
  minimum_order_amount: number | null;
  type: 'percentage' | 'fixed' | null;
  value: number | null;
  max_discount: number | null;
  eligible_line_indexes: number[];
  line_count: number | null;
}

export interface OrderWithDetails extends Omit<Order, 'turnaround'> {
  coupon_snapshot: CouponSnapshot | null;
  coupon_applied_to: { eligible: number; total: number } | null;
  customer_name: string;
  /** Full name, else shipping address name, else null. Never "Unknown". Used for SMS greetings. */
  contact_name: string | null;
  customer_email: string;
  customer_phone: string;
  /** User phone, falling back to the shipping address phone. Used for tel:/sms: links. */
  contact_phone: string | null;
  customer_total_orders: number;
  turnaround: string | string[];
  items: OrderItem[];
  payment: OrderPaymentInfo;
  shipping_address: OrderAddress;
  billing_address: OrderAddress;
  shipping: OrderShippingInfo;
  gst_amount: number;
  shipping_cost: number;
  status_history: OrderStatusHistory[];
  notes: OrderNote[];
}

export interface OrdersListResponse {
  items: Order[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface OrderFilters {
  status?: OrderStatus;
  turnaround?: string;
  customer_id?: number;
  needs_manual_update?: boolean;
  date_from?: string;
  date_to?: string;
  search?: string;
  page?: number;
  page_size?: number;
  sort_by?: string;
  sort_dir?: 'asc' | 'desc';
}
