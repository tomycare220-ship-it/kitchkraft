import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DASHBOARD_DESIGN_SETTINGS,
  buildDashboardSectionMeta,
  getDashboardCardPaddingClasses,
  getDashboardGridClasses,
  normalizeDashboardDesignSettings,
  normalizeGroupDisplayTitle,
  validateAndSanitizeDashboardDesignSettings,
} from './dashboardDesign';

const SAMPLE_STATS = {
  pendingEnquiries: 4,
  totalLeads: 12,
  pendingQuotations: 3,
  totalQuotations: 9,
  totalOrders: 15,
  todaySalesInr: 125000,
  totalSalesInr: 1850000,
  pendingInvoices: 2,
  totalInvoices: 18,
  outstandingReceivablesInr: 245000,
  pendingPaymentVerifications: 1,
  totalProducts: 142,
  lowStockProducts: 5,
  totalCategories: 17,
  totalPurchaseOrders: 6,
  totalAuditLogs: 88,
};

test('normalizeGroupDisplayTitle normalizes all 7 official KitchKraft dashboard group headings', () => {
  assert.equal(normalizeGroupDisplayTitle('Sales & Customers'), 'Sales & Customer');
  assert.equal(normalizeGroupDisplayTitle('Billing & Accounting'), 'Billing & Accounting');
  assert.equal(normalizeGroupDisplayTitle('Product & Inventory Management'), 'Product & Inventory Management');
  assert.equal(normalizeGroupDisplayTitle('Website Management'), 'Website Management');
  assert.equal(normalizeGroupDisplayTitle('PAYMENT MANAGEMENT'), 'Payment Management');
  assert.equal(normalizeGroupDisplayTitle('ADMINISTRATION'), 'Administration');
  assert.equal(normalizeGroupDisplayTitle('System Governance'), 'System Governance');
});

test('validateAndSanitizeDashboardDesignSettings validates hex colors and preserves valid options', () => {
  const valid = validateAndSanitizeDashboardDesignSettings({
    enabled: true,
    primaryGreen: '#0A9A58',
    secondaryGreen: '#055E35',
    cardSize: 'large',
    cardSpacing: 'relaxed',
    layoutColumns: '3',
    hover3DEffect: false,
    showIcons: true,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.sanitized.primaryGreen, '#0a9a58');
  assert.equal(valid.sanitized.secondaryGreen, '#055e35');
  assert.equal(valid.sanitized.cardSize, 'large');
  assert.equal(valid.sanitized.layoutColumns, '3');
  assert.equal(valid.sanitized.hover3DEffect, false);

  const invalid = validateAndSanitizeDashboardDesignSettings({
    primaryGreen: 'rgb(0,255,0)',
    secondaryGreen: 'invalid',
  });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.length, 2);
  assert.equal(invalid.sanitized.primaryGreen, DEFAULT_DASHBOARD_DESIGN_SETTINGS.primaryGreen);
});

test('buildDashboardSectionMeta maps live database counts dynamically without hardcoded numbers', () => {
  const sales = buildDashboardSectionMeta('Sales & Customers', 5, SAMPLE_STATS);
  assert.equal(sales.displayTitle, 'Sales & Customer');
  assert.equal(sales.iconKey, 'sales');
  assert.equal(sales.metrics[0].label, 'Pending Enquiries');
  assert.equal(sales.metrics[0].value, '4');
  assert.equal(sales.metrics[0].alert, true);

  const billing = buildDashboardSectionMeta('Billing & Accounting', 8, SAMPLE_STATS);
  assert.equal(billing.metrics[0].label, "Today's Sales");
  assert.equal(billing.metrics[0].value, '₹1.25L');
  assert.equal(billing.metrics[1].value, '2');

  const products = buildDashboardSectionMeta('Product & Inventory Management', 10, SAMPLE_STATS);
  assert.equal(products.metrics[0].value, '142');
  assert.equal(products.metrics[1].value, '5');
  assert.equal(products.metrics[1].alert, true);

  const payments = buildDashboardSectionMeta('PAYMENT MANAGEMENT', 5, SAMPLE_STATS);
  assert.equal(payments.displayTitle, 'Payment Management');
  assert.equal(payments.metrics[0].value, '1');
});

test('grid and card size helper classes reflect Super Admin layout & spacing preferences', () => {
  const grid3 = getDashboardGridClasses({ layoutColumns: '3', cardSpacing: 'tight' });
  assert.ok(grid3.includes('lg:grid-cols-3'));
  assert.ok(grid3.includes('gap-3'));

  const grid4 = getDashboardGridClasses({ layoutColumns: '4', cardSpacing: 'relaxed' });
  assert.ok(grid4.includes('xl:grid-cols-4'));
  assert.ok(grid4.includes('gap-6'));

  assert.ok(getDashboardCardPaddingClasses('compact').includes('p-4'));
  assert.ok(getDashboardCardPaddingClasses('large').includes('p-6'));

  const defaults = normalizeDashboardDesignSettings(undefined);
  assert.equal(defaults.primaryGreen, '#07834b');
  assert.equal(defaults.secondaryGreen, '#045c37');
});
