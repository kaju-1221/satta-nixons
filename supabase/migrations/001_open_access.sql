-- =====================================================================
-- 認証なし運用への切替 (idempotent版 — 何度実行してもOK)
-- public スキーマの全テーブルを誰でも読み書き可能にする
-- =====================================================================

-- 1. public スキーマ配下の全ポリシーを一旦削除
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
  loop
    execute format(
      'drop policy if exists %I on %I.%I',
      r.policyname, r.schemaname, r.tablename
    );
  end loop;
end $$;

-- 2. 全テーブルに public_all (誰でも読み書きOK) を作成
create policy public_all on public.profiles      for all using (true) with check (true);
create policy public_all on public.players       for all using (true) with check (true);
create policy public_all on public.games         for all using (true) with check (true);
create policy public_all on public.attendances   for all using (true) with check (true);
create policy public_all on public.lineups       for all using (true) with check (true);
create policy public_all on public.game_stats    for all using (true) with check (true);
create policy public_all on public.recruitments  for all using (true) with check (true);
create policy public_all on public.notifications for all using (true) with check (true);

-- 3. 認証関連のトリガ・関数(認証なしでは不要)
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.tg_handle_new_user();
