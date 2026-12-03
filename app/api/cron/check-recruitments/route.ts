import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  fetchRecruitments,
  filterActiveRecruitments,
} from "@/lib/scraper/recruitments";
import { publicEnv } from "@/lib/env";
import { insertRecruitmentIfNew } from "@/lib/recruitments-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 日次で対戦募集をチェックし、新規の土曜募集を見つけたら通知を作る。
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  if (!secret) {
    return NextResponse.json(
      { error: "CRON_SECRET not configured" },
      { status: 500 }
    );
  }
  if (auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const all = await fetchRecruitments();
    const active = filterActiveRecruitments(all);

    const supabase = getSupabaseAdminClient();
    let inserted = 0;
    let saturdayNew = 0;

    for (const r of active) {
      // 重複チェック: 日付・募集チーム・開始時刻・球場がすべて同じものだけを重複とみなす
      const isNew = await insertRecruitmentIfNew(supabase, r);
      if (!isNew) continue;
      inserted += 1;

      // 土曜の新規募集なら通知
      if (r.is_saturday) {
        await supabase.from("notifications").insert({
          user_id: null,
          type: "recruitment",
          title: `${r.game_date}(土) 対戦募集: ${r.posting_team ?? "?"}`,
          body: `${r.field ?? ""} ${r.start_time ?? ""}\n${r.detail.slice(0, 100)}`,
          link_url: `${publicEnv.siteUrl}/recruitments`,
        });
        saturdayNew += 1;
      }
    }

    return NextResponse.json({
      ok: true,
      total: all.length,
      active: active.length,
      inserted,
      saturday_new: saturdayNew,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
