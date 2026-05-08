-- =====================================================================
-- 不足しているカラムを追加 (idempotent — 何度実行してもOK)
-- 各 ALTER TABLE は1カラムずつ別文に分ける(PostgreSQL の if not exists 制約)
-- =====================================================================

-- players
alter table public.players add column if not exists stats_json jsonb not null default '{}'::jsonb;

-- games
alter table public.games add column if not exists meet_time time;
alter table public.games add column if not exists location_url text;
alter table public.games add column if not exists opponent_id text;
alter table public.games add column if not exists opponent_url text;

-- lineups
alter table public.lineups add column if not exists innings_played integer default 0;

-- game_stats
alter table public.game_stats add column if not exists raw_form jsonb not null default '{}'::jsonb;
alter table public.game_stats add column if not exists comment text;

-- recruitments
alter table public.recruitments add column if not exists raw_html text;
alter table public.recruitments add column if not exists notified_at timestamptz;

-- notifications
alter table public.notifications add column if not exists link_url text;

-- PostgREST のスキーマキャッシュを再読み込み
notify pgrst, 'reload schema';
