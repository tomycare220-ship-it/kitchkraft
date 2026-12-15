import test from 'node:test';
import assert from 'node:assert/strict';
import { formatConsoleErrorArgs, isGmpQuotaErrorArgs } from './gmpErrorFilter';

test('isGmpQuotaErrorArgs detects genuine Google Maps Platform error codes', () => {
  assert.equal(
    isGmpQuotaErrorArgs(['Google Maps JavaScript API error: OverQuotaMapError']),
    true
  );
  assert.equal(
    isGmpQuotaErrorArgs(['BillingNotEnabledMapError https://developers.google.com/maps/documentation']),
    true
  );
  assert.equal(
    isGmpQuotaErrorArgs(['RefererNotAllowedMapError']),
    true
  );
  assert.equal(
    isGmpQuotaErrorArgs([
      'Geocoder failed via maps.googleapis.com/maps/api/geocode/json:',
      'OVER_QUERY_LIMIT',
    ]),
    true
  );
  assert.equal(
    isGmpQuotaErrorArgs([
      new Error('google.maps PlacesService returned REQUEST_DENIED for key'),
    ]),
    true
  );
});

test('isGmpQuotaErrorArgs rejects false-positive non-GMP errors', () => {
  assert.equal(
    isGmpQuotaErrorArgs(['API /api/profile/me failed: REQUEST_DENIED']),
    false
  );
  assert.equal(
    isGmpQuotaErrorArgs(['Payment gateway returned OVER_QUERY_LIMIT — please retry']),
    false
  );
  assert.equal(
    isGmpQuotaErrorArgs(['IndexedDB QuotaExceeded while caching catalog']),
    false
  );
  assert.equal(
    isGmpQuotaErrorArgs([new TypeError('Cannot read properties of undefined (reading "success")')]),
    false
  );
  assert.equal(
    isGmpQuotaErrorArgs([{ code: 'REQUEST_DENIED', source: 'razorpay' }]),
    false
  );
  assert.equal(isGmpQuotaErrorArgs([]), false);
});

test('formatConsoleErrorArgs serializes strings, Errors, and objects safely', () => {
  const err = new Error('Sample failure');
  const out = formatConsoleErrorArgs(['Prefix', err, { status: 403 }]);
  assert.equal(out.includes('Prefix'), true);
  assert.equal(out.includes('Sample failure'), true);
  assert.equal(out.includes('"status":403'), true);
});
