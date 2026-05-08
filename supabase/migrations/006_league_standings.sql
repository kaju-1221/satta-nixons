-- =====================================================================
-- リーグ順位表 (idempotent)
-- =====================================================================

create table if not exists public.league_standings (
  id          uuid primary key default gen_random_uuid(),
  rank        integer not null,
  team        text not null,
  is_ours     boolean not null default false,
  wins        integer not null default 0,
  losses      integer not null default 0,
  draws       integer not null default 0,
  points      integer not null default 0,
  league_name text,
  updated_at  timestamptz not null default now(),
  unique (team)
);

alter table public.league_standings enable row level security;
drop policy if exists public_all on public.league_standings;
create policy public_all on public.league_standings for all using (true) with check (true);

notify pgrst, 'reload schema';
