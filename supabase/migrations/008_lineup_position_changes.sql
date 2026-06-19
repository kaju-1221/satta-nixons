-- =====================================================================
-- 守備位置交代を可変長(何回でも)に対応する (idempotent)
-- second_/third_ の固定2回 → position_changes (jsonb 配列) へ集約
--   要素: { "position": "LF", "start_inning": 4 }
-- =====================================================================

alter table public.lineups
  add column if not exists position_changes jsonb not null default '[]'::jsonb;

-- 既存データ(旧 second_/third_)を position_changes に移行する。
-- まだ移行していない行(= '[]')だけ対象。second_/third_ 列は履歴として残す。
update public.lineups
set position_changes = (
  case
    when second_position is not null then
      jsonb_build_array(
        jsonb_build_object('position', second_position, 'start_inning', second_start_inning)
      )
    else '[]'::jsonb
  end
  ||
  case
    when third_position is not null then
      jsonb_build_array(
        jsonb_build_object('position', third_position, 'start_inning', third_start_inning)
      )
    else '[]'::jsonb
  end
)
where position_changes = '[]'::jsonb
  and (second_position is not null or third_position is not null);

notify pgrst, 'reload schema';
