import assert from 'node:assert/strict';
import test from 'node:test';
import { getCheckoutDetailsError } from './checkoutValidation.ts';

const validCustomer = {
  fullName: 'Aarav Sharma',
  companyName: 'Kitchen Works',
  gstin: '24AAACR1234F1Z8',
  phone: '+91 98765 43210',
  email: 'orders@example.in',
  street: '12 Industrial Estate Road',
  city: 'Patna',
  state: 'Bihar',
  pinCode: '800001',
};

test('checkout details accept valid contact, Indian delivery, and optional GSTIN data', () => {
  assert.equal(getCheckoutDetailsError(validCustomer), null);
});

test('checkout details reject incomplete or malformed contact and delivery data', () => {
  assert.match(getCheckoutDetailsError({ ...validCustomer, email: 'not-an-email' }) || '', /valid email/i);
  assert.match(getCheckoutDetailsError({ ...validCustomer, phone: '12345' }) || '', /phone number/i);
  assert.match(getCheckoutDetailsError({ ...validCustomer, street: 'road' }) || '', /delivery address/i);
  assert.match(getCheckoutDetailsError({ ...validCustomer, state: 'Unknown' }) || '', /state/i);
  assert.match(getCheckoutDetailsError({ ...validCustomer, pinCode: '80000' }) || '', /PIN code/i);
  assert.match(getCheckoutDetailsError({ ...validCustomer, gstin: 'invalid' }) || '', /GSTIN/i);
});
