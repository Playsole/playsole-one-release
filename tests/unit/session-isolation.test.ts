import { describe, it, expect, vi, beforeEach } from 'vitest';

interface Row {
  id: string;
  user_id: string;
  tenant_id: string;
  client_id: string | null;
  token_type: string;
  device_info: Record<string, unknown>;
  ip_address: string | null;
  user_agent: string | null;
  mfa_passed: boolean;
  last_seen_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  supabase_access_token: string | null;
  supabase_refresh_token: string | null;
  created_at: string;
}

const rows: Row[] = [];
let clockMs = Date.now();

function makeSupabaseMock() {
  return {
    from: (table: string) => {
      if (table !== 'sessions') throw new Error(`Unexpected table: ${table}`);
      return {
        insert: async (payload: Partial<Row>) => {
          clockMs += 1000;
          const nowIso = new Date(clockMs).toISOString();
          rows.push({
            id: payload.id!,
            user_id: payload.user_id!,
            tenant_id: payload.tenant_id!,
            client_id: payload.client_id ?? null,
            token_type: payload.token_type ?? 'bearer',
            device_info: payload.device_info ?? {},
            ip_address: payload.ip_address ?? null,
            user_agent: payload.user_agent ?? null,
            mfa_passed: payload.mfa_passed ?? false,
            last_seen_at: nowIso,
            expires_at: payload.expires_at ?? null,
            revoked_at: null,
            supabase_access_token: payload.supabase_access_token ?? null,
            supabase_refresh_token: payload.supabase_refresh_token ?? null,
            created_at: nowIso,
          });
          return { error: null };
        },
        select: () => {
          const filters: Array<(r: Row) => boolean> = [];
          const chain: any = {
            eq: (col: keyof Row, val: any) => {
              filters.push((r) => r[col] === val);
              return chain;
            },
            is: (col: keyof Row, val: any) => {
              filters.push((r) => r[col] === val);
              return chain;
            },
            order: () => chain,
            maybeSingle: async () => {
              const found = rows.find((r) => filters.every((f) => f(r)));
              return { data: found ?? null, error: null };
            },
            then: (resolve: any) => {
              const matched = rows.filter((r) => filters.every((f) => f(r)));
              resolve({ data: matched, error: null });
            },
          };
          return chain;
        },
        update: (patch: Partial<Row>) => ({
          eq: (col: keyof Row, val: any) => ({
            select: () => ({
              maybeSingle: async () => {
                const found = rows.find((r) => r[col] === val);
                if (found) Object.assign(found, patch);
                return { data: found ?? null, error: null };
              },
            }),
            then: (resolve: any) => {
              const found = rows.find((r) => r[col] === val);
              if (found) Object.assign(found, patch);
              resolve({ error: null });
            },
          }),
        }),
      };
    },
  };
}

vi.mock('@playsole-one/shared', () => ({
  getSupabase: () => makeSupabaseMock(),
  getStateStore: () => ({
    setJsonWithTtl: vi.fn().mockResolvedValue(undefined),
    getJson: vi.fn().mockResolvedValue(null),
    del: vi.fn().mockResolvedValue(undefined),
  }),
  audit: vi.fn().mockResolvedValue(undefined),
  runInBackground: (p: Promise<unknown>) => { void p.catch(() => {}); },
  createLogger: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }),
}));

import { createSession, getSession, listSessionsByUser } from '../../services/session/src/store';

describe('Session pool isolation (browser vs OAuth client sessions)', () => {
  beforeEach(() => {
    rows.length = 0;
    clockMs = Date.now();
  });

  it('does not evict the Playsole One browser session when an OAuth client creates many token sessions', async () => {
    const browserSession = await createSession({
      userId: 'user-1',
      tenantId: 'tenant-1',
      userAgent: 'Mozilla/5.0 Chrome/130',
    });

    // Simulate Axybit (first-party client) exchanging auth codes 8 times
    for (let i = 0; i < 8; i++) {
      await createSession({
        userId: 'user-1',
        tenantId: 'tenant-1',
        clientId: 'axybit',
        tokenType: 'bearer',
      });
    }

    const stillActive = await getSession(browserSession.id);
    expect(stillActive).toBeDefined();
    expect(stillActive?.revokedAt).toBeUndefined();
  });

  it('caps OAuth client sessions per client without touching browser sessions or other clients', async () => {
    const browserSession = await createSession({
      userId: 'user-1',
      tenantId: 'tenant-1',
      userAgent: 'Mozilla/5.0 Chrome/130',
    });

    const otherAppSession = await createSession({
      userId: 'user-1',
      tenantId: 'tenant-1',
      clientId: 'playsole-studio',
    });

    const axybitIds: string[] = [];
    for (let i = 0; i < 12; i++) {
      const s = await createSession({
        userId: 'user-1',
        tenantId: 'tenant-1',
        clientId: 'axybit',
      });
      axybitIds.push(s.id);
    }

    // Browser session and other client session remain active
    expect(await getSession(browserSession.id)).toBeDefined();
    expect(await getSession(otherAppSession.id)).toBeDefined();

    // Oldest 2 axybit sessions were evicted (default cap is 10 per client)
    expect(await getSession(axybitIds[0])).toBeUndefined();
    expect(await getSession(axybitIds[1])).toBeUndefined();
    expect(await getSession(axybitIds[2])).toBeDefined();
    expect(await getSession(axybitIds[11])).toBeDefined();
  });

  it('evicts the least-recently-active browser session without revoking OAuth client sessions', async () => {
    const axybitSession = await createSession({
      userId: 'user-1',
      tenantId: 'tenant-1',
      clientId: 'axybit',
    });

    const browserIds: string[] = [];
    for (let i = 0; i < 6; i++) {
      const s = await createSession({
        userId: 'user-1',
        tenantId: 'tenant-1',
        userAgent: `Browser-${i}`,
      });
      browserIds.push(s.id);
    }

    // Browser session #0 evicted (default MAX_CONCURRENT_SESSIONS = 5)
    expect(await getSession(browserIds[0])).toBeUndefined();
    expect(await getSession(browserIds[5])).toBeDefined();

    // OAuth client session untouched
    expect(await getSession(axybitSession.id)).toBeDefined();

    const active = await listSessionsByUser('user-1');
    expect(active.filter((s) => !s.clientId)).toHaveLength(5);
    expect(active.filter((s) => s.clientId === 'axybit')).toHaveLength(1);
  });
});
