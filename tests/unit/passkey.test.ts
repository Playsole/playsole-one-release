import { describe, it, expect, afterEach } from 'vitest';
import { getRpId, getRpOrigin, config } from '../../services/security/src/config';
import { loginPage, mfaChallengePage } from '../../gateway/src/views';
import { dashboardPage } from '../../gateway/src/dashboardView';

describe('Passkey / WebAuthn Hardening & Passwordless Sign-In', () => {
  const origEnv = {
    MFA_RP_ID: process.env.MFA_RP_ID,
    MFA_RP_ORIGIN: process.env.MFA_RP_ORIGIN,
    PUBLIC_ORIGIN: process.env.PUBLIC_ORIGIN,
    BASE_URL: process.env.BASE_URL,
  };

  afterEach(() => {
    for (const [k, v] of Object.entries(origEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it('dynamically resolves rpId and rpOrigin from env at request time (Workers-safe)', () => {
    delete process.env.MFA_RP_ID;
    delete process.env.MFA_RP_ORIGIN;
    process.env.PUBLIC_ORIGIN = 'https://one.playsole.xyz/';

    expect(getRpOrigin()).toBe('https://one.playsole.xyz');
    expect(getRpId()).toBe('one.playsole.xyz');
    expect(config.rpOrigin).toBe('https://one.playsole.xyz');
    expect(config.rpId).toBe('one.playsole.xyz');

    process.env.MFA_RP_ID = 'playsole.xyz';
    process.env.MFA_RP_ORIGIN = 'https://auth.playsole.xyz';
    expect(getRpOrigin()).toBe('https://auth.playsole.xyz');
    expect(getRpId()).toBe('playsole.xyz');
  });

  it('renders passwordless Passkey button and Conditional UI on loginPage with valid JS', () => {
    const html = loginPage('/dashboard');
    expect(html).toContain('autocomplete="username webauthn"');
    expect(html).toContain('id="passkeySignInBtn"');
    expect(html).toContain('/api/auth/passkey/options');
    expect(html).toContain('/api/auth/passkey/verify');
    expect(html).toContain('isConditionalMediationAvailable');

    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    expect(scripts.length).toBeGreaterThan(0);
    for (const match of scripts) {
      expect(() => new Function(match[1])).not.toThrow();
    }
  });

  it('checks err.name === NotAllowedError on MFA challenge passkey cancellation', () => {
    const html = mfaChallengePage('pending-123', true, true, false);
    expect(html).toContain("err.name === 'NotAllowedError'");
    expect(html).not.toContain("err.message === 'NotAllowedError'");
  });

  it('sends CSRF header on passkey registration and displays lastUsedAt on Security tab', () => {
    const html = dashboardPage(
      {
        profile: {
          displayName: 'Test User',
          email: 'test@example.com',
          locale: 'en-US',
          emailVerified: true,
        },
        mfaEnabled: true,
        mfaRequired: false,
        methods: [
          {
            type: 'webauthn',
            id: 'cred-1',
            name: 'Chrome on Windows',
            createdAt: '2026-12-20T10:00:00.000Z',
            lastUsedAt: '2026-12-24T09:00:00.000Z',
          },
        ],
        backupCodes: { total: 10, used: 0 },
        sessions: [],
        devices: [],
        grants: [],
      },
      { activeTab: 'security' },
    );

    expect(html).toContain("headers['x-csrf-token'] = csrf");
    expect(html).toContain("err.name === 'NotAllowedError'");
    expect(html).toContain('Chrome on Windows');
    expect(html).toContain('Last used');
  });
});
