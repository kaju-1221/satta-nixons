"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  fetchRecruitments,
  filterActiveRecruitments,
  type Recruitment,
} from "@/lib/scraper/recruitments";
import { publicEnv } from "@/lib/env";
import { sendLineText, TS_TEAM_MAIN_URL } from "@/lib/line";

export type RefreshResult = {
  total: number;
  active: number;
  inserted: number;
  saturday_new: number;
  line_sent: number;
  line_error: string | null;
};

/**
 * 対戦募集を手動で取得して DB へ反映する。
 * /recruitments ページの「最新を取得」ボタンから呼ばれる。
 * 新規に追加された土曜募集があれば自分の LINE にも通知する。
 */
export async function refreshRecruitments(): Promise<RefreshResult> {
  const all = await fetchRecruitments();
  const active = filterActiveRecruitments(all);
  const supabase = getSupabaseAdminClient();
  let inserted = 0;
  let saturday_new = 0;
  const newSaturday: Recruitment[] = [];
  for (const r of active) {
    const { data: existing } = await supabase
      .from("recruitments")
      .select("id")
      .eq("game_date", r.game_date)
      .eq("opponent_name", r.posting_team ?? "")
      .limit(1);
    if (existing && existing.length > 0) continue;
    await supabase.from("recruitments").insert({
      game_date: r.game_date,
      opponent_name: r.posting_team,
      location: r.field,
      source_url: `${publicEnv.siteUrl}/recruitments`,
      raw_html: JSON.stringify(r),
    });
    inserted += 1;
    if (r.is_saturday) {
      saturday_new += 1;
      newSaturday.push(r);
    }
  }

  let line_sent = 0;
  let line_error: string | null = null;
  if (newSaturday.length > 0) {
    try {
      await sendLineText(buildLineMessage(newSaturday));
      line_sent = newSaturday.length;
    } catch (e) {
      line_error = e instanceof Error ? e.message : String(e);
    }
  }

  revalidatePath("/recruitments");
  return {
    total: all.length,
    active: active.length,
    inserted,
    saturday_new,
    line_sent,
    line_error,
  };
}

function buildLineMessage(items: Recruitment[]): string {
  const header = `🔔 新しい土曜の対戦募集 (${items.length} 件)`;
  const body = items
    .map((r) => {
      const md = r.game_date.slice(5).replace("-", "/");
      const time = r.start_time ? ` ${r.start_time}〜` : "";
      const place = [r.ward, r.field].filter(Boolean).join(" ");
      return `📅 ${md}(土)${time}\n⚾ ${r.posting_team ?? "?"}${place ? `\n📍 ${place}` : ""}`;
    })
    .join("\n\n");
  return `${header}\n\n${body}\n\n${TS_TEAM_MAIN_URL}`;
}
