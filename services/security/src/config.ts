/**
 * Dynamically resolve WebAuthn Relying Party origin and ID at request time so
 * Cloudflare Workers (which sync env vars after module import) and multi-env
 * deployments always use the real public origin rather than a frozen 'localhost'.
 */
export function getRpOrigin(): string {
  const raw =
    process.env.MFA_RP_ORIGIN ||
    process.env.PUBLIC_ORIGIN ||
    process.env.BASE_URL ||
    'http://localhost:8080';
  return raw.trim().replace(/\/+$/, '');
}

export function getExpectedOrigins(): string | string[] {
  const raw = process.env.MFA_RP_ORIGIN;
  if (raw && raw.includes(',')) {
    return raw.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean);
  }
  return getRpOrigin();
}

export function getRpId(): string {
  if (process.env.MFA_RP_ID && process.env.MFA_RP_ID.trim()) {
    return process.env.MFA_RP_ID.trim();
  }
  try {
    return new URL(getRpOrigin()).hostname;
  } catch {
    return 'localhost';
  }
}

export const config = {
  port: parseInt(process.env.SECURITY_PORT ?? '3005', 10),
  // WebAuthn / passkeys relying-party settings (resolved dynamically via getters)
  get rpId(): string {
    return getRpId();
  },
  get rpName(): string {
    return process.env.MFA_RP_NAME ?? 'Playsole One';
  },
  get rpOrigin(): string {
    return getRpOrigin();
  },
  backupCodeCount: parseInt(process.env.BACKUP_CODE_COUNT ?? '10', 10),
  // Suspicious-activity thresholds
  newLocationWindowMs: parseInt(process.env.RISK_NEW_LOCATION_WINDOW_MS ?? '7200000', 10), // 2h
  impossibleTravelMinMs: parseInt(process.env.RISK_IMPOSSIBLE_TRAVEL_MS ?? '900000', 10), // 15 min
  // Recovery link TTL
  recoveryTokenTtlMs: parseInt(process.env.RECOVERY_TOKEN_TTL_MS ?? '1800000', 10), // 30 min
};