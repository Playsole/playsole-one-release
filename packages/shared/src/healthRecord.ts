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
  uptimePct: number | null; // null when no probes were recorded on that day
  hasIncident: boolean;
}

export interface HealthHistoryMetrics {
  dailyUptime: DayUptime[];
  sla30Day: number;
  uptime90Day: number;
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
  // Include today (dayNumber = 0) through 89 days ago (90 days total).
  // Default uptimePct to null ("No data") so unmonitored days are never padded as 100%.
  const defaultHistory: DayUptime[] = Array.from({ length: 90 }, (_, i) => {
    const dayNumber = 89 - i;
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - dayNumber);
    return {
      dayNumber,
      dateStr: d.toISOString().split('T')[0],
      uptimePct: null,
      hasIncident: false,
    };
  });

  const fallback: HealthHistoryMetrics = {
    dailyUptime: defaultHistory,
    sla30Day: 100.0,
    uptime90Day: 100.0,
    incidents: [],
    totalIncidentsCount: 0,
  };

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return fallback;
  }

  try {
    const client = getSupabase();
    const now = new Date();
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 86400 * 1000).toISOString();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400 * 1000).toISOString();
    const todayDateStr = now.toISOString().split('T')[0];
    const todayStartIso = `${todayDateStr}T00:00:00.000Z`;

    // Fast path: use PostgreSQL RPC for exact per-day counts across all 90 days
    // (immune to PostgREST row limits and accurately detects any gap day as "No data").
    const [incidentsRes, rpcRes, total30dRes, nonOp30dRes, total90dRes, nonOp90dCountRes] = await Promise.all([
      client
        .from('service_incidents')
        .select('*')
        .gte('started_at', ninetyDaysAgo)
        .order('started_at', { ascending: false })
        .limit(100),
      client.rpc('get_daily_health_summary', { days_back: 90 }),
      client
        .from('service_health_checks')
        .select('id', { count: 'exact', head: true })
        .gte('checked_at', thirtyDaysAgo),
      client
        .from('service_health_checks')
        .select('id', { count: 'exact', head: true })
        .gte('checked_at', thirtyDaysAgo)
        .neq('status', 'operational'),
      client
        .from('service_health_checks')
        .select('id', { count: 'exact', head: true })
        .gte('checked_at', ninetyDaysAgo),
      client
        .from('service_health_checks')
        .select('id', { count: 'exact', head: true })
        .gte('checked_at', ninetyDaysAgo)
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

    // Exact 30-day SLA and 90-day uptime from database counts (immune to pagination limits and unmonitored days)
    const total30d = total30dRes.count ?? 0;
    const nonOp30d = nonOp30dRes.count ?? 0;
    const sla30Day =
      total30d > 0
        ? Number((Math.max(0, (total30d - nonOp30d) / total30d) * 100).toFixed(2))
        : 100.0;

    const total90d = total90dRes.count ?? 0;
    const nonOp90d = nonOp90dCountRes.count ?? 0;
    const uptime90Day =
      total90d > 0
        ? Number((Math.max(0, (total90d - nonOp90d) / total90d) * 100).toFixed(2))
        : 100.0;

    // If the RPC is deployed, build 100% exact per-day bars directly from Postgres aggregation
    if (!rpcRes.error && Array.isArray(rpcRes.data)) {
      const byDay = new Map<string, { total: number; failed: number }>();
      for (const row of rpcRes.data as Array<{ day_date: string; total_checks: number | string; failed_checks: number | string }>) {
        const key = String(row.day_date).slice(0, 10);
        byDay.set(key, {
          total: Number(row.total_checks) || 0,
          failed: Number(row.failed_checks) || 0,
        });
      }

      const dailyUptime: DayUptime[] = defaultHistory.map((item) => {
        const dayHasIncident = incidents.some((inc) => inc.started_at.startsWith(item.dateStr));
        const stats = byDay.get(item.dateStr);
        if (!stats || stats.total === 0) {
          return { ...item, uptimePct: null, hasIncident: dayHasIncident };
        }
        const pct = Number((Math.max(0, (stats.total - stats.failed) / stats.total) * 100).toFixed(1));
        return {
          ...item,
          uptimePct: pct,
          hasIncident: pct < 99.0 || dayHasIncident,
        };
      });

      return {
        dailyUptime,
        sla30Day,
        uptime90Day,
        incidents,
        totalIncidentsCount: incidents.length,
      };
    }

    // Fallback when RPC migration 018 is not yet applied
    const [earliestRes, todayTotalRes, todayNonOpRes, nonOp90dPage0] = await Promise.all([
      client
        .from('service_health_checks')
        .select('checked_at')
        .gte('checked_at', ninetyDaysAgo)
        .order('checked_at', { ascending: true })
        .limit(1),
      client
        .from('service_health_checks')
        .select('id', { count: 'exact', head: true })
        .gte('checked_at', todayStartIso),
      client
        .from('service_health_checks')
        .select('id', { count: 'exact', head: true })
        .gte('checked_at', todayStartIso)
        .neq('status', 'operational'),
      client
        .from('service_health_checks')
        .select('checked_at')
        .gte('checked_at', ninetyDaysAgo)
        .neq('status', 'operational')
        .order('checked_at', { ascending: false })
        .range(0, 999),
    ]);

    const todayTotal = todayTotalRes.count ?? 0;
    const todayNonOp = todayNonOpRes.count ?? 0;

    // If there are more than 1,000 non-operational checks in the 90-day window,
    // paginate in parallel (up to 10,000 rows) so PostgREST's 1,000-row cap never drops older outages.
    const nonOpRows: Array<{ checked_at: string }> = [...(nonOp90dPage0.data ?? [])];
    if (nonOp90d > 1000 && nonOpRows.length === 1000) {
      const maxRows = Math.min(nonOp90d, 10000);
      const pagePromises = [];
      for (let offset = 1000; offset < maxRows; offset += 1000) {
        pagePromises.push(
          client
            .from('service_health_checks')
            .select('checked_at')
            .gte('checked_at', ninetyDaysAgo)
            .neq('status', 'operational')
            .order('checked_at', { ascending: false })
            .range(offset, Math.min(offset + 999, maxRows - 1))
        );
      }
      const extraPages = await Promise.all(pagePromises);
      for (const page of extraPages) {
        if (page.data) nonOpRows.push(...page.data);
      }
    }

    // Count degraded/down probes per UTC day across the 90-day window
    const dailyFailures = new Map<string, number>();
    for (const c of nonOpRows) {
      const dateKey = new Date(c.checked_at).toISOString().split('T')[0];
      dailyFailures.set(dateKey, (dailyFailures.get(dateKey) ?? 0) + 1);
    }

    const earliestCheckAt = earliestRes.data?.[0]?.checked_at
      ? new Date(earliestRes.data[0].checked_at)
      : null;
    const earliestDateStr = earliestCheckAt ? earliestCheckAt.toISOString().split('T')[0] : null;

    // Count how many past days (strictly before today) actually had monitoring active
    const pastMonitoredDays = earliestDateStr
      ? defaultHistory.filter((item) => item.dateStr >= earliestDateStr && item.dateStr < todayDateStr).length
      : 0;
    const pastTotal = Math.max(0, total90d - todayTotal);
    const avgPastDailyVolume =
      pastMonitoredDays > 0 && pastTotal > 0
        ? Math.max(7, Math.round(pastTotal / pastMonitoredDays))
        : EXPECTED_DAILY_PROBES;

    const dailyUptime: DayUptime[] = defaultHistory.map((item) => {
      const dayHasIncident = incidents.some((inc) => inc.started_at.startsWith(item.dateStr));

      // Today: exact count from DB
      if (item.dateStr === todayDateStr) {
        if (todayTotal === 0) {
          return { ...item, uptimePct: null, hasIncident: dayHasIncident };
        }
        const pct = Number((Math.max(0, (todayTotal - todayNonOp) / todayTotal) * 100).toFixed(1));
        return {
          ...item,
          uptimePct: pct,
          hasIncident: pct < 99.0 || dayHasIncident,
        };
      }

      // Past day before monitoring started (or no checks recorded at all): No data
      if (!earliestDateStr || item.dateStr < earliestDateStr) {
        return { ...item, uptimePct: null, hasIncident: dayHasIncident };
      }

      const failures = dailyFailures.get(item.dateStr) ?? 0;
      if (failures === 0) {
        return {
          ...item,
          uptimePct: 100.0,
          hasIncident: dayHasIncident,
        };
      }

      const denom = Math.max(avgPastDailyVolume, failures);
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
      uptime90Day,
      incidents,
      totalIncidentsCount: incidents.length,
    };
  } catch (err) {
    logger.warn({ err }, 'failed to compute historical health metrics');
    return fallback;
  }
}
