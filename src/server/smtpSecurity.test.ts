import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInquiryCustomerConfirmationEmail,
  extractEmailAddress,
  getSmtpDiagnostics,
  resolveSmtpConfig,
  resolveSmtpFromAddress,
  sanitizeSmtpErrorText,
} from '../server/emailService';

test('Gmail App Password with spaces is accepted (spaces stripped from SMTP_PASS only for Gmail hosts)', () => {
  const prev = { ...process.env };
  try {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'kitchkraftindustries@gmail.com';
    // Google displays App Passwords as "abcd efgh ijkl mnop" — users paste it with spaces.
    process.env.SMTP_PASS = 'abcd efgh ijkl mnop';
    const cfg = resolveSmtpConfig();
    assert.equal(cfg.pass, 'abcdefghijklmnop');
    assert.equal(cfg.pass.length, 16);
    const diag = getSmtpDiagnostics();
    assert.ok(
      !diag.warnings.some((w) => /App Password/i.test(w)),
      `unexpected Gmail App Password warning: ${JSON.stringify(diag.warnings)}`
    );
  } finally {
    for (const k of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
});

test('Gmail host with a non-16-char password gets a clear App Password warning (never the password itself)', () => {
  const prev = { ...process.env };
  try {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_USER = 'kitchkraftindustries@gmail.com';
    process.env.SMTP_PASS = 'myregularspassword';
    const diag = getSmtpDiagnostics();
    assert.ok(diag.warnings.some((w) => /16-character Google App Password/i.test(w)));
    assert.ok(!JSON.stringify(diag).includes('myregularspassword'));
  } finally {
    for (const k of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
});

test('non-Gmail hosts keep the password verbatim (no space stripping)', () => {
  const prev = { ...process.env };
  try {
    process.env.SMTP_HOST = 'smtp.titan.email';
    process.env.SMTP_USER = 'info@kitchkraft.in';
    process.env.SMTP_PASS = 'pass word 123';
    assert.equal(resolveSmtpConfig().pass, 'pass word 123');
  } finally {
    for (const k of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS']) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
});

test('resolveSmtpFromAddress pins the sender to the authenticated mailbox when SMTP_FROM differs', () => {
  const prev = { ...process.env };
  try {
    process.env.SMTP_HOST = 'smtp.gmail.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_SECURE = 'false';
    process.env.SMTP_USER = 'kitchkraftindustries@gmail.com';
    process.env.SMTP_PASS = 'abcdefghijklmnop';
    process.env.SMTP_FROM = 'KitchKraft Industries <info@kitchkraft.in>';
    const from = resolveSmtpFromAddress();
    assert.equal(extractEmailAddress(from), 'kitchkraftindustries@gmail.com');
    assert.ok(from.includes('KitchKraft Industries'));
    // When SMTP_FROM already matches the login mailbox, the operator's display name is kept.
    process.env.SMTP_FROM = 'KitchKraft Sales Desk <kitchkraftindustries@gmail.com>';
    assert.equal(resolveSmtpFromAddress(), 'KitchKraft Sales Desk <kitchkraftindustries@gmail.com>');
  } finally {
    for (const k of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM']) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  }
});

test('sanitizeSmtpErrorText redacts the raw, compact and grouped forms of the SMTP password', () => {
  const pass = 'abcdefghijklmnop';
  const raw = '535 5.7.8 Error: invalid login abcdefghijklmnop / abcd efgh ijkl mnop';
  const safe = sanitizeSmtpErrorText(raw, pass);
  assert.ok(!safe.includes('abcdefghijklmnop'));
  assert.ok(!safe.includes('abcd efgh ijkl mnop'));
  assert.ok(safe.includes('[redacted]'));
  assert.equal(sanitizeSmtpErrorText('no secret here', ''), 'no secret here');
});

test('buildInquiryCustomerConfirmationEmail keeps the branded thank-you copy and details', () => {
  const mail = buildInquiryCustomerConfirmationEmail({
    inquiry: {
      inquiryId: 'lead-1',
      customerName: 'Ravi Kumar',
      phone: '9876543210',
      email: 'ravi@example.com',
      productOrService: 'Six Burner Range',
      quantity: '3',
      message: 'Need commercial kitchen quote',
      submittedAt: '2027-01-01T10:00:00.000Z',
    },
  });
  assert.ok(mail.subject.includes('Thank you for your enquiry'));
  assert.ok(mail.bodyText.includes('Thank you for contacting Kitchkraft. Our team will get back to you shortly.'));
  assert.ok(mail.bodyHtml.includes('Ravi Kumar'));
  assert.ok(mail.bodyText.includes('Six Burner Range'));
});