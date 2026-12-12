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
