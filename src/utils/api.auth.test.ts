import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from './api';

test('Google session exchange sends the Firebase ID token as a bearer token', async () => {
  const originalFetch = globalThis.fetch;
  let capturedUrl: RequestInfo | URL | undefined;
  let capturedInit: RequestInit | undefined;

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = input;
    capturedInit = init;
    return new Response(
      JSON.stringify({
        success: true,
        user: { id: 'customer-test', name: 'Test Customer', email: 'test@example.com', role: 'customer' },
        token: 'app-session-token',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    const result = await api.loginWithGoogle('firebase-id-token');
    assert.equal(capturedUrl, '/api/auth/google');
    assert.equal(capturedInit?.method, 'POST');
    assert.equal(
      new Headers(capturedInit?.headers).get('Authorization'),
      'Bearer firebase-id-token'
    );
    assert.equal(result.user.id, 'customer-test');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
