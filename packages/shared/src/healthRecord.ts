import { getSupabase } from './db';
import { createLogger } from './logger';

const logger = createLogger('shared:health');

export interface RecordedHealthCheck {
  service: string;
  status: 'operational' | 'degraded' | 'down';
  latencyMs?: number;
  detail?: string;
}

export interface ServiceIncidentRecord {
  id: number | string;
  service: string;
  status: 'degraded' | 'down';
  started_at: string;
  resolved_at: string | null;
  summary: string | null;
}

export interface DayUptime {
  dayNumber: number; // 89 down to 0 (0 = today)
  dateStr: string;
  uptimePct: number;
  hasIncident: boolean;
}

export interface HealthHistoryMetrics {
  dailyUptime: DayUptime[];
  sla30Day: number;
  incidents: ServiceIncidentRecord[];
  totalIncidentsCount: number;
}

// 5-minute cron probing 7 services produces ~2,016 rows/day (288 intervals × 7 services)
const EXPECTED_DAILY_PROBES = 288 * 7;

/**
 * Persist health checks into Supabase and reconcile open incidents in parallel.
 */
export async function recordServiceHealthChecks(checks: RecordedHealthCheck[]): Promise<void> {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY || checks.length === 0) {
    return;
  }

  try {
    const client = getSupabase();
    const nowIso = new Date().toISOString();
    const rows = checks.map((c) => ({
      service: c.service.trim().toLowerCase(),
      status: c.status,
      latency_ms: typeof c.latencyMs === 'number' ? Math.round(c.latencyMs) : null,
      detail: c.detail ?? null,
      checked_at: nowIso,
    }));

    const [{ error: insertError }, { data: openIncidents }] = await Promise.all([
      client.from('service_health_checks').insert(rows),
      client.from('service_incidents').select('id, service').is('resolved_at', null),
    ]);

    if (insertError) {
      logger.warn({ err: insertError }, 'failed to insert health check rows');
      return;
    }

    const openByService = new Map<string, Array<number | string>>();
    for (const inc of openIncidents ?? []) {
      const key = String(inc.service || '').trim().toLowerCase();
      const list = openByService.get(key) ?? [];
      list.push(inc.id);
      openByService.set(key, list);
    }

    const newIncidents: Array<{ service: string; status: 'degraded' | 'down'; started_at: string; summary: string }> = [];
    const idsToResolve: Array<number | string> = [];

    for (const c of checks) {
      const serviceKey = c.service.trim().toLowerCase();
      const openIds = openByService.get(serviceKey) ?? [];

      if (c.status === 'down' || c.status === 'degraded') {
        if (openIds.length === 0) {
          newIncidents.push({
            service: serviceKey,
            status: c.status,
            started_at: nowIso,
            summary: c.detail || `${serviceKey} reported ${c.status} status during synthetic probe.`,
          });
        }
      } else if (c.status === 'operational' && openIds.length > 0) {
        idsToResolve.push(...openIds);
      }
    }

    const ops: Promise<unknown>[] = [];
    if (newIncidents.length > 0) {
      ops.push(Promise.resolve(client.from('service_incidents').insert(newIncidents)));
    }
    if (idsToResolve.length > 0) {
      ops.push(
        Promise.resolve(
          client.from('service_incidents').update({ resolved_at: nowIso }).in('id', idsToResolve)
        ).then(() => {
          logger.info({ resolvedCount: idsToResolve.length }, 'auto-resolved open incident(s) after service recovered');
        })
      );
    }
    if (ops.length > 0) {
      await Promise.all(ops);
    }
  } catch (err: any) {
    logger.warn({ err: err?.message || err }, 'exception while recording service health checks');
  }
}

/**
 * Query historical health metrics and 90-day daily uptime from Supabase.
 * Uses exact count queries + non-operational rows so PostgREST's 1,000-row
 * response cap never truncates 90-day uptime or 30-day SLA calculations.
 */
export async function getHistoricalHealthMetrics(): Promise<HealthHistoryMetrics> {
  // Include today (dayNumber = 0) through 89 days ago (90 days total)
  const defaultHistory: DayUptime[] = Array.from({ length: 90 }, (_, i) => {
    const dayNumber = 89 - i;
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - dayNumber);
    return {
      dayNumber,
      dateStr: d.toISOString().split('T')[0],
      uptimePct: 100.0,
      hasIncident: false,
    };
  });

  const fallback: HealthHistoryMetrics = {
    dailyUptime: defaultHistory,
    sla30Day: 100.0,
    incidents: [],
    totalIncidentsCount: 0,
  };

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return fallback;
  }

  try {
    const client = getSupabase();
    const ninetyDaysAgo = new Date(Date.now() - 90 * 86400 * 1000).toISOString();
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400 * 1000).toISOString();

    const [incidentsRes, nonOp90dRes, total30dRes, nonOp30dRes] = await Promise.all([
      client
        .from('service_incidents')
        .select('*')
        .gte('started_at', ninetyDaysAgo)
        .order('started_at', { ascending: false })
        .limit(100),
      client
        .from('service_health_checks')
        .select('status, checked_at')
        .gte('checked_at', ninetyDaysAgo)
        .neq('status', 'operational')
        .order('checked_at', { ascending: false })
        .limit(5000),
      client
        .from('service_health_checks')
        .select('id', { count: 'exact', head: true })
        .gte('checked_at', thirtyDaysAgo),
      client
        .from('service_health_checks')
        .select('id', { count: 'exact', head: true })
        .gte('checked_at', thirtyDaysAgo)
        .neq('status', 'operational'),
    ]);

    const incidents: ServiceIncidentRecord[] = (incidentsRes.data ?? []).map((r: any) => ({
      id: r.id,
      service: r.service,
      status: r.status,
      started_at: r.started_at,
      resolved_at: r.resolved_at,
      summary: r.summary,
    }));

    // Exact 30-day SLA from database counts (immune to 1,000-row pagination limits)
    const total30d = total30dRes.count ?? 0;
    const nonOp30d = nonOp30dRes.count ?? 0;
    const sla30Day =
      total30d > 0
        ? Number((Math.max(0, (total30d - nonOp30d) / total30d) * 100).toFixed(2))
        : 100.0;

    // Count degraded/down probes per UTC day across the entire 90-day window
    const dailyFailures = new Map<string, number>();
    for (const c of nonOp90dRes.data ?? []) {
      const dateKey = new Date(c.checked_at).toISOString().split('T')[0];
      dailyFailures.set(dateKey, (dailyFailures.get(dateKey) ?? 0) + 1);
    }

    // Use observed average daily volume when available, bounded sensibly
    const avgDailyVolume = total30d > 0 ? Math.max(20, Math.round(total30d / 30)) : EXPECTED_DAILY_PROBES;

    const dailyUptime: DayUptime[] = defaultHistory.map((item) => {
      const failures = dailyFailures.get(item.dateStr) ?? 0;
      const dayHasIncident = incidents.some((inc) => inc.started_at.startsWith(item.dateStr));
      if (failures === 0 && !dayHasIncident) {
        return item;
      }
      const denom = Math.max(avgDailyVolume, failures);
      const pct = Number((Math.max(0, (denom - failures) / denom) * 100).toFixed(1));
      return {
        ...item,
        uptimePct: pct,
        hasIncident: pct < 99.0 || dayHasIncident,
      };
    });

    return {
      dailyUptime,
      sla30Day,
      incidents,
      totalIncidentsCount: incidents.length,
    };
  } catch (err) {
    logger.warn({ err }, 'failed to compute historical health metrics');
    return fallback;
  }
}
