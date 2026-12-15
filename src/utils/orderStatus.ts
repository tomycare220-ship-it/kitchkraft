import { Order, OrderStatus } from '../types';

export const VALID_ORDER_STATUSES: readonly OrderStatus[] = [
  'Pending Payment',
  'Payment Submitted',
  'Payment Under Review',
  'Payment Approved',
  'Payment Rejected',
  'Confirmed',
  'Processing',
  'Dispatched',
  'Delivered',
  'Cancelled',
  'Refunded',
] as const;

export const ADMIN_MANAGEABLE_ORDER_STATUSES: readonly OrderStatus[] = [
  'Confirmed',
  'Processing',
  'Dispatched',
  'Delivered',
  'Cancelled',
  'Refunded',
] as const;

export const FULFILLMENT_PIPELINE_STEPS: readonly OrderStatus[] = [
  'Confirmed',
  'Processing',
  'Dispatched',
  'Delivered',
] as const;

export function isValidOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (VALID_ORDER_STATUSES as readonly string[]).includes(value);
}

export function getNextRecommendedOrderStatus(currentStatus: OrderStatus): OrderStatus | null {
  switch (currentStatus) {
    case 'Pending Payment':
    case 'Payment Submitted':
    case 'Payment Under Review':
    case 'Payment Approved':
      return 'Confirmed';
    case 'Confirmed':
      return 'Processing';
    case 'Processing':
      return 'Dispatched';
    case 'Dispatched':
      return 'Delivered';
    default:
      return null;
  }
}

export function getFulfillmentStepIndex(status: OrderStatus): number {
  switch (status) {
    case 'Confirmed':
      return 0;
    case 'Processing':
      return 1;
    case 'Dispatched':
      return 2;
    case 'Delivered':
      return 3;
    default:
      return -1;
  }
}

export function getOrderStatusBadgeClass(status: OrderStatus): string {
  switch (status) {
    case 'Confirmed':
      return 'bg-sky-100 text-sky-800 border border-sky-200';
    case 'Processing':
      return 'bg-indigo-100 text-indigo-800 border border-indigo-200';
    case 'Dispatched':
      return 'bg-blue-100 text-blue-800 border border-blue-200';
    case 'Delivered':
      return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
    case 'Payment Approved':
      return 'bg-teal-100 text-teal-800 border border-teal-200';
    case 'Payment Submitted':
    case 'Payment Under Review':
    case 'Pending Payment':
      return 'bg-amber-100 text-amber-800 border border-amber-200';
    case 'Payment Rejected':
    case 'Cancelled':
      return 'bg-rose-100 text-rose-800 border border-rose-200';
    case 'Refunded':
      return 'bg-slate-200 text-slate-700 border border-slate-300';
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200';
  }
}

/**
 * Idempotently merges an incoming order into the client's orders array.
 * Updates existing order in place if present, or prepends if new (no duplicates).
 */
export function upsertOrderInList(orders: Order[], incoming: Order): Order[] {
  const idx = orders.findIndex((o) => o.id === incoming.id);
  if (idx === -1) {
    return [incoming, ...orders];
  }
  const next = [...orders];
  next[idx] = incoming;
  return next;
}
