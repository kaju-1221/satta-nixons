-- =====================================================================
-- Phase 3+ 拡張: オーダーに出場/退場イニング + 試合の打順モード
-- (idempotent — 何度実行してもOK)
-- =====================================================================

-- 1. lineups: 出場・退場イニング(途中交代対応)
alter table public.lineups add column if not exists start_inning integer default 1;
alter table public.lineups add column if not exists end_inning integer;

-- 2. games: 打順モード ('all' = 全員打ち / 'nine' = 9人打ち)
alter table public.games add column if not exists batting_mode text default 'all';

-- 3. PostgREST スキーマキャッシュ再読み込み
notify pgrst, 'reload schema';
