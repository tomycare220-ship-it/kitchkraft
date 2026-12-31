import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_INQUIRY_EMAIL_SETTINGS,
  DEFAULT_INQUIRY_RECIPIENT_EMAIL,
  buildInquiryNotificationEmail,
  buildTestInquiryEmail,
  normalizeInquiryEmailSettings,
  validateAndUpdateInquiryEmailSettings,
  validateRecipientEmail,
} from './inquiryEmail';

test('default inquiry notification recipient is kitchkraftindustries@gmail.com and enabled by default', () => {
  assert.equal(DEFAULT_INQUIRY_RECIPIENT_EMAIL, 'kitchkraftindustries@gmail.com');
  assert.equal(DEFAULT_INQUIRY_EMAIL_SETTINGS.enabled, true);
  assert.equal(DEFAULT_INQUIRY_EMAIL_SETTINGS.recipientEmail, 'kitchkraftindustries@gmail.com');

  const normalized = normalizeInquiryEmailSettings(undefined);
  assert.equal(normalized.enabled, true);
  assert.equal(normalized.recipientEmail, 'kitchkraftindustries@gmail.com');
});

test('validateRecipientEmail enforces valid email addresses and blocks header injection', () => {
  const valid = validateRecipientEmail('  OfficeKitchKraft@Gmail.com  ');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 'officekitchkraft@gmail.com');

  assert.equal(validateRecipientEmail('').valid, false);
  assert.equal(validateRecipientEmail('not-an-email').valid, false);
  assert.equal(validateRecipientEmail('user@domain').valid, false);
  assert.equal(validateRecipientEmail('admin@kitchkraft.in\r\nBcc: evil@example.com').valid, false);
  assert.equal(validateRecipientEmail('admin@kitchkraft.in\nCc: evil@example.com').valid, false);
});

test('validateAndUpdateInquiryEmailSettings updates dynamic recipient and enabled flag cleanly', () => {
  const updated = validateAndUpdateInquiryEmailSettings(
    { recipientEmail: 'salesdesk@kitchkraft.in', enabled: false },
    DEFAULT_INQUIRY_EMAIL_SETTINGS
  );
  assert.equal(updated.valid, true);
  assert.equal(updated.sanitized.recipientEmail, 'salesdesk@kitchkraft.in');
  assert.equal(updated.sanitized.enabled, false);

  const rejected = validateAndUpdateInquiryEmailSettings(
    { recipientEmail: 'bad@@email' },
    updated.sanitized
  );
  assert.equal(rejected.valid, false);
  assert.ok(rejected.errors.length > 0);
});

test('buildInquiryNotificationEmail formats exact subject, includes all fields, and escapes HTML', () => {
  const payload = buildInquiryNotificationEmail({
    inquiry: {
      inquiryId: 'lead-2026-101',
      customerName: 'Rohan <script>alert(1)</script> Verma',
      phone: '+91 98765 43210',
      email: 'rohan@grandhotel.in',
      companyName: 'Grand Heritage Hotel & Suites',
      city: 'Patna',
      subject: 'Turnkey Kitchen Quotation',
      productOrService: 'Commercial Kitchen Ranges & Refrigeration',
      message: 'Need 4-burner range & <b>walk-in chiller</b>.\nCall after 4 PM.',
      submittedAt: '2026-06-15T10:30:00.000Z',
    },
    companyName: 'KitchKraft Industries Pvt. Ltd.',
  });

  assert.equal(
    payload.subject,
    'New Product Enquiry – Kitchkraft – Commercial Kitchen Ranges & Refrigeration'
  );
  assert.equal(payload.replyTo, 'rohan@grandhotel.in');
  assert.ok(payload.bodyText.includes('Quantity: —'), 'quantity row present even when omitted');

  // Verify HTML escaping prevents script/HTML injection
  assert.ok(!payload.bodyHtml.includes('<script>'));
  assert.ok(payload.bodyHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(payload.bodyHtml.includes('&lt;b&gt;walk-in chiller&lt;/b&gt;'));

  // Verify all submitted fields are included
  assert.ok(payload.bodyHtml.includes('lead-2026-101'));
  assert.ok(payload.bodyHtml.includes('+91 98765 43210'));
  assert.ok(payload.bodyHtml.includes('rohan@grandhotel.in'));
  assert.ok(payload.bodyHtml.includes('Grand Heritage Hotel &amp; Suites'));
  assert.ok(payload.bodyHtml.includes('Patna'));
  assert.ok(payload.bodyHtml.includes('Turnkey Kitchen Quotation'));
  assert.ok(payload.bodyHtml.includes('Commercial Kitchen Ranges &amp; Refrigeration'));

  assert.ok(payload.bodyText.includes('Inquiry ID: lead-2026-101'));
  assert.ok(payload.bodyText.includes('Mobile Number: +91 98765 43210'));
  assert.ok(payload.bodyText.includes('Email Address: rohan@grandhotel.in'));
  assert.ok(payload.bodyText.includes('Company / Business Name: Grand Heritage Hotel & Suites'));
  assert.ok(payload.bodyText.includes('Need 4-burner range'));
});

test('buildInquiryNotificationEmail uses the standard subject when no product is given and includes quantity', () => {
  const payload = buildInquiryNotificationEmail({
    inquiry: {
      inquiryId: 'lead-2026-102',
      customerName: 'Sita Devi',
      phone: '9876543210',
      email: 'sita@example.com',
      quantity: '3 units',
      message: 'Need three units.',
      submittedAt: '2026-06-15T10:30:00.000Z',
    },
  });
  assert.equal(payload.subject, 'New Product Enquiry – Kitchkraft');
  assert.ok(payload.bodyText.includes('Quantity: 3 units'));
  assert.ok(payload.bodyHtml.includes('3 units'));

  const withProduct = buildInquiryNotificationEmail({
    inquiry: {
      inquiryId: 'lead-2026-103',
      customerName: 'Sita Devi',
      phone: '9876543210',
      email: 'sita@example.com',
      productOrService: 'Four Burner Range',
      message: 'Price please.',
      submittedAt: '2026-06-15T10:30:00.000Z',
    },
  });
  assert.equal(withProduct.subject, 'New Product Enquiry – Kitchkraft – Four Burner Range');
});

test('buildTestInquiryEmail includes recipient and actor info', () => {
  const testMail = buildTestInquiryEmail({
    recipientEmail: 'officekitchkraft@gmail.com',
    triggeredBy: 'Super Admin',
  });
  assert.equal(testMail.subject, 'TEST EMAIL – KITCHKRAFT INQUIRY NOTIFICATIONS');
  assert.ok(testMail.bodyHtml.includes('officekitchkraft@gmail.com'));
  assert.ok(testMail.bodyText.includes('Super Admin'));
});
