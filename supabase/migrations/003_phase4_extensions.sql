-- =====================================================================
-- Phase 4 拡張: 個人別成績フィールド追加 + イニング別スコア + 選手顔写真
-- (idempotent — 何度実行してもOK)
-- =====================================================================

-- 1. game_stats: 打者成績/投手成績の追加フィールド
alter table public.game_stats add column if not exists plate_appearances integer default 0;
alter table public.game_stats add column if not exists batting_detail text;
alter table public.game_stats add column if not exists fielding_great text;
alter table public.game_stats add column if not exists hbp_allowed integer default 0;
alter table public.game_stats add column if not exists hr_allowed integer default 0;
alter table public.game_stats add column if not exists runs_allowed integer default 0;

-- 2. games: 確定された試合コメント(スカイツリーグ転記用)
alter table public.games add column if not exists final_comment text;

-- 3. players: 顔写真URL
alter table public.players add column if not exists photo_url text;

-- 4. innings_score テーブル: イニング毎のスコア
create table if not exists public.innings_score (
  id        uuid primary key default gen_random_uuid(),
  game_id   uuid not null references public.games(id) on delete cascade,
  inning    integer not null check (inning between 1 and 12),
  our_score integer not null default 0,
  opp_score integer not null default 0,
  unique (game_id, inning)
);
alter table public.innings_score enable row level security;
drop policy if exists public_all on public.innings_score;
create policy public_all on public.innings_score for all using (true) with check (true);

-- 5. Supabase Storage: 選手顔写真用バケット
insert into storage.buckets (id, name, public)
values ('player-photos', 'player-photos', true)
on conflict (id) do nothing;

-- Storage ポリシー: 誰でも読み書きOK(認証なし運用のため)
drop policy if exists "public read player photos" on storage.objects;
create policy "public read player photos" on storage.objects
  for select using (bucket_id = 'player-photos');

drop policy if exists "public insert player photos" on storage.objects;
create policy "public insert player photos" on storage.objects
  for insert with check (bucket_id = 'player-photos');

drop policy if exists "public update player photos" on storage.objects;
create policy "public update player photos" on storage.objects
  for update using (bucket_id = 'player-photos');

drop policy if exists "public delete player photos" on storage.objects;
create policy "public delete player photos" on storage.objects
  for delete using (bucket_id = 'player-photos');

-- PostgREST スキーマキャッシュ再読み込み
notify pgrst, 'reload schema';
