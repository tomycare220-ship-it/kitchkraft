import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInquiryDedupeKey,
  normalizeInquirySource,
  normalizePhoneNumber,
  validateInquirySubmission,
} from './inquiryValidation.ts';

test('validateInquirySubmission accepts a complete enquiry and normalises fields', () => {
  const res = validateInquirySubmission({
    name: '  Ramesh Kumar  ',
    companyName: 'Hotel Royal',
    email: 'Ramesh@Example.COM',
    phone: '+91 98765 43210',
    city: 'Patna',
    equipmentInterest: 'Commercial Kitchen Ranges',
    message: 'Need a 4-burner range for a 60-cover restaurant.',
    source: 'Product Enquiry',
  });
  assert.equal(res.valid, true);
  assert.equal(res.value?.name, 'Ramesh Kumar');
  assert.equal(res.value?.email, 'ramesh@example.com');
  assert.equal(res.value?.phone, '9876543210');
  assert.equal(res.value?.source, 'Website Inquiry'); // label normalised to the CRM enum
});

test('validateInquirySubmission rejects missing or malformed fields with clear messages', () => {
  const res = validateInquirySubmission({
    name: 'A',
    email: 'not-an-email',
    phone: 'abc',
    message: '',
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => /name/i.test(e)));
  assert.ok(res.errors.some((e) => /email/i.test(e)));
  assert.ok(res.errors.some((e) => /mobile|digit/i.test(e)));
});

test('validateInquirySubmission requires at least name, email and phone', () => {
  const res = validateInquirySubmission({});
  assert.equal(res.valid, false);
  assert.ok(res.errors.length >= 3);
});

test('validateInquirySubmission caps overly long messages', () => {
  const res = validateInquirySubmission({
    name: 'Test User',
    email: 'test@example.com',
    phone: '9999900000',
    message: 'x'.repeat(5000),
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => /long/i.test(e)));
});

test('normalizePhoneNumber accepts Indian local/prefix forms and international numbers', () => {
  assert.deepEqual(normalizePhoneNumber('9876543210'), { valid: true, normalized: '9876543210' });
  assert.deepEqual(normalizePhoneNumber('+91 98765 43210'), { valid: true, normalized: '9876543210' });
  assert.deepEqual(normalizePhoneNumber('09876543210'), { valid: true, normalized: '9876543210' });
  assert.equal(normalizePhoneNumber('12345').valid, false);
  assert.equal(normalizePhoneNumber('call-me-maybe').valid, false);
});

test('normalizeInquirySource maps frontend labels onto the CRM source enum', () => {
  assert.equal(normalizeInquirySource('Product Enquiry'), 'Website Inquiry');
  assert.equal(normalizeInquirySource('Industrial Machinery Enquiry'), 'Website Inquiry');
  assert.equal(normalizeInquirySource('Custom Fabrication Enquiry'), 'Custom Fabrication Enquiry');
  assert.equal(normalizeInquirySource('3D Showroom Enquiry'), '3D Showroom Enquiry');
  assert.equal(normalizeInquirySource('something-made-up'), 'Website Inquiry');
});

test('buildInquiryDedupeKey is stable for whitespace/case differences', () => {
  const k1 = buildInquiryDedupeKey({
    email: 'Buyer@Example.com ',
    phone: '+91 98765 43210',
    message: 'Need  3 burner range\n',
  });
  const k2 = buildInquiryDedupeKey({
    email: 'buyer@example.com',
    phone: '9876543210',
    message: 'need 3 burner range',
  });
  assert.equal(k1, k2);

  const k3 = buildInquiryDedupeKey({
    email: 'buyer@example.com',
    phone: '9876543210',
    message: 'need 4 burner range',
  });
  assert.notEqual(k1, k3);
});
