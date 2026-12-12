-- Add a one-minute kickoff-window trigger for Ben.
-- The existing five-minute scheduler remains in place. This fast path stops
-- as soon as the live fixture is saved locally, or ten minutes after kickoff.

DO $migration$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid INTO existing_job_id
  FROM cron.job
  WHERE jobname = 'ben-live-kickoff-fast-poll';

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'ben-live-kickoff-fast-poll',
    '* * * * *',
    $job$
      SELECT net.http_get(
        url := 'https://www.didbenplay.com/api/football-scheduler',
        headers := jsonb_build_object(
          'Authorization',
          'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'football_refresh_token')
        ),
        timeout_milliseconds := 30000
      )
      WHERE extract(minute FROM now())::integer % 5 <> 0
        AND EXISTS (
          SELECT 1
          FROM public.player_page AS p
          CROSS JOIN LATERAL jsonb_array_elements(
            CASE
              WHEN jsonb_typeof(p.next_fixtures) = 'array' THEN p.next_fixtures
              ELSE '[]'::jsonb
            END
          ) AS f(value)
          CROSS JOIN LATERAL (
            SELECT COALESCE(
              f.value->'time'->>'kickoff_at',
              f.value->'time'->>'start_time',
              f.value->>'kickoff_at',
              f.value->>'kickoff',
              f.value->>'event_date',
              f.value->>'date',
              f.value->>'start_time'
            ) AS kickoff_text
          ) AS raw
          WHERE p.id = 1
            AND f.value->>'fixture_source' IS DISTINCT FROM 'fotmob'
            AND lower(COALESCE(f.value->>'status', '')) NOT IN ('cancelled', 'postponed', 'abandoned')
            AND (p.live_fixture IS NULL OR p.live_fixture = 'null'::jsonb)
            AND pg_input_is_valid(raw.kickoff_text, 'timestamp with time zone')
            AND raw.kickoff_text::timestamptz BETWEEN now() - interval '10 minutes' AND now()
        );
    $job$
  );
END
$migration$;

-- Continue checking the current live fixture's official team sheet after it is
-- moved from next_fixtures into live_fixture. The route carries a confirmed
-- next_match selection into live_match, or re-queries the lineup if still unknown.

DO $live_lineup_migration$
DECLARE
  existing_job_id bigint;
BEGIN
  SELECT jobid INTO existing_job_id
  FROM cron.job
  WHERE jobname = 'ben-live-fixture-lineup-worker';

  IF existing_job_id IS NOT NULL THEN
    PERFORM cron.unschedule(existing_job_id);
  END IF;

  PERFORM cron.schedule(
    'ben-live-fixture-lineup-worker',
    '*/2 * * * *',
    $live_lineup_job$
      SELECT net.http_get(
        url := 'https://www.didbenplay.com/api/lineup-worker',
        headers := jsonb_build_object(
          'Authorization',
          'Bearer ' || (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'football_refresh_token')
        ),
        timeout_milliseconds := 30000
      )
      WHERE EXISTS (
        SELECT 1
        FROM public.player_page AS p
        CROSS JOIN LATERAL jsonb_array_elements(
          CASE
            WHEN jsonb_typeof(p.live_fixture) = 'object'
            THEN jsonb_build_array(p.live_fixture)
            ELSE '[]'::jsonb
          END
        ) AS f(value)
        CROSS JOIN LATERAL (
          SELECT
            CASE
              WHEN pg_input_is_valid(COALESCE(f.value->>'id', f.value->>'event_id'), 'bigint')
              THEN COALESCE(f.value->>'id', f.value->>'event_id')::bigint
              ELSE NULL
            END AS fixture_id,
            CASE
              WHEN pg_input_is_valid(
                COALESCE(
                  f.value->'time'->>'kickoff_at',
                  f.value->'time'->>'start_time',
                  f.value->>'kickoff_at',
                  f.value->>'kickoff',
                  f.value->>'event_date',
                  f.value->>'date',
                  f.value->>'start_time'
                ),
                'timestamp with time zone'
              )
              THEN COALESCE(
                f.value->'time'->>'kickoff_at',
                f.value->'time'->>'start_time',
                f.value->>'kickoff_at',
                f.value->>'kickoff',
                f.value->>'event_date',
                f.value->>'date',
                f.value->>'start_time'
              )::timestamptz
              ELSE NULL
            END AS kickoff
        ) AS candidate
        WHERE p.id = 1
          AND f.value->>'fixture_source' IS DISTINCT FROM 'fotmob'
          AND candidate.fixture_id > 0
          AND candidate.fixture_id <= 9007199254740991
          AND candidate.kickoff BETWEEN now() - interval '105 minutes'
                                    AND now() + interval '65 minutes'
          AND NOT (
            COALESCE(
              p.player_status->'live_match'->>'status',
              p.player_status->'live_match'->>'type',
              ''
            ) IN ('confirmed_start', 'confirmed_bench', 'confirmed_not_in_squad')
            AND CASE
              WHEN pg_input_is_valid(p.player_status->'live_match'->>'lineup_fixture_id', 'numeric')
              THEN (p.player_status->'live_match'->>'lineup_fixture_id')::numeric
                   = candidate.fixture_id::numeric
                AND CASE
                  WHEN pg_input_is_valid(p.player_status->'live_match'->>'fixture_kickoff', 'timestamp with time zone')
                  THEN abs(extract(epoch from (
                    (p.player_status->'live_match'->>'fixture_kickoff')::timestamptz - candidate.kickoff
                  ))) < 60
                  ELSE false
                END
              ELSE false
            END
          )
          AND CASE
            WHEN pg_input_is_valid(
              p.player_status->'live_match'->>'lineup_checked_at',
              'timestamp with time zone'
            )
            THEN (p.player_status->'live_match'->>'lineup_checked_at')::timestamptz
                 <= now() - interval '115 seconds'
            ELSE true
          END
      );
    $live_lineup_job$
  );
END
$live_lineup_migration$;
