/**
 * Fix #10 -- Open Redirect Prevention
 *
 * Validates a `return_to` / `returnTo` URL to ensure it only redirects to
 * same-origin destinations. Accepts:
 *   1. Relative paths that begin with "/" (same-origin by definition).
 *   2. Absolute URLs whose origin matches the configured GATEWAY_URL.
 *
 * Falls back to `fallback` (default "/profile") for any other value.
 */
export function validateReturnTo(raw: string | undefined, fallback = '/profile'): string {
  if (!raw) return fallback;

  // Allow relative paths -- they are always same-origin.
  // Disallow protocol-relative URLs (//evil.com) by requiring the second char != '/'.
  if (raw.startsWith('/') && !raw.startsWith('//')) {
    return raw;
  }

  // Allow absolute URLs only when the origin matches our gateway.
  const allowedOrigin = (process.env.GATEWAY_URL ?? '').replace(/\/$/, '');
  if (allowedOrigin) {
    try {
      const parsed = new URL(raw);
      const allowed = new URL(allowedOrigin);
      if (parsed.origin === allowed.origin) {
        return raw;
      }
    } catch {
      // Malformed URL -- fall through to fallback.
    }
  }

  return fallback;
}

const BLOCKED_REDIRECT_SCHEMES = new Set([
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'blob:',
  'about:',
  'mailto:',
  'tel:',
  'sms:',
  'ftp:',
  'ws:',
  'wss:',
  'intent:',
  'chrome:',
  'edge:',
]);

/**
 * RFC 8252 + OAuth 2.0 strict Redirect URI validator.
 *
 * Allows:
 *  - HTTPS URLs (web apps, iOS Universal Links, Android App Links)
 *  - Loopback HTTP URLs (http://localhost, http://127.0.0.1, http://[::1])
 *  - Custom native app URI schemes (e.g. com.example.app://callback, myapp://auth)
 *    excluding dangerous/reserved schemes (javascript:, data:, file:, intent:, etc.)
 *
 * Rejects fragments (#), embedded credentials, plaintext non-loopback HTTP,
 * and malformed URIs.
 */
export function validateClientRedirectUri(raw: string): { ok: true; uri: string } | { ok: false; reason: string } {
  const uri = raw.trim();
  if (!uri || /\s/.test(uri)) {
    return { ok: false, reason: `Invalid redirect URI: ${raw}` };
  }
  if (uri.includes('#')) {
    return { ok: false, reason: `Redirect URI must not contain a fragment (#): ${uri}` };
  }

  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    return { ok: false, reason: `Invalid redirect URI: ${uri}` };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: `Redirect URI must not contain embedded credentials: ${uri}` };
  }

  const protocol = parsed.protocol.toLowerCase();

  if (protocol === 'https:') {
    if (!parsed.hostname) return { ok: false, reason: `Invalid HTTPS redirect URI: ${uri}` };
    return { ok: true, uri };
  }

  if (protocol === 'http:') {
    const isLoopback =
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]';
    if (!isLoopback) {
      return { ok: false, reason: `Insecure redirect URI ${uri}. Production web URIs must use HTTPS.` };
    }
    return { ok: true, uri };
  }

  if (BLOCKED_REDIRECT_SCHEMES.has(protocol) || !/^[a-z][a-z0-9+.-]*:$/.test(protocol)) {
    return { ok: false, reason: `Disallowed redirect URI scheme: ${uri}` };
  }

  // Custom native mobile scheme (RFC 8252 Section 7.1): require host or non-trivial path
  const hasTarget = Boolean(parsed.hostname) || (parsed.pathname && parsed.pathname !== '/' && parsed.pathname.length > 1);
  if (!hasTarget) {
    return { ok: false, reason: `Custom scheme redirect URI must include a host or path: ${uri}` };
  }

  return { ok: true, uri };
}
