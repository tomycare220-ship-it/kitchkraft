import type { Order } from '../types';

export type CustomerOrderDeletionFacts = Pick<
  Order,
  | 'orderNumber'
  | 'customer'
  | 'orderStatus'
  | 'paymentStatus'
  | 'deliveryStatus'
  | 'deliveredAt'
  | 'dispatchedAt'
  | 'challanId'
  | 'trackingNumber'
  | 'invoiceId'
  | 'invoiceNumber'
  | 'customerDeletedAt'
>;

export function isCustomerOrderOwner(
  order: Pick<Order, 'customer'>,
  authenticatedEmail: string
): boolean {
  const ownerEmail = String(order.customer?.email || '').trim().toLowerCase();
  const accountEmail = String(authenticatedEmail || '').trim().toLowerCase();
  return Boolean(ownerEmail && accountEmail && ownerEmail === accountEmail);
}

export function getCustomerOrderDeleteBlockReason(
  order: CustomerOrderDeletionFacts
): string | null {
  if (order.customerDeletedAt) {
    return `Order ${order.orderNumber} has already been deleted from your order history.`;
  }

  const status = String(order.orderStatus || '');
  if (
    ['Dispatched', 'Delivered', 'Completed'].includes(status) ||
    order.deliveryStatus === 'Dispatched' ||
    order.deliveryStatus === 'In Transit' ||
    order.deliveryStatus === 'Delivered' ||
    order.deliveryStatus === 'Delivery Confirmed' ||
    !!order.deliveredAt ||
    !!order.dispatchedAt ||
    !!order.challanId ||
    !!order.trackingNumber
  ) {
    return `Order ${order.orderNumber} has already been shipped or completed and cannot be deleted. Please contact our support team for any changes.`;
  }

  if (
    ['Confirmed', 'Processing'].includes(status) ||
    !!order.invoiceId ||
    !!order.invoiceNumber ||
    order.paymentStatus === 'Approved'
  ) {
    return `Order ${order.orderNumber} is already confirmed / invoiced and cannot be deleted. Please contact our support team to cancel it instead.`;
  }

  if (
    status === 'Payment Submitted' ||
    status === 'Payment Under Review' ||
    order.paymentStatus === 'Submitted' ||
    order.paymentStatus === 'Under Review'
  ) {
    return `Order ${order.orderNumber} has a payment under verification and cannot be deleted right now. You can delete it once verification is completed or rejected, or contact support.`;
  }

  return null;
}
