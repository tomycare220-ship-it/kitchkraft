import type { Address } from '../types';
import { INDIAN_STATES } from './erpRbac';

const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function trimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function getCheckoutDetailsError(customer: Partial<Address> | null | undefined): string | null {
  if (!customer) return 'Please provide your contact and delivery details.';

  const fullName = trimmedString(customer.fullName);
  const email = trimmedString(customer.email);
  const phone = trimmedString(customer.phone);
  const street = trimmedString(customer.street);
  const city = trimmedString(customer.city);
  const state = trimmedString(customer.state);
  const pinCode = trimmedString(customer.pinCode);
  const companyName = trimmedString(customer.companyName);
  const gstin = trimmedString(customer.gstin).toUpperCase();
  const phoneDigits = phone.replace(/\D/g, '');

  if (fullName.length < 2 || fullName.length > 100) {
    return 'Enter a contact name between 2 and 100 characters.';
  }
  if (companyName.length > 150) {
    return 'Company or business name must be 150 characters or fewer.';
  }
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return 'Enter a valid email address.';
  }
  if (!/^\+?[\d\s().-]+$/.test(phone) || phoneDigits.length < 10 || phoneDigits.length > 15) {
    return 'Enter a valid phone number with 10 to 15 digits.';
  }
  if (street.length < 5 || street.length > 200) {
    return 'Enter a complete delivery address between 5 and 200 characters.';
  }
  if (city.length < 2 || city.length > 80) {
    return 'Enter a valid city or town.';
  }
  if (!INDIAN_STATES.some((item) => item.name.toLowerCase() === state.toLowerCase() || item.code === state)) {
    return 'Select a valid Indian state or union territory.';
  }
  if (!/^\d{6}$/.test(pinCode)) {
    return 'Enter a valid 6-digit Indian PIN code.';
  }
  if (gstin && !GSTIN_PATTERN.test(gstin)) {
    return 'Enter a valid 15-character GSTIN or leave the field blank.';
  }

  return null;
}
