/**
 * Shared Invoice Deposit Amount, Rest / Balance Amount, and Payment Status utilities.
 * Used identically across frontend forms, live preview, PDF export, and Express backend persistence.
 */

export type InvoicePaymentStatus = 'Payment Pending' | 'Partially Paid' | 'Fully Paid';

export interface DepositValidationResult {
  valid: boolean;
  value: number;
  error?: string;
}

export interface InvoiceDepositSummary {
  depositAmount: number;
  remainingBalance: number;
  paymentStatus: InvoicePaymentStatus;
}

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatINRCurrency(value: number, showDecimals = true): string {
  const num = Number.isFinite(value) ? value : 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

/**
 * Validates a manually entered Deposit Amount against Total With Tax.
 * - Cannot be negative
 * - Cannot exceed Total With Tax
 * - Supports decimal values (rounded to 2 decimal places)
 */
export function validateDepositAmount(
  rawDeposit: number | string | null | undefined,
  totalWithTax: number
): DepositValidationResult {
  const safeTotal = roundCurrency(Math.max(0, Number(totalWithTax) || 0));

  if (rawDeposit === '' || rawDeposit === null || rawDeposit === undefined) {
    return { valid: true, value: 0 };
  }

  const parsed = typeof rawDeposit === 'number' ? rawDeposit : Number(String(rawDeposit).trim());
  if (!Number.isFinite(parsed)) {
    return {
      valid: false,
      value: 0,
      error: 'Please enter a valid numeric Deposit Amount.',
    };
  }

  const rounded = roundCurrency(parsed);

  if (rounded < 0) {
    return {
      valid: false,
      value: 0,
      error: 'Deposit Amount cannot be negative.',
    };
  }

  if (rounded > safeTotal + 0.0001) {
    return {
      valid: false,
      value: rounded,
      error: `Deposit Amount (₹${formatINRCurrency(rounded)}) cannot exceed Total With Tax (₹${formatINRCurrency(safeTotal)}).`,
    };
  }

  return { valid: true, value: rounded };
}

/**
 * Computes Rest / Balance Amount and automatic Payment Status from Total With Tax and Deposit Amount.
 * Formula: Rest / Balance Amount = Total With Tax - Deposit Amount
 */
export function calculateDepositSummary(
  totalWithTax: number,
  depositAmount: number
): InvoiceDepositSummary {
  const safeTotal = roundCurrency(Math.max(0, Number(totalWithTax) || 0));
  const rawDeposit = Number.isFinite(depositAmount) ? depositAmount : 0;
  const clampedDeposit = roundCurrency(Math.min(safeTotal, Math.max(0, rawDeposit)));
  const remainingBalance = roundCurrency(Math.max(0, safeTotal - clampedDeposit));

  let paymentStatus: InvoicePaymentStatus;
  if (clampedDeposit <= 0) {
    paymentStatus = 'Payment Pending';
  } else if (safeTotal > 0 && remainingBalance <= 0.001) {
    paymentStatus = 'Fully Paid';
  } else {
    paymentStatus = 'Partially Paid';
  }

  return {
    depositAmount: clampedDeposit,
    remainingBalance,
    paymentStatus,
  };
}

/**
 * Resolves deposit fields safely for any invoice object (including legacy records).
 */
export function resolveInvoiceDepositFields(invoice: {
  grandTotal?: number;
  depositAmount?: number;
  deposit_amount?: number;
  remainingBalance?: number;
  remaining_balance?: number;
  paymentStatus?: InvoicePaymentStatus;
  payment_status?: InvoicePaymentStatus;
}): InvoiceDepositSummary {
  const total = Number(invoice.grandTotal) || 0;
  const rawDeposit =
    invoice.depositAmount !== undefined
      ? Number(invoice.depositAmount)
      : invoice.deposit_amount !== undefined
      ? Number(invoice.deposit_amount)
      : 0;
  return calculateDepositSummary(total, Number.isFinite(rawDeposit) ? rawDeposit : 0);
}
