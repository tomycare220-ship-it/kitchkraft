import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDepositSummary,
  formatINRCurrency,
  resolveInvoiceDepositFields,
  validateDepositAmount,
} from './invoiceDeposit';

test('calculates Rest / Balance Amount accurately for standard ₹99,710 invoice with ₹60,000 deposit', () => {
  const summary = calculateDepositSummary(99710, 60000);
  assert.equal(summary.depositAmount, 60000);
  assert.equal(summary.remainingBalance, 39710);
  assert.equal(summary.paymentStatus, 'Partially Paid');
});

test('calculates Payment Pending when Deposit Amount is zero', () => {
  const summary = calculateDepositSummary(99710, 0);
  assert.equal(summary.depositAmount, 0);
  assert.equal(summary.remainingBalance, 99710);
  assert.equal(summary.paymentStatus, 'Payment Pending');
});

test('calculates Fully Paid when Deposit Amount equals Total With Tax', () => {
  const summary = calculateDepositSummary(99710, 99710);
  assert.equal(summary.depositAmount, 99710);
  assert.equal(summary.remainingBalance, 0);
  assert.equal(summary.paymentStatus, 'Fully Paid');
});

test('supports decimal values accurately without floating point drift', () => {
  const validation = validateDepositAmount('60000.35', 99710.85);
  assert.equal(validation.valid, true);
  assert.equal(validation.value, 60000.35);

  const summary = calculateDepositSummary(99710.85, validation.value);
  assert.equal(summary.remainingBalance, 39710.5);
  assert.equal(summary.paymentStatus, 'Partially Paid');
  assert.equal(formatINRCurrency(summary.remainingBalance), '39,710.50');
});

test('rejects negative deposit amounts, amounts exceeding Total With Tax, and non-numeric inputs', () => {
  const neg = validateDepositAmount(-100, 99710);
  assert.equal(neg.valid, false);
  assert.match(neg.error || '', /negative/i);

  const over = validateDepositAmount(100000, 99710);
  assert.equal(over.valid, false);
  assert.match(over.error || '', /exceed Total With Tax/i);

  const badStr = validateDepositAmount('abc', 99710);
  assert.equal(badStr.valid, false);

  const empty = validateDepositAmount('', 99710);
  assert.equal(empty.valid, true);
  assert.equal(empty.value, 0);
});

test('resolves legacy invoices and snake_case DB aliases safely', () => {
  const legacy = resolveInvoiceDepositFields({ grandTotal: 70978 });
  assert.equal(legacy.depositAmount, 0);
  assert.equal(legacy.remainingBalance, 70978);
  assert.equal(legacy.paymentStatus, 'Payment Pending');

  const snakeCase = resolveInvoiceDepositFields({ grandTotal: 99710, deposit_amount: 45000 });
  assert.equal(snakeCase.depositAmount, 45000);
  assert.equal(snakeCase.remainingBalance, 54710);
  assert.equal(snakeCase.paymentStatus, 'Partially Paid');
});
