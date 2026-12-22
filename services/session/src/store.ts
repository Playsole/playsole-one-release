import { randomUUID, createHash } from 'node:crypto';
import { getSupabase, getStateStore, audit, runInBackground, createLogger } from '@playsole-one/shared';

const logger = createLogger('session');

// ── Sessions ──

export interface StoredSession {
  id: string;
  userId: string;
  tenantId: string;
  clientId?: string;
  tokenType: 'bearer' | 'dpop';
  deviceInfo?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  mfaPassed: boolean;
  lastSeenAt?: string;
  expiresAt?: string;
  revokedAt?: string;
  supabaseAccessToken?: string;
  supabaseRefreshToken?: string;
  createdAt: number;
}

export interface SessionCreateInput {
  userId: string;
  tenantId: string;
  supabaseAccessToken?: string;
  supabaseRefreshToken?: string;
  clientId?: string;
  tokenType?: 'bearer' | 'dpop';
  deviceInfo?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  mfaPassed?: boolean;
  expiresAt?: string;
}

function toSession(row: any): StoredSession {
  return {
    id: row.id, userId: row.user_id, tenantId: row.tenant_id,
    clientId: row.client_id ?? undefined,
    tokenType: row.token_type ?? 'bearer',
    deviceInfo: row.device_info ?? undefined,
    ipAddress: row.ip_address ?? undefined,
    userAgent: row.user_agent ?? undefined,
    mfaPassed: row.mfa_passed ?? false,
    lastSeenAt: row.last_seen_at ?? undefined,
    expiresAt: row.expires_at ?? undefined,
    revokedAt: row.revoked_at ?? undefined,
    supabaseAccessToken: row.supabase_access_token ?? undefined,
    supabaseRefreshToken: row.supabase_refresh_token ?? undefined,
    createdAt: new Date(row.created_at).getTime(),
  };
}

const MAX_CONCURRENT_SESSIONS = parseInt(process.env.MAX_CONCURRENT_SESSIONS || '5', 10);
const MAX_CONCURRENT_CLIENT_SESSIONS = parseInt(process.env.MAX_CONCURRENT_CLIENT_SESSIONS || '10', 10);
const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

function sessionActivityMs(s: StoredSession): number {
  return s.lastSeenAt ? new Date(s.lastSeenAt).getTime() : s.createdAt;
}

export async function createSession(input: SessionCreateInput): Promise<StoredSession> {
  const supabase = getSupabase();

  // Deduplicate and enforce concurrent session limits per user (Item 50).
  // Keep Playsole One BFF browser sessions (no clientId) isolated from OAuth
  // client token sessions (clientId set) so OAuth token exchanges for apps
  // like first-party clients can never evict the user's active browser session.
  try {
    const active = await listSessionsByUser(input.userId);

    if (input.clientId) {
      const clientSessions = active.filter((s) => s.clientId === input.clientId);
      if (clientSessions.length >= MAX_CONCURRENT_CLIENT_SESSIONS) {
        const sorted = [...clientSessions].sort((a, b) => sessionActivityMs(a) - sessionActivityMs(b));
        const toEvict = sorted.slice(0, clientSessions.length - MAX_CONCURRENT_CLIENT_SESSIONS + 1);
        for (const s of toEvict) {
          await revokeSession(s.id);
        }
      }
    } else {
      const browserSessions = active.filter((s) => !s.clientId);

      // 1. Deduplicate: if an active browser session with identical user-agent exists for this user,
      // revoke the old session to keep the session list clean and prevent zombie sessions.
      const duplicate = input.userAgent
        ? browserSessions.find((s) => s.userAgent === input.userAgent)
        : undefined;
      if (duplicate) {
        await revokeSession(duplicate.id);
      }

      // 2. Concurrent browser session limit: evict least-recently-active browser sessions when limit reached
      const remaining = browserSessions.filter((s) => s.id !== duplicate?.id);
      if (remaining.length >= MAX_CONCURRENT_SESSIONS) {
        const sorted = [...remaining].sort((a, b) => sessionActivityMs(a) - sessionActivityMs(b));
        const toEvict = sorted.slice(0, remaining.length - MAX_CONCURRENT_SESSIONS + 1);
        for (const s of toEvict) {
          await revokeSession(s.id);
        }
      }
    }
  } catch (err) {
    logger.warn({ err }, 'failed to enforce session limits');
  }

  const id = randomUUID();
  const expiresAt = input.expiresAt ?? new Date(Date.now() + 30 * 86400 * 1000).toISOString();
  const { error } = await supabase.from('sessions').insert({
    id, user_id: input.userId, tenant_id: input.tenantId,
    client_id: input.clientId ?? null,
    token_type: input.tokenType ?? 'bearer',
    device_info: input.deviceInfo ?? {},
    ip_address: input.ipAddress ?? null,
    user_agent: input.userAgent ?? null,
    mfa_passed: input.mfaPassed ?? false,
    expires_at: expiresAt,
    supabase_access_token: input.supabaseAccessToken ?? null,
    supabase_refresh_token: input.supabaseRefreshToken ?? null,
  });
  if (error) throw new Error(`Failed to create session: ${error.message}`);
  return {
    id, userId: input.userId, tenantId: input.tenantId, clientId: input.clientId,
    tokenType: input.tokenType ?? 'bearer', deviceInfo: input.deviceInfo ?? {},
    ipAddress: input.ipAddress, userAgent: input.userAgent,
    mfaPassed: input.mfaPassed ?? false, expiresAt,
    supabaseAccessToken: input.supabaseAccessToken, supabaseRefreshToken: input.supabaseRefreshToken,
    createdAt: Date.now(),
  };
}

export async function getSession(id: string): Promise<StoredSession | undefined> {
  const supabase = getSupabase();
  const { data } = await supabase.from('sessions').select('*').eq('id', id).maybeSingle();
  if (!data) return undefined;
  const session = toSession(data);
  if (session.revokedAt) return undefined;
  const nowMs = Date.now();
  if (session.expiresAt && new Date(session.expiresAt).getTime() <= nowMs) {
    await revokeSession(session.id).catch(() => {});
    return undefined;
  }
  const lastActive = session.lastSeenAt ? new Date(session.lastSeenAt).getTime() : session.createdAt;
  if (nowMs - lastActive > 30 * 86400 * 1000) {
    await revokeSession(session.id).catch(() => {});
    return undefined;
  }
  if (nowMs - lastActive > TOUCH_INTERVAL_MS) {
    runInBackground(touchSession(session.id));
  }
  return session;
}

export async function listSessionsByUser(userId: string): Promise<StoredSession[]> {
  const supabase = getSupabase();
  const { data } = await supabase
    .from('sessions').select('*')
    .eq('user_id', userId)
    .is('revoked_at', null)
    .order('last_seen_at', { ascending: false });

  const nowMs = Date.now();
  const maxSessionAgeMs = 30 * 86400 * 1000; // 30 days maximum active session lifetime

  return (data ?? [])
    .map(toSession)
    .filter((s) => {
      if (s.revokedAt) return false;
      if (s.expiresAt && new Date(s.expiresAt).getTime() <= nowMs) return false;
      const lastActive = s.lastSeenAt ? new Date(s.lastSeenAt).getTime() : s.createdAt;
      if (nowMs - lastActive > maxSessionAgeMs) return false;
      return true;
    });
}

export async function deleteSession(id: string): Promise<boolean> {
  const { data } = await getSupabase().from('sessions').delete().eq('id', id).select().maybeSingle();
  return !!data;
}

/** Soft-revoke a session (keeps the row for device history). */
export async function revokeSession(id: string): Promise<boolean> {
  const { data } = await getSupabase()
    .from('sessions').update({ revoked_at: new Date().toISOString() })
    .eq('id', id)
    .select().maybeSingle();
  return !!data;
}

export async function markSessionMfaPassed(id: string): Promise<StoredSession | undefined> {
  const { data, error } = await getSupabase()
    .from('sessions').update({ mfa_passed: true })
    .eq('id', id)
    .select().maybeSingle();
  if (error) throw new Error(`Failed to mark session MFA passed: ${error.message}`);
  return data ? toSession(data) : undefined;
}

export async function touchSession(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('sessions').update({ last_seen_at: new Date().toISOString() })
    .eq('id', id);
  if (error) logger.warn({ err: error.message }, 'failed to touch session');
}

export async function updateSessionTokens(
  id: string,
  supabaseAccessToken?: string,
  supabaseRefreshToken?: string,
): Promise<StoredSession | undefined> {
  const { data, error } = await getSupabase()
    .from('sessions')
    .update({
      supabase_access_token: supabaseAccessToken ?? null,
      supabase_refresh_token: supabaseRefreshToken ?? null,
    })
    .eq('id', id)
    .select()
    .maybeSingle();
  if (error) throw new Error(`Failed to update session: ${error.message}`);
  return data ? toSession(data) : undefined;
}

// ── Auth Codes ──

export interface StoredAuthCode {
  code: string;
  clientId: string;
  userId: string;
  tenantId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  scope: string;
  state?: string;
  nonce?: string;
  expiresAt: number;
}

export async function createAuthCode(
  clientId: string, userId: string, tenantId: string, redirectUri: string,
  codeChallenge: string, codeChallengeMethod: string,
  scope: string, ttlSec: number, state?: string, nonce?: string,
): Promise<string> {
  const code = randomUUID();
  const expiresAt = new Date(Date.now() + ttlSec * 1000).toISOString();
  const { error } = await getSupabase().from('authorization_codes').insert({
    code, client_id: clientId, user_id: userId, tenant_id: tenantId,
    redirect_uri: redirectUri, code_challenge: codeChallenge,
    code_method: codeChallengeMethod, scopes: [scope], state: state ?? null,
    expires_at: expiresAt,
  });
  if (error) throw new Error(`Failed to create auth code: ${error.message}`);
  if (nonce) {
    await getStateStore().setJsonWithTtl(`auth-nonce:${code}`, { nonce }, ttlSec * 1000).catch(() => {});
  }
  return code;
}

export async function consumeAuthCode(code: string): Promise<StoredAuthCode | null> {
  const supabase = getSupabase();
  const { data } = await supabase
    .from('authorization_codes')
    .delete()
    .eq('code', code)
    .gt('expires_at', new Date().toISOString())
    .select()
    .maybeSingle();
  if (!data) return null;
  let nonce: string | undefined;
  try {
    const stateStore = getStateStore();
    const stored = await stateStore.getJson<{ nonce?: string }>(`auth-nonce:${code}`);
    if (stored?.nonce) {
      nonce = stored.nonce;
      runInBackground(stateStore.del(`auth-nonce:${code}`));
    }
  } catch {
    // Non-blocking
  }
  return {
    code: data.code, clientId: data.client_id, userId: data.user_id, tenantId: data.tenant_id,
    redirectUri: data.redirect_uri, codeChallenge: data.code_challenge,
    codeChallengeMethod: data.code_method, scope: (data.scopes ?? []).join(' '),
    state: data.state ?? undefined,
    ...(nonce ? { nonce } : {}),
    expiresAt: new Date(data.expires_at).getTime(),
  };
}

// ── Refresh Tokens ──

export interface StoredRefreshToken {
  token: string;
  sessionId: string;
  tenantId: string;
  family: string;
  sequence: number;
  expiresAt: number;
}

export async function createRefreshToken(sessionId: string, tenantId: string, family: string, sequence: number, ttlSec: number): Promise<string> {
  const token = randomUUID();
  const expiresAt = new Date(Date.now() + ttlSec * 1000).toISOString();
  const { error } = await getSupabase().from('refresh_tokens').insert({
    token, session_id: sessionId, tenant_id: tenantId,
    family, sequence, expires_at: expiresAt,
  });
  if (error) throw new Error(`Failed to create refresh token: ${error.message}`);
  return token;
}

const USED_REFRESH_TOKEN_TTL_MS = 7 * 86400 * 1000;

export async function consumeRefreshToken(token: string): Promise<StoredRefreshToken | null> {
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const usedKey = `rt:used:${tokenHash}`;
  const stateStore = getStateStore();

  try {
    const supabase = getSupabase();
    const { data } = await supabase
      .from('refresh_tokens')
      .delete()
      .eq('token', token)
      .gt('expires_at', new Date().toISOString())
      .select()
      .maybeSingle();

    if (!data) {
      // Reuse / theft detection: if this token was already consumed earlier,
      // revoke its entire token family and backing session immediately.
      const reused = await stateStore.getJson<{ family: string; sessionId: string; tenantId: string }>(usedKey);
      if (reused) {
        logger.warn({ family: reused.family, sessionId: reused.sessionId }, 'Refresh token reuse detected — revoking family and session');
        await Promise.all([
          revokeRefreshTokensByFamily(reused.family).catch(() => {}),
          revokeSession(reused.sessionId).catch(() => {}),
          stateStore.del(usedKey).catch(() => {}),
          audit({
            eventType: 'oauth.refresh_token_reuse_detected',
            tenantId: reused.tenantId,
            metadata: { family: reused.family, sessionId: reused.sessionId },
          }),
        ]);
      }
      return null;
    }

    // Record consumed token hash so any replay triggers family revocation
    runInBackground(
      stateStore.setJsonWithTtl(
        usedKey,
        { family: data.family, sessionId: data.session_id, tenantId: data.tenant_id },
        USED_REFRESH_TOKEN_TTL_MS,
      ),
    );

    return {
      token: data.token, sessionId: data.session_id, tenantId: data.tenant_id,
      family: data.family, sequence: data.sequence,
      expiresAt: new Date(data.expires_at).getTime(),
    };
  } catch (err) {
    logger.warn({ err }, 'Failed to consume refresh token from database');
    return null;
  }
}

export async function revokeRefreshTokensByFamily(family: string): Promise<void> {
  const { error } = await getSupabase().from('refresh_tokens').delete().eq('family', family);
  if (error) throw new Error(`Failed to revoke refresh tokens: ${error.message}`);
}

export async function revokeRefreshTokensBySession(sessionId: string): Promise<void> {
  const { error } = await getSupabase().from('refresh_tokens').delete().eq('session_id', sessionId);
  if (error) throw new Error(`Failed to revoke refresh tokens for session: ${error.message}`);
}