import { describe, it, expect } from 'vitest';
import request from 'supertest';
import authApp from '../../services/auth/src/index';
import { validateClientRedirectUri } from '../../gateway/src/utils/returnTo';

describe('RFC 8252 Native / Mobile OIDC Compatibility & Security', () => {
  describe('validateClientRedirectUri()', () => {
    it('accepts HTTPS, loopback HTTP, and safe custom mobile schemes', () => {
      const valid = [
        'https://myapp.playsole.xyz/auth/callback',
        'http://localhost:3000/callback',
        'http://127.0.0.1:8080/oauth/callback',
        'http://[::1]:5173/callback',
        'myapp://auth/callback',
        'com.playsole.axybit://oauth/callback',
        'com.playsole.app:/oauth2redirect/callback',
        'exp://127.0.0.1:8081/--/auth',
      ];
      for (const uri of valid) {
        const res = validateClientRedirectUri(uri);
        expect(res.ok, `Expected ${uri} to be valid`).toBe(true);
      }
    });

    it('rejects dangerous schemes, plaintext non-loopback HTTP, fragments, and credentials', () => {
      const invalid = [
        'javascript:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'vbscript:msgbox(1)',
        'file:///etc/passwd',
        'intent://scan/#Intent;scheme=zxing;end',
        'http://evil.example.com/callback',
        'https://user:pass@myapp.com/callback',
        'https://myapp.com/callback#fragment',
        'myapp://auth#token',
        'myapp:',
        '',
        'not a url',
      ];
      for (const uri of invalid) {
        const res = validateClientRedirectUri(uri);
        expect(res.ok, `Expected ${uri} to be rejected`).toBe(false);
      }
    });
  });

  describe('OIDC Discovery metadata for mobile SDKs', () => {
    it('advertises public PKCE auth method (none), end_session_endpoint, offline_access, and nonce', async () => {
      const res = await request(authApp).get('/.well-known/openid-configuration');
      expect(res.status).toBe(200);
      expect(res.body.token_endpoint_auth_methods_supported).toContain('none');
      expect(res.body.token_endpoint_auth_methods_supported).toContain('client_secret_basic');
      expect(res.body.token_endpoint_auth_methods_supported).toContain('client_secret_post');
      expect(res.body.end_session_endpoint).toMatch(/\/sso\/logout$/);
      expect(res.body.scopes_supported).toContain('offline_access');
      expect(res.body.claims_supported).toContain('nonce');
      expect(res.body.code_challenge_methods_supported).toEqual(['S256']);
    });
  });
});
