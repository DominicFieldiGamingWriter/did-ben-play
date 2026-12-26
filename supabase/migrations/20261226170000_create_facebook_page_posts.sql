create table if not exists public.facebook_page_posts (
  fixture_id bigint not null check (fixture_id > 0),
  kickoff_at timestamptz not null,
  page_id text not null,
  status text not null default 'pending'
    check (status in ('pending', 'published', 'failed', 'needs_review')),
  message text not null,
  facebook_post_id text,
  error_message text,
  attempt_count integer not null default 1 check (attempt_count > 0),
  token_fingerprint text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  primary key (fixture_id, kickoff_at)
);

create index if not exists facebook_page_posts_status_updated_idx
  on public.facebook_page_posts (status, updated_at desc);

comment on column public.facebook_page_posts.token_fingerprint is
  'SHA-256 fingerprint of the Facebook Page access token used for the attempt; never stores the token itself.';

alter table public.facebook_page_posts enable row level security;
revoke all on table public.facebook_page_posts from public, anon, authenticated;
grant select, insert, update on table public.facebook_page_posts to service_role;
