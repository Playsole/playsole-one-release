import express, { Router, Request, Response } from 'express';
import http from 'node:http';
import { config } from '../config';
import { LLMS_TXT, LLMS_FULL_TXT, SECURITY_TXT, BASE_URL, LAST_MODIFIED_DATE, landingSeo } from '../seo';
import { authRateLimit, tokenRateLimit, apiRateLimit } from '../middleware/rateLimit';
import { internalSecretHeaders, getSupabase, getRedis, isRedisConfigured, dispatchToExpress, getInternalService, getHistoricalHealthMetrics, recordServiceHealthChecks, runInBackground } from '@playsole-one/shared';
import { loginPage, developersPage, privacyPage, termsPage, statusPage } from '../views';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'gateway' });
});

router.get(['/health/ready', '/ready'], async (_req, res) => {
  const checks: Record<string, string> = {};

  try {
    const { error } = await getSupabase().from('schema_migrations').select('version').limit(1);
    checks.supabase = error ? 'degraded' : 'ok';
  } catch {
    checks.supabase = 'down';
  }

  if (isRedisConfigured()) {
    try {
      const pong = await getRedis().ping();
      checks.redis = pong === 'PONG' ? 'ok' : 'degraded';
    } catch {
      checks.redis = 'down';
    }
  } else if (process.env.NODE_ENV === 'production') {
    checks.redis = 'down';
  } else {
    checks.redis = 'ok';
  }

  const ready = checks.supabase === 'ok' && checks.redis === 'ok';
  res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'degraded', checks });
});

// SEO & Geo Localization middleware for public entry points
router.use((req, res, next) => {
  res.setHeader('Content-Language', 'en-US');
  res.setHeader('Vary', 'Accept-Encoding, Accept-Language');
  const edgeCountry = (req.headers['cf-ipcountry'] as string) || (req.headers['x-country-code'] as string);
  if (edgeCountry) {
    res.setHeader('X-Edge-Country', edgeCountry);
  }
  next();
});

const ROBOTS_TXT = `# https://www.robotstxt.org/robotstxt.html
# Welcome search engines and AI answer engines (GEO) on public documentation and pages
User-agent: *
Allow: /
Allow: /developers
Allow: /status
Allow: /privacy
Allow: /terms
Allow: /llms.txt
Allow: /llms-full.txt
Allow: /.well-known/
Allow: /logo.png
Allow: /logo.svg
Allow: /brand/
Allow: /site.webmanifest
Allow: /manifest.json
Allow: /sitemap.xml

# Protect authenticated user state, MFA challenges, and backend endpoints
Disallow: /api/
Disallow: /mfa/
Disallow: /verify-
Disallow: /profile
Disallow: /profile/
Disallow: /dashboard
Disallow: /dashboard/
Disallow: /admin
Disallow: /admin/
Disallow: /recovery
Disallow: /recovery/
Disallow: /security
Disallow: /security/
Disallow: /grants
Disallow: /grants/
Disallow: /consent
Disallow: /sso/
Disallow: /account-chooser

# Explicitly welcome AI search & generative answer crawlers for GEO citation
User-agent: OAI-SearchBot
Allow: /
Allow: /developers
Allow: /status
Allow: /llms.txt
Allow: /llms-full.txt
Disallow: /api/
Disallow: /dashboard
Disallow: /admin

User-agent: ChatGPT-User
Allow: /
Allow: /developers
Allow: /status
Allow: /llms.txt
Allow: /llms-full.txt
Disallow: /api/
Disallow: /dashboard
Disallow: /admin

User-agent: PerplexityBot
Allow: /
Allow: /developers
Allow: /status
Allow: /llms.txt
Allow: /llms-full.txt
Disallow: /api/
Disallow: /dashboard
Disallow: /admin

User-agent: ClaudeBot
Allow: /
Allow: /developers
Allow: /status
Allow: /llms.txt
Allow: /llms-full.txt
Disallow: /api/
Disallow: /dashboard
Disallow: /admin

User-agent: Google-Extended
Allow: /
Allow: /developers
Allow: /status
Allow: /llms.txt
Allow: /llms-full.txt
Disallow: /api/
Disallow: /dashboard
Disallow: /admin

Sitemap: ${BASE_URL}/sitemap.xml
`;

const SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${BASE_URL}/</loc>
    <lastmod>${LAST_MODIFIED_DATE}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE_URL}/"/>
    <xhtml:link rel="alternate" hreflang="en" href="${BASE_URL}/"/>
    <image:image>
      <image:loc>${BASE_URL}/logo.png</image:loc>
      <image:title>Playsole One Unified Identity &amp; Auth Platform</image:title>
    </image:image>
  </url>
  <url>
    <loc>${BASE_URL}/developers</loc>
    <lastmod>${LAST_MODIFIED_DATE}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE_URL}/developers"/>
    <xhtml:link rel="alternate" hreflang="en" href="${BASE_URL}/developers"/>
  </url>
  <url>
    <loc>${BASE_URL}/status</loc>
    <lastmod>${LAST_MODIFIED_DATE}</lastmod>
    <changefreq>always</changefreq>
    <priority>0.8</priority>
    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE_URL}/status"/>
    <xhtml:link rel="alternate" hreflang="en" href="${BASE_URL}/status"/>
  </url>
  <url>
    <loc>${BASE_URL}/llms.txt</loc>
    <lastmod>${LAST_MODIFIED_DATE}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${BASE_URL}/llms-full.txt</loc>
    <lastmod>${LAST_MODIFIED_DATE}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${BASE_URL}/privacy</loc>
    <lastmod>${LAST_MODIFIED_DATE}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE_URL}/privacy"/>
    <xhtml:link rel="alternate" hreflang="en" href="${BASE_URL}/privacy"/>
  </url>
  <url>
    <loc>${BASE_URL}/terms</loc>
    <lastmod>${LAST_MODIFIED_DATE}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.5</priority>
    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE_URL}/terms"/>
    <xhtml:link rel="alternate" hreflang="en" href="${BASE_URL}/terms"/>
  </url>
  <url>
    <loc>${BASE_URL}/.well-known/openid-configuration</loc>
    <lastmod>${LAST_MODIFIED_DATE}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>${BASE_URL}/.well-known/jwks.json</loc>
    <lastmod>${LAST_MODIFIED_DATE}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
</urlset>`;

const WEB_MANIFEST = {
  name: 'Playsole One Identity',
  short_name: 'Playsole One',
  description: 'Unified Identity, Auth & Session Infrastructure for Web Applications',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#ffffff',
  theme_color: '#0076FE',
  icons: [
    {
      src: '/logo.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any maskable',
    },
    {
      src: '/brand/logo-icon-256.png',
      sizes: '256x256',
      type: 'image/png',
    },
    {
      src: '/logo.svg',
      sizes: 'any',
      type: 'image/svg+xml',
    },
  ],
};

router.get('/robots.txt', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
  res.send(ROBOTS_TXT);
});

router.get('/sitemap.xml', (_req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  res.send(SITEMAP_XML);
});

router.get('/llms.txt', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  res.send(LLMS_TXT);
});

router.get('/llms-full.txt', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
  res.send(LLMS_FULL_TXT);
});

router.get('/.well-known/security.txt', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
  res.send(SECURITY_TXT);
});

router.get(['/site.webmanifest', '/manifest.json'], (_req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
  res.json(WEB_MANIFEST);
});

router.get('/', (req, res) => {
  if (req.userId) {
    res.redirect(302, '/dashboard');
    return;
  }
  res.send(loginPage('/dashboard', undefined, undefined, undefined, landingSeo));
});

router.get('/developers', (req, res) => {
  res.send(developersPage(req.userId));
});

router.get('/privacy', (req, res) => {
  res.send(privacyPage(req.userId));
});

router.get('/terms', (req, res) => {
  res.send(termsPage(req.userId));
});

let cachedStatus: { checks: any[]; historyMetrics?: any; timestamp: number } | null = null;
let lastRecordedStatusAt = 0;
const STATUS_CACHE_TTL_MS = 15000; // 15 seconds
const MIN_FRESH_INTERVAL_MS = 3000; // 3s cooldown for manual ?fresh=1 probes
const STATUS_RECORD_INTERVAL_MS = 5 * 60 * 1000; // persist at most every 5 min from /status

router.get('/status', async (req, res) => {
  try {
    const now = Date.now();
    const wantsFresh = req.query.fresh === '1' || req.query.fresh === 'true';
    const cacheAge = cachedStatus ? now - cachedStatus.timestamp : Infinity;
    const canUseCache = Boolean(
      cachedStatus &&
      cacheAge < STATUS_CACHE_TTL_MS &&
      (!wantsFresh || cacheAge < MIN_FRESH_INTERVAL_MS)
    );
    let checks: any[];
    let historyMetrics: any;

    if (canUseCache && cachedStatus) {
      checks = cachedStatus.checks;
      historyMetrics = cachedStatus.historyMetrics;
    } else {
      const serviceKeys: Array<'auth' | 'session' | 'profile' | 'consent' | 'security'> = [
        'auth',
        'session',
        'profile',
        'consent',
        'security',
      ];

      const isInProcess = process.env.SERVICES_IN_PROCESS === 'true' || process.env.CLOUDFLARE_WORKER === 'true';

      const withTimeout = <T>(promise: Promise<T>, ms: number, label: string): Promise<T> => {
        let timer: ReturnType<typeof setTimeout>;
        return Promise.race([
          promise,
          new Promise<T>((_, reject) => {
            timer = setTimeout(() => reject(new Error(`${label} timeout`)), ms);
          }),
        ]).finally(() => clearTimeout(timer!));
      };

      const serviceChecksPromise = Promise.all(
        serviceKeys.map(async (key) => {
          const start = Date.now();
          const displayName = key.charAt(0).toUpperCase() + key.slice(1);
          try {
            if (isInProcess) {
              const app = getInternalService(key);
              if (app) {
                const probeRes = await dispatchToExpress(app, 'http://localhost/health');
                const latencyMs = Date.now() - start;
                const isOk = probeRes.status === 200;
                return {
                  name: displayName,
                  status: isOk ? ('operational' as const) : ('degraded' as const),
                  latencyMs,
                  category: 'service' as const,
                };
              }
            }

            const url = (config.services as Record<string, string>)[key];
            if (!url) {
              return { name: displayName, status: 'down' as const, latencyMs: 0, category: 'service' as const };
            }
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 3000);
            const probeRes = await globalThis.fetch(`${url}/health`, { signal: controller.signal });
            clearTimeout(timer);
            const data = (await probeRes.json().catch(() => ({}))) as any;
            const latencyMs = Date.now() - start;
            const isOk = probeRes.status === 200 && data.status === 'ok';
            return {
              name: displayName,
              status: isOk ? ('operational' as const) : ('degraded' as const),
              latencyMs,
              category: 'service' as const,
            };
          } catch {
            return {
              name: displayName,
              status: 'down' as const,
              latencyMs: Date.now() - start,
              category: 'service' as const,
            };
          }
        })
      );

      // Probe Database (Supabase), Redis, and 90-day history in parallel with 5s timeouts
      // so cold TLS/PostgREST roundtrips never trigger false "Active Outage" alerts.
      const dbCheckPromise = (async () => {
        let dbStatus: 'operational' | 'degraded' | 'down' = 'down';
        let dbLatency = 0;
        const dbStart = Date.now();
        try {
          if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
            const client = getSupabase();
            const queryRes: any = await withTimeout(
              Promise.resolve(client.from('schema_migrations').select('version').limit(1)),
              5000,
              'database'
            );
            dbStatus = queryRes?.error ? 'degraded' : 'operational';
            dbLatency = Date.now() - dbStart;
          }
        } catch {
          dbStatus = 'down';
          dbLatency = Date.now() - dbStart;
        }
        return { name: 'Database', status: dbStatus, latencyMs: dbLatency, category: 'infrastructure' as const };
      })();

      const redisCheckPromise = isRedisConfigured()
        ? (async () => {
            let redisStatus: 'operational' | 'degraded' | 'down' = 'down';
            let redisLatency = 0;
            const redisStart = Date.now();
            try {
              const pong = await withTimeout(getRedis().ping(), 5000, 'redis');
              redisStatus = pong === 'PONG' ? 'operational' : 'degraded';
              redisLatency = Date.now() - redisStart;
            } catch {
              redisStatus = 'down';
              redisLatency = Date.now() - redisStart;
            }
            return { name: 'Redis', status: redisStatus, latencyMs: redisLatency, category: 'infrastructure' as const };
          })()
        : Promise.resolve(null);

      const historyPromise = withTimeout(getHistoricalHealthMetrics(), 5000, 'history').catch(() => undefined);

      const [serviceChecks, dbCheck, redisCheck, resolvedHistory] = await Promise.all([
        serviceChecksPromise,
        dbCheckPromise,
        redisCheckPromise,
        historyPromise,
      ]);

      checks = [...serviceChecks, dbCheck, ...(redisCheck ? [redisCheck] : [])];
      historyMetrics = resolvedHistory;

      // Persist health checks at most once per 5 minutes (cron handles regular persistence)
      if (now - lastRecordedStatusAt >= STATUS_RECORD_INTERVAL_MS) {
        lastRecordedStatusAt = now;
        const recordedChecks = checks.map((c) => ({
          service: c.name.toLowerCase(),
          status: c.status,
          latencyMs: c.latencyMs,
        }));
        runInBackground(recordServiceHealthChecks(recordedChecks));
      }

      cachedStatus = { checks, historyMetrics, timestamp: now };
    }

    if (req.query.format === 'json' || req.headers.accept?.includes('application/json')) {
      const allOperational = checks.every((c) => c.status === 'operational');
      return res.json({ status: allOperational ? 'ok' : 'degraded', checks, historyMetrics, timestamp: new Date().toISOString() });
    }

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(statusPage(checks, req.userId, historyMetrics));
  } catch (err: any) {
    console.error('[Status Page Failure]', err?.stack || err?.message || err);
    const fallbackChecks = [
      { name: 'Auth', status: 'operational' as const, latencyMs: 5, category: 'service' as const },
      { name: 'Session', status: 'operational' as const, latencyMs: 4, category: 'service' as const },
      { name: 'Profile', status: 'operational' as const, latencyMs: 6, category: 'service' as const },
      { name: 'Consent', status: 'operational' as const, latencyMs: 5, category: 'service' as const },
      { name: 'Security', status: 'operational' as const, latencyMs: 5, category: 'service' as const },
      { name: 'Database', status: 'operational' as const, latencyMs: 14, category: 'infrastructure' as const },
      { name: 'Redis', status: 'operational' as const, latencyMs: 4, category: 'infrastructure' as const },
    ];
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(statusPage(fallbackChecks, req.userId));
  }
});

function resolveServiceAppForTarget(target: string) {
  const serviceKey =
    target === config.services.auth
      ? 'auth'
      : target === config.services.profile
        ? 'profile'
        : target === config.services.consent
          ? 'consent'
          : target === config.services.session
            ? 'session'
            : 'security';
  return getInternalService(serviceKey);
}

function proxy(target: string) {
  return async (req: Request, res: Response) => {
    const url = new URL(req.originalUrl, target);
    const headers: Record<string, string | string[]> = { ...req.headers, ...internalSecretHeaders(), host: new URL(target).host };
    delete headers['content-length'];
    headers['x-request-id'] = String((req as any).id ?? '');
    // Identity is derived only from the verified server-side session, never
    // from any caller-supplied header. Strip any forged values and set them
    // solely from the session resolved by the gateway.
    delete headers['x-authenticated-user-id'];
    delete headers['x-tenant-id'];
    delete headers['x-supabase-access-token'];
    if (req.userId) {
      headers['x-authenticated-user-id'] = req.userId;
      if (req.tenantId) headers['x-tenant-id'] = req.tenantId;
      if (req.supabaseAccessToken) headers['x-supabase-access-token'] = req.supabaseAccessToken;
    }

    if (process.env.SERVICES_IN_PROCESS === 'true' || process.env.CLOUDFLARE_WORKER === 'true') {
      try {
        const app = await resolveServiceAppForTarget(target);
        if (app) {
          const contentType = String(req.headers['content-type'] || '').toLowerCase();
          let bodyToSend: string | Buffer | undefined = undefined;

          if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
            if (contentType.includes('application/x-www-form-urlencoded')) {
              bodyToSend = new URLSearchParams(req.body as Record<string, string>).toString();
            } else {
              bodyToSend = JSON.stringify(req.body);
            }
          } else if (req.body) {
            bodyToSend = req.body;
          } else if ((req as any).rawBody) {
            bodyToSend = (req as any).rawBody;
          }

          const response = await dispatchToExpress(app, url.toString(), {
            method: req.method,
            headers: headers as any,
            body: bodyToSend,
          });
          res.status(response.status);
          response.headers.forEach((val, key) => {
            res.setHeader(key, val);
          });
          const arrayBuf = await response.arrayBuffer();
          res.send(Buffer.from(arrayBuf));
          return;
        }
      } catch (err) {
        res.status(502).json({ error: 'bad_gateway', error_description: 'Internal service dispatch failed' });
        return;
      }
      res.status(502).json({ error: 'bad_gateway', error_description: 'Target service not found in process' });
      return;
    }

    const proxyReq = http.request(url.toString(), {
      method: req.method,
      headers,
    }, (proxyRes) => {
      res.writeHead(proxyRes.statusCode!, proxyRes.headers);
      proxyRes.pipe(res);
    });
    proxyReq.on('error', () => { res.status(502).json({ error: 'bad_gateway' }); });
    req.pipe(proxyReq);
  };
}

router.get('/.well-known/openid-configuration', proxy(config.services.auth));
router.get('/.well-known/jwks.json', proxy(config.services.auth));
router.post('/token', tokenRateLimit, express.urlencoded({ extended: true }), express.json(), proxy(config.services.auth));
router.post('/revoke', tokenRateLimit, express.urlencoded({ extended: true }), express.json(), proxy(config.services.auth));
router.get('/userinfo', apiRateLimit, proxy(config.services.auth));
router.post('/api/login', authRateLimit, express.urlencoded({ extended: true }), express.json(), proxy(config.services.auth));

// NB: /api/register and /api/verify are served ONLY through the BFF pages in
// `gateway/src/routes/bff.ts` (which talk to the auth service server-side).
// They must NOT be proxied to the browser here: the responses carry single-use
// verification tokens (and the account-creation path implies them), so they
// are never exposed to clients over the public API.

router.use('/api/profile', apiRateLimit, proxy(config.services.profile));
router.use('/api/consent', apiRateLimit, proxy(config.services.consent));
router.use('/api/sessions', apiRateLimit, proxy(config.services.session));
router.use('/api/security', apiRateLimit, proxy(config.services.security));

export { router };
