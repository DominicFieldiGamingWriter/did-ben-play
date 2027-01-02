create or replace function public.touch_player_page_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists player_page_touch_updated_at on public.player_page;
create trigger player_page_touch_updated_at
before update on public.player_page
for each row
execute function public.touch_player_page_updated_at();
