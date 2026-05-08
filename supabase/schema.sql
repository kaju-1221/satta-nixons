-- =====================================================================
-- Satta Nixons チーム管理サイト  Supabase スキーマ
-- 実行方法: Supabase ダッシュボード → SQL Editor にこのファイル全文を貼り付けて Run
-- =====================================================================

-- 拡張機能 (uuid 生成)
create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- profiles : auth.users と 1:1 で紐づく公開プロファイル
-- player_id を介して players テーブルと紐づける
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  is_organizer boolean not null default false,
  player_id   uuid,                                            -- players.id への弱参照(後で fk 追加)
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- players : 選手マスタ (公式サイトから日次同期)
-- ---------------------------------------------------------------------
create table if not exists public.players (
  id                  uuid primary key default gen_random_uuid(),
  external_id         text unique,                             -- 公式サイト側のID(あれば)
  name                text not null,
  positions           text[] not null default '{}',            -- 守備可能ポジション
  is_pitcher_limited  boolean not null default false,          -- 投手1試合最大3イニング制約
  stats_json          jsonb not null default '{}'::jsonb,      -- 個人成績スナップショット
  source_url          text,
  last_synced_at      timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create unique index if not exists players_name_uniq on public.players(name);

alter table public.profiles
  drop constraint if exists profiles_player_id_fkey,
  add  constraint profiles_player_id_fkey foreign key (player_id) references public.players(id) on delete set null;

-- ---------------------------------------------------------------------
-- games : 試合
-- ---------------------------------------------------------------------
create table if not exists public.games (
  id            uuid primary key default gen_random_uuid(),
  game_date     date not null,
  start_time    time,
  meet_time     time,                                          -- 集合時間
  location      text,
  location_url  text,                                          -- 地図リンク
  opponent_name text,
  opponent_id   text,                                          -- ts-league.com の team id
  opponent_url  text,
  our_score     integer,
  opp_score     integer,
  status        text not null default 'scheduled',             -- scheduled / done / canceled
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists games_date_idx on public.games(game_date);

-- ---------------------------------------------------------------------
-- attendances : 出欠
-- ---------------------------------------------------------------------
create table if not exists public.attendances (
  id          uuid primary key default gen_random_uuid(),
  game_id     uuid not null references public.games(id)   on delete cascade,
  player_id   uuid not null references public.players(id) on delete cascade,
  user_id     uuid references auth.users(id) on delete set null,
  status      text not null check (status in ('attending','absent','undecided')),
  updated_at  timestamptz not null default now(),
  unique (game_id, player_id)
);

-- ---------------------------------------------------------------------
-- lineups : オーダー (打順 + 守備位置)
-- ---------------------------------------------------------------------
create table if not exists public.lineups (
  id              uuid primary key default gen_random_uuid(),
  game_id         uuid not null references public.games(id)   on delete cascade,
  player_id       uuid not null references public.players(id) on delete cascade,
  batting_order   integer,                                     -- 1〜n  (null は控え)
  position        text,                                        -- 守備位置 (P, C, 1B, 2B, 3B, SS, LF, CF, RF, DH, ...)
  innings_played  integer default 0,                           -- 投手継投制約用
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (game_id, player_id)
);

-- ---------------------------------------------------------------------
-- game_stats : 試合ごとの個人成績(スカイツリーグ管理画面と同じフィールドで再現)
-- 厳密なフィールドはスクレイピング後に最終確定するため raw も保持
-- ---------------------------------------------------------------------
create table if not exists public.game_stats (
  id          uuid primary key default gen_random_uuid(),
  game_id     uuid not null references public.games(id)   on delete cascade,
  player_id   uuid not null references public.players(id) on delete cascade,
  -- 打撃
  ab          integer default 0,
  hits        integer default 0,
  doubles     integer default 0,
  triples     integer default 0,
  hr          integer default 0,
  rbi         integer default 0,
  runs        integer default 0,
  bb          integer default 0,
  so          integer default 0,
  sb          integer default 0,
  -- 投手
  ip          numeric(4,1) default 0,
  er          integer default 0,
  pitch_count integer default 0,
  pitcher_h   integer default 0,
  pitcher_bb  integer default 0,
  pitcher_so  integer default 0,
  -- 任意の追加項目
  raw_form    jsonb not null default '{}'::jsonb,
  comment     text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (game_id, player_id)
);

-- ---------------------------------------------------------------------
-- recruitments : 募集試合 (土曜募集の自動チェック結果)
-- ---------------------------------------------------------------------
create table if not exists public.recruitments (
  id           uuid primary key default gen_random_uuid(),
  game_date    date not null,
  opponent_name text,
  location     text,
  source_url   text,
  raw_html     text,
  detected_at  timestamptz not null default now(),
  notified_at  timestamptz,
  unique (game_date, opponent_name, source_url)
);

-- ---------------------------------------------------------------------
-- notifications : サイト内通知
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users(id) on delete cascade,  -- null は全員宛て
  type        text not null,                                     -- 'lineup' | 'stats_remind' | 'recruitment' | 'general'
  title       text not null,
  body        text,
  link_url    text,
  is_read     boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, is_read, created_at desc);

-- =====================================================================
-- RLS (Row Level Security)
-- 認証済みユーザーはチーム内データを基本的に読み書き可能
-- 幹事(profiles.is_organizer = true)のみが許可される操作は別途
-- =====================================================================

alter table public.profiles      enable row level security;
alter table public.players       enable row level security;
alter table public.games         enable row level security;
alter table public.attendances   enable row level security;
alter table public.lineups       enable row level security;
alter table public.game_stats    enable row level security;
alter table public.recruitments  enable row level security;
alter table public.notifications enable row level security;

-- profiles: 自分の行のみ更新可、全員読み取り可
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select using (auth.role() = 'authenticated');
drop policy if exists profiles_upsert_self on public.profiles;
create policy profiles_upsert_self on public.profiles for insert with check (auth.uid() = id);
drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles for update using (auth.uid() = id);

-- players: 認証済みなら read。書き込みは service role 経由(cron)のみ。
drop policy if exists players_select on public.players;
create policy players_select on public.players for select using (auth.role() = 'authenticated');

-- games: 認証済みなら read。幹事のみ書き込み可。
drop policy if exists games_select on public.games;
create policy games_select on public.games for select using (auth.role() = 'authenticated');
drop policy if exists games_write_organizer on public.games;
create policy games_write_organizer on public.games for all using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_organizer)
) with check (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_organizer)
);

-- attendances: 自分の行は本人が更新可、幹事は全員分編集可、認証済みは全員分閲覧可
drop policy if exists attendances_select on public.attendances;
create policy attendances_select on public.attendances for select using (auth.role() = 'authenticated');
drop policy if exists attendances_write_self on public.attendances;
create policy attendances_write_self on public.attendances for all using (
  user_id = auth.uid()
  or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_organizer)
) with check (
  user_id = auth.uid()
  or exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_organizer)
);

-- lineups / game_stats: 幹事のみ書き込み、認証済みなら閲覧
drop policy if exists lineups_select on public.lineups;
create policy lineups_select on public.lineups for select using (auth.role() = 'authenticated');
drop policy if exists lineups_write_organizer on public.lineups;
create policy lineups_write_organizer on public.lineups for all using (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_organizer)
) with check (
  exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_organizer)
);

drop policy if exists game_stats_select on public.game_stats;
create policy game_stats_select on public.game_stats for select using (auth.role() = 'authenticated');
drop policy if exists game_stats_write on public.game_stats;
create policy game_stats_write on public.game_stats for all using (
  auth.role() = 'authenticated'
) with check (
  auth.role() = 'authenticated'
);

-- recruitments: 認証済みなら閲覧。書き込みは service role(cron)のみ。
drop policy if exists recruitments_select on public.recruitments;
create policy recruitments_select on public.recruitments for select using (auth.role() = 'authenticated');

-- notifications: 自分宛て or 全員宛て(null)を読める。is_read 更新は本人のみ。
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select using (
  user_id is null or user_id = auth.uid()
);
drop policy if exists notifications_update_self on public.notifications;
create policy notifications_update_self on public.notifications for update using (
  user_id = auth.uid()
);

-- =====================================================================
-- updated_at 自動更新トリガ
-- =====================================================================
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

do $$
declare t text;
begin
  for t in select unnest(array['profiles','players','games','attendances','lineups','game_stats']) loop
    execute format(
      'drop trigger if exists set_updated_at on public.%1$I;'
      'create trigger set_updated_at before update on public.%1$I'
      ' for each row execute function public.tg_set_updated_at();',
      t
    );
  end loop;
end $$;

-- =====================================================================
-- profiles 自動作成: auth.users にユーザーが入ったら同id でprofiles を作る
-- =====================================================================
create or replace function public.tg_handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.tg_handle_new_user();
