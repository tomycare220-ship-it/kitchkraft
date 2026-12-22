/**
 * SINGLE SOURCE OF TRUTH for payment + delivery status across every dashboard.
 *
 * Root-cause fix: the codebase previously stored four independent, drifted
 * status representations:
 *   1. Order.paymentStatus        ('Unpaid' | 'Submitted' | 'Approved' | 'Rejected' | 'Refunded')
 *   2. Invoice.paymentStatus      ('Payment Pending' | 'Partially Paid' | 'Fully Paid')
 *   3. CentralPaymentTransaction  ('Verification Pending' | 'Paid' | 'Failed' | 'Refunded')
 *   4. Legacy Order.paymentProof.status ('Pending' | 'Approved' | 'Rejected')
 * Confirming a payment only flipped one of them (usually the order), leaving the
 * invoice section, customer payment history and receipts showing Pending.
 *
 * These helpers derive every one of those views from the verified transaction
 * ledger, so all modules display the same, accurate figures in real time.
 */
import type {
  CentralDocumentPaymentStatus,
  CentralPaymentTransaction,
  DeliveryLifecycleStatus,
  Order,
  OrderStatus,
} from '../types';

export const PAYMENT_EPSILON = 0.01;

export interface OrderPaymentFacts {
  orderId: string;
  netPayable: number;
  verifiedPaidAmount: number;
  pendingVerificationAmount: number;
  remainingBalance: number;
  /** Customer-facing payment status label. */
  customerStatus:
  | 'Unpaid'
  | 'Verification Pending'
  | 'Partially Paid'
  | 'Fully Paid'
  | 'Refunded';
  /** Whether the verified ledger fully settles the order. */
  isFullyPaid: boolean;
  /** Label for the Order.paymentStatus enum */
  orderPaymentStatus: Order['paymentStatus'];
  /** Label for the Invoice.paymentStatus enum */
  invoicePaymentStatus: 'Payment Pending' | 'Partially Paid' | 'Fully Paid';
  /** Label for the CentralDocumentPaymentStatus enum */
  documentPaymentStatus: CentralDocumentPaymentStatus;
}

interface TxLike {
  amount?: number;
  refundedAmount?: number;
  paymentStatus?: string;
  verificationStatus?: string;
  mode?: string;
}

function isVerified(tx: TxLike): boolean {
  return tx.paymentStatus === 'Paid' && tx.verificationStatus !== 'Rejected';
}

function isPending(tx: TxLike): boolean {
  return (
    tx.verificationStatus === 'Pending Verification' ||
    tx.paymentStatus === 'Verification Pending' ||
    tx.paymentStatus === 'Payment Submitted'
  );
}

export function sumVerifiedAmount(txs: TxLike[]): number {
  const total = (txs || [])
    .filter(isVerified)
    .reduce((sum, t) => sum + Math.max(0, (t.amount || 0) - (t.refundedAmount || 0)), 0);
  return Math.round(total * 100) / 100;
}

export function sumPendingAmount(txs: TxLike[]): number {
  const total = (txs || [])
    .filter(isPending)
    .reduce((sum, t) => sum + (t.amount || 0), 0);
  return Math.round(total * 100) / 100;
}

/**
 * Derive all payment status representations for an order from its transaction ledger.
 * Falls back gracefully to the order's own legacy flags when no ledger rows exist.
 */
export function deriveOrderPaymentFacts(
  order: Pick<Order, 'id' | 'netPayable' | 'paymentStatus' | 'orderStatus'>,
  transactions: CentralPaymentTransaction[] = []
): OrderPaymentFacts {
  const netPayable = Math.round((Number(order.netPayable) || 0) * 100) / 100;
  const linked = (transactions || []).filter((t) => t.orderId === order.id);

  let verifiedPaidAmount = sumVerifiedAmount(linked);
  let pendingVerificationAmount = sumPendingAmount(linked);

  // Legacy orders approved before the central ledger existed only carry a flag.
  if (verifiedPaidAmount === 0 && order.paymentStatus === 'Approved' && netPayable > 0) {
    verifiedPaidAmount = netPayable;
  }

  if (verifiedPaidAmount > netPayable) verifiedPaidAmount = netPayable;
  const remainingBalance = Math.max(0, Math.round((netPayable - verifiedPaidAmount) * 100) / 100);
  const fullyPaid = netPayable > 0 && remainingBalance <= PAYMENT_EPSILON;
  const refundedOnly =
    !fullyPaid &&
    verifiedPaidAmount === 0 &&
    (order.paymentStatus === 'Refunded' ||
      linked.some((t) => t.paymentStatus === 'Refunded'));

  let customerStatus: OrderPaymentFacts['customerStatus'];
  if (refundedOnly) {
    customerStatus = 'Refunded';
  } else if (fullyPaid) {
    customerStatus = 'Fully Paid';
  } else if (verifiedPaidAmount > PAYMENT_EPSILON) {
    customerStatus = 'Partially Paid';
  } else if (pendingVerificationAmount > PAYMENT_EPSILON) {
    customerStatus = 'Verification Pending';
  } else if (order.paymentStatus === 'Rejected') {
    customerStatus = 'Unpaid';
  } else {
    customerStatus = 'Unpaid';
  }

  const orderPaymentStatus: Order['paymentStatus'] = fullyPaid
    ? 'Approved'
    : refundedOnly
      ? 'Refunded'
      : verifiedPaidAmount > PAYMENT_EPSILON
        ? order.paymentStatus === 'Approved'
          ? 'Approved'
          : order.paymentStatus
        : order.paymentStatus;

  const invoicePaymentStatus: OrderPaymentFacts['invoicePaymentStatus'] = fullyPaid
    ? 'Fully Paid'
    : verifiedPaidAmount > PAYMENT_EPSILON
      ? 'Partially Paid'
      : 'Payment Pending';

  let documentPaymentStatus: CentralDocumentPaymentStatus;
  if (refundedOnly) documentPaymentStatus = 'Refunded';
  else if (fullyPaid) documentPaymentStatus = 'Paid';
  else if (verifiedPaidAmount > PAYMENT_EPSILON) documentPaymentStatus = 'Partially Paid';
  else if (pendingVerificationAmount > PAYMENT_EPSILON) documentPaymentStatus = 'Verification Pending';
  else documentPaymentStatus = 'Unpaid';

  return {
    orderId: order.id,
    netPayable,
    verifiedPaidAmount,
    pendingVerificationAmount,
    remainingBalance,
    customerStatus,
    isFullyPaid: fullyPaid,
    orderPaymentStatus,
    invoicePaymentStatus,
    documentPaymentStatus,
  };
}

export interface DeliveryFacts {
  status: DeliveryLifecycleStatus;
  isDelivered: boolean;
  isDispatched: boolean;
  hasPendingPayment: boolean;
  /** Combined label matching "Delivered + Payment Pending" style requirements. */
  combinedLabel: string;
}

const DELIVERY_ORDER: DeliveryLifecycleStatus[] = [
  'Not Ready',
  'Processing',
  'Ready for Dispatch',
  'Dispatched',
  'In Transit',
  'Delivered',
  'Delivery Confirmed',
];

export function deliveryLifecycleRank(status: DeliveryLifecycleStatus): number {
  return DELIVERY_ORDER.indexOf(status);
}

/**
 * Derive an independent delivery status for an order.
 * Delivery NEVER marks an order as paid, and payment NEVER implies delivery.
 */
export function deriveDeliveryFacts(
  order: Pick<Order, 'orderStatus' | 'deliveryStatus' | 'deliveredAt' | 'dispatchedAt' | 'trackingNumber' | 'paymentStatus'>,
  transactions: CentralPaymentTransaction[] = []
): DeliveryFacts {
  const paymentFacts = deriveOrderPaymentFacts(order as Order, transactions);
  const paymentPendingLabel =
    paymentFacts.customerStatus === 'Partially Paid'
      ? 'Partially Paid'
      : paymentFacts.customerStatus === 'Fully Paid'
        ? 'Fully Paid'
        : paymentFacts.customerStatus === 'Verification Pending'
          ? 'Verification Pending'
          : paymentFacts.customerStatus === 'Refunded'
            ? 'Refunded'
            : 'Payment Pending';

  let status: DeliveryLifecycleStatus;
  if (order.deliveryStatus) {
    status = order.deliveryStatus;
  } else if (order.orderStatus === 'Delivered' || order.deliveredAt) {
    status = 'Delivered';
  } else if (order.orderStatus === 'Dispatched' || order.dispatchedAt) {
    status = 'Dispatched';
  } else if (order.orderStatus === 'Processing') {
    status = 'Processing';
  } else if (order.orderStatus === 'Confirmed' || order.orderStatus === 'Payment Approved') {
    status = 'Processing';
  } else {
    status = 'Not Ready';
  }

  const isDelivered = status === 'Delivered' || status === 'Delivery Confirmed';
  const isDispatched =
    status === 'Dispatched' || status === 'In Transit' || isDelivered;
  const hasPendingPayment = !paymentFacts.isFullyPaid;

  const combinedLabel = isDelivered
    ? `Delivered · ${paymentPendingLabel}`
    : status;

  return { status, isDelivered, isDispatched, hasPendingPayment, combinedLabel };
}

/** Map a delivery status to the closest order status when one is needed. */
export function deliveryStatusToOrderStatus(status: DeliveryLifecycleStatus): OrderStatus | null {
  switch (status) {
    case 'Processing':
      return 'Confirmed';
    case 'Ready for Dispatch':
      return 'Processing';
    case 'Dispatched':
    case 'In Transit':
      return 'Dispatched';
    case 'Delivered':
    case 'Delivery Confirmed':
      return 'Delivered';
    default:
      return null;
  }
}

/**
 * Build the realtime event payload after a payment is verified.
 * Shared by the server so every client applies the exact same state.
 */
export function buildPaymentConfirmedRealtimeOrder(order: Order, transactions: CentralPaymentTransaction[]): Order {
  const facts = deriveOrderPaymentFacts(order, transactions);
  const next: Order = {
    ...order,
    paymentStatus: facts.orderPaymentStatus,
    deliveryStatus: order.deliveryStatus ?? deriveDeliveryFacts(order, transactions).status,
  };
  if (facts.isFullyPaid && ['Pending Payment', 'Payment Submitted', 'Payment Under Review', 'Payment Rejected'].includes(order.orderStatus)) {
    next.orderStatus = 'Confirmed';
    next.confirmedAt = order.confirmedAt || new Date().toISOString();
  }
  return next;
}
