import type { SupabaseClient } from "@supabase/supabase-js";
import type { Recruitment } from "@/lib/scraper/recruitments";
import { publicEnv } from "@/lib/env";

/**
 * 対戦募集を「日付・募集チーム・開始時刻・球場」で重複チェックし、新しいものだけ保存する。
 * 同じチームが同じ日に時間や球場を変えて複数出した募集も、別の募集として残す。
 * DB の一意制約 (game_date, opponent_name, source_url) に当たらないよう、
 * source_url の末尾に時刻と球場を付ける(追加の SQL は不要)。
 * 新しく保存したときだけ true を返す。
 */
export async function insertRecruitmentIfNew(
  supabase: SupabaseClient,
  r: Recruitment
): Promise<boolean> {
  const { data: existing } = await supabase
    .from("recruitments")
    .select("location, raw_html")
    .eq("game_date", r.game_date)
    .eq("opponent_name", r.posting_team ?? "");

  const rows = (existing as { location: string | null; raw_html: string | null }[] | null) ?? [];
  const same = rows.some((row) => {
    let startTime: string | null = null;
    try {
      startTime = row.raw_html ? (JSON.parse(row.raw_html).start_time ?? null) : null;
    } catch {
      startTime = null;
    }
    return (row.location ?? null) === (r.field ?? null) && startTime === (r.start_time ?? null);
  });
  if (same) return false;

  const key = `${r.start_time ?? ""}@${r.field ?? ""}`;
  const { error } = await supabase.from("recruitments").insert({
    game_date: r.game_date,
    opponent_name: r.posting_team,
    location: r.field,
    source_url: `${publicEnv.siteUrl}/recruitments#${encodeURIComponent(key)}`,
    raw_html: JSON.stringify(r),
  });
  return !error;
}
