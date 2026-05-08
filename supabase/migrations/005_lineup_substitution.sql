-- =====================================================================
-- オーダーの守備位置交代 + 投手登板順 (idempotent)
-- =====================================================================

-- lineups: 交代後の守備位置
alter table public.lineups add column if not exists second_position text;
-- 交代後ポジションに切り替わるイニング (この回から second_position)
alter table public.lineups add column if not exists second_start_inning integer;
-- 投手登板順 (1=先発, 2=中継, 3=抑え 等)
alter table public.lineups add column if not exists pitcher_order integer;

notify pgrst, 'reload schema';
