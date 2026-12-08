/**
 * Shared HTTP response, CORS, auth, and safe script-serialization helpers.
 * Zero Node-only imports so this runs identically in Cloudflare Workers and Node.js.
 */

export const CORS_HEADERS = Object.freeze({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Max-Age': '86400'
});

const textEncoder = new TextEncoder();

/**
 * Constant-time UTF-8 string comparison that always returns false for empty expected values.
 */
export function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bytesA = textEncoder.encode(a);
  const bytesB = textEncoder.encode(b);
  if (bytesA.length === 0) return false;
  const maxLen = Math.max(bytesA.length, bytesB.length);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bytesA[i] ?? 0) ^ (bytesB[i] ?? 0);
  }
  return diff === 0;
}

/**
 * Extracts a bearer token from an Authorization header value, or returns ''.
 */
export function extractBearerToken(authHeader) {
  if (typeof authHeader !== 'string') return '';
  const match = /^\s*Bearer\s+(.+?)\s*$/i.exec(authHeader);
  return match ? match[1] : '';
}

/**
 * Resolves the requested WebSocket role from `?role=...` (defaults to `'phone'`).
 */
export function resolveWsRole(url) {
  const raw = url?.searchParams?.get('role');
  if (raw === null || raw === undefined || raw.trim() === '') {
    return { ok: true, role: 'phone' };
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'phone' || normalized === 'presenter' || normalized === 'foyer') {
    return { ok: true, role: normalized };
  }
  return { ok: false, error: 'invalid_role' };
}

/**
 * Validates presenter token against `expectedToken`, failing closed if `expectedToken` is empty.
 */
export function authorizePresenter(url, authHeader, expectedToken) {
  const expected = typeof expectedToken === 'string' ? expectedToken.trim() : '';
  if (!expected) {
    return { ok: false, status: 401, error: 'unauthorized' };
  }
  const queryToken = url?.searchParams?.get('token');
  const supplied =
    typeof queryToken === 'string' && queryToken.length > 0
      ? queryToken
      : extractBearerToken(authHeader);

  if (!constantTimeEqual(expected, supplied)) {
    return { ok: false, status: 401, error: 'unauthorized' };
  }
  return { ok: true };
}

/**
 * Safely serializes the Wishlist snapshot array as JavaScript setting `window.__NOEL_STAGE_WISHES`,
 * escaping `<`, `>`, and Unicode line separators so embedded `</script>` cannot break HTML.
 */
export function serializeWishesScript(snapshot) {
  const wishes = Array.isArray(snapshot?.wishes) ? snapshot.wishes : [];
  const safeJson = JSON.stringify(wishes)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return `window.__NOEL_STAGE_WISHES = ${safeJson};\n`;
}

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}

export function jsResponse(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}

export function assetResponse(body, contentType, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });
}

export function optionsResponse() {
  return new Response(null, {
    status: 204,
    headers: { ...CORS_HEADERS }
  });
}
