-- Migration: Exact 90-day daily health summary RPC
-- Aggregates service_health_checks by UTC day in PostgreSQL so the status page
-- gets exact per-day total and failed probe counts in a single <20ms query
-- (immune to PostgREST row limits and accurately distinguishing "No data" days).

BEGIN;

CREATE INDEX IF NOT EXISTS idx_health_checks_checked_at ON service_health_checks (checked_at DESC);

CREATE OR REPLACE FUNCTION get_daily_health_summary(days_back INTEGER DEFAULT 90)
RETURNS TABLE (
    day_date DATE,
    total_checks BIGINT,
    failed_checks BIGINT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT
        (checked_at AT TIME ZONE 'UTC')::DATE AS day_date,
        COUNT(*)::BIGINT AS total_checks,
        COUNT(*) FILTER (WHERE status <> 'operational')::BIGINT AS failed_checks
    FROM service_health_checks
    WHERE checked_at >= (now() - make_interval(days => GREATEST(1, LEAST(days_back, 365))))
    GROUP BY 1
    ORDER BY 1 ASC;
$$;

GRANT EXECUTE ON FUNCTION get_daily_health_summary(INTEGER) TO anon, authenticated, service_role;

COMMIT;
