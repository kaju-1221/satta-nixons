-- =====================================================================
-- スカイツリーグへの自動反映用(2026/12)
-- games.ts_meta: 先攻・後攻、イニング数、献上点、試合コメント5問、送信の記録
-- 打席ごとの結果は game_stats.raw_form.ts / 投手の細かい成績は game_stats.raw_form.ts_p に入る(列の追加なし)
-- (idempotent — 何度実行してもOK)
-- =====================================================================
alter table public.games add column if not exists ts_meta jsonb not null default '{}'::jsonb;

notify pgrst, 'reload schema';
