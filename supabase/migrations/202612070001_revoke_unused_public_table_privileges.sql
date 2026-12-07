-- Remove unused non-read privileges from public API roles in the Ben database.
-- Keep intended public SELECT access on player_page and player_lineup_status.

revoke truncate, references, trigger, maintain on table public.player_lineup_status
  from anon, authenticated, public;
revoke truncate, references, trigger, maintain on table public.player_page
  from anon, authenticated, public;

notify pgrst, 'reload schema';
