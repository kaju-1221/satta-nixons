"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  fetchRecruitments,
  filterActiveRecruitments,
} from "@/lib/scraper/recruitments";
import { publicEnv } from "@/lib/env";

export type RefreshResult = {
  total: number;
  active: number;
  inserted: number;
  saturday_new: number;
};

/**
 * 対戦募集を手動で取得して DB へ反映する。
 * /recruitments ページの「最新を取得」ボタンから呼ばれる。
 */
export async function refreshRecruitments(): Promise<RefreshResult> {
  const all = await fetchRecruitments();
  const active = filterActiveRecruitments(all);
  const supabase = getSupabaseAdminClient();
  let inserted = 0;
  let saturday_new = 0;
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
    if (r.is_saturday) saturday_new += 1;
  }
  revalidatePath("/recruitments");
  return {
    total: all.length,
    active: active.length,
    inserted,
    saturday_new,
  };
}
