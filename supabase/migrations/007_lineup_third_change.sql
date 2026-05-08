-- 3回目の交代まで対応 (idempotent)
alter table public.lineups add column if not exists third_position text;
alter table public.lineups add column if not exists third_start_inning integer;
notify pgrst, 'reload schema';
