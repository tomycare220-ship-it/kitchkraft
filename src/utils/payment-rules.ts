/**
 * Payment Verification and Order State Machine Rules
 */

export type OrderStatus =
  | 'Pending Payment'
  | 'Payment Submitted'
  | 'Payment Under Review'
  | 'Payment Approved'
  | 'Payment Rejected'
  | 'Confirmed'
  | 'Processing'
  | 'Dispatched'
  | 'Delivered'
  | 'Cancelled'
  | 'Refunded';

export type PaymentStatus =
  | 'Unpaid'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Refunded';

export interface PaymentVerificationInput {
  currentOrderStatus: OrderStatus;
  currentPaymentStatus: PaymentStatus;
  action: 'approve' | 'reject';
  adminNotes?: string;
  adminId: string;
  adminName: string;
  orderTotal: number;
  submittedAmount: number;
}

export interface PaymentVerificationResult {
  success: boolean;
  newOrderStatus: OrderStatus;
  newPaymentStatus: PaymentStatus;
  error?: string;
  auditMessage: string;
}

/**
 * Validates whether a payment can be transitioned and computes new statuses.
 * Enforces strict idempotent transitions and ensures orders are not falsely approved.
 */
export function processPaymentVerification(input: PaymentVerificationInput): PaymentVerificationResult {
  const { currentPaymentStatus, action, adminName, adminNotes, orderTotal, submittedAmount } = input;

  if (currentPaymentStatus === 'Approved') {
    return {
      success: false,
      newOrderStatus: input.currentOrderStatus,
      newPaymentStatus: currentPaymentStatus,
      error: 'Payment has already been approved and cannot be re-approved or modified.',
      auditMessage: `Duplicate approval attempt blocked for admin ${adminName}.`,
    };
  }

  if (action === 'approve') {
    // If submitted amount is strictly less than order total, record warning or block if difference is high
    const amountDifference = orderTotal - submittedAmount;
    if (amountDifference > 5) {
      return {
        success: false,
        newOrderStatus: input.currentOrderStatus,
        newPaymentStatus: currentPaymentStatus,
        error: `Submitted amount (₹${submittedAmount}) is less than order total (₹${orderTotal}). Full payment is required for automated approval.`,
        auditMessage: `Approval blocked due to short payment: ₹${submittedAmount} vs ₹${orderTotal}.`,
      };
    }

    return {
      success: true,
      newOrderStatus: 'Processing',
      newPaymentStatus: 'Approved',
      auditMessage: `Payment of ₹${submittedAmount} verified and approved by ${adminName}. ${adminNotes ? `Notes: ${adminNotes}` : ''}`.trim(),
    };
  } else if (action === 'reject') {
    const reason = adminNotes?.trim() || 'Payment proof or UTR could not be verified with the bank account.';
    return {
      success: true,
      newOrderStatus: 'Payment Rejected',
      newPaymentStatus: 'Rejected',
      auditMessage: `Payment rejected by ${adminName}. Reason: ${reason}`,
    };
  }

  return {
    success: false,
    newOrderStatus: input.currentOrderStatus,
    newPaymentStatus: currentPaymentStatus,
    error: 'Invalid action provided.',
    auditMessage: 'Unknown action.',
  };
}

/**
 * Validate UTR or Transaction reference string
 * Indian bank and UPI references commonly use 8 to 30 alphanumeric characters.
 */
export function isValidUTR(utr: string): boolean {
  if (!utr) return false;
  const clean = utr.trim();
  return /^[A-Za-z0-9]{8,30}$/.test(clean);
}

export function isValidPaymentDate(value: string, now = new Date()): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || month < 1 || month > 12 || day < 1 || day > 31) return false;

  const selectedDate = new Date(Date.UTC(year, month - 1, day));
  if (
    selectedDate.getUTCFullYear() !== year ||
    selectedDate.getUTCMonth() !== month - 1 ||
    selectedDate.getUTCDate() !== day
  ) {
    return false;
  }

  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return value.trim() <= today;
}
