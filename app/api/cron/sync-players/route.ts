import { NextResponse, type NextRequest } from "next/server";
import { importFromOfficial } from "@/lib/actions/players";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  fetchRecruitments,
  filterActiveRecruitments,
  type Recruitment,
} from "@/lib/scraper/recruitments";
import { publicEnv } from "@/lib/env";
import { sendLineText } from "@/lib/line";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Vercel Hobby 上限

/**
 * 統合 Cron: 軽量モードで成績+順位+対戦募集を一括同期 (Hobby plan 60秒以内)
 * 個別ページ取得(紹介文・守備位置 5分処理)は別途手動で「公式から同期」ボタン経由。
 *
 * Vercel Hobby plan の制限(1日2 cron schedules)対策で 3つの cron を 1つに統合。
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

  const result = {
    sync: { ok: false, error: null as string | null },
    recruitments: { checked: 0, inserted: 0, saturday_new: 0, error: null as string | null },
    reminder: { created: 0, error: null as string | null },
    line: { sent: 0, error: null as string | null },
  };
  const newSaturdayRecruitments: Recruitment[] = [];

  // 1. 選手成績 + リーグ順位の軽量同期 (10〜20秒)
  try {
    await importFromOfficial("light");
    result.sync.ok = true;
  } catch (e) {
    result.sync.error = e instanceof Error ? e.message : String(e);
  }

  // 2. 対戦募集チェック (10秒以内)
  try {
    const all = await fetchRecruitments();
    const active = filterActiveRecruitments(all);
    const supabase = getSupabaseAdminClient();
    for (const r of active) {
      result.recruitments.checked += 1;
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
      result.recruitments.inserted += 1;
      if (r.is_saturday) {
        await supabase.from("notifications").insert({
          user_id: null,
          type: "recruitment",
          title: `🔔 ${r.game_date}(土) 対戦募集: ${r.posting_team ?? "?"}`,
          body: `${r.field ?? ""} ${r.start_time ?? ""}\n${r.detail.slice(0, 100)}`,
          link_url: `${publicEnv.siteUrl}/recruitments`,
        });
        result.recruitments.saturday_new += 1;
        newSaturdayRecruitments.push(r);
      }
    }
  } catch (e) {
    result.recruitments.error = e instanceof Error ? e.message : String(e);
  }

  // 2.5. LINE 通知: 新規土曜募集があれば 1 メッセージにまとめて送信
  if (newSaturdayRecruitments.length > 0) {
    try {
      const lines = newSaturdayRecruitments.map((r) => {
        const md = r.game_date.slice(5).replace("-", "/");
        const time = r.start_time ? ` ${r.start_time}〜` : "";
        const place = [r.ward, r.field].filter(Boolean).join(" ");
        return `📅 ${md}(土)${time}\n⚾ ${r.posting_team ?? "?"}\n${place ? `📍 ${place}` : ""}`.trim();
      });
      const header = `🔔 新しい土曜の対戦募集 (${newSaturdayRecruitments.length} 件)`;
      const footer = `\n${publicEnv.siteUrl}/recruitments`;
      const text = `${header}\n\n${lines.join("\n\n")}${footer}`;
      await sendLineText(text);
      result.line.sent = newSaturdayRecruitments.length;
    } catch (e) {
      result.line.error = e instanceof Error ? e.message : String(e);
    }
  }

  // 3. 成績入力リマインド (5秒以内)
  try {
    const supabase = getSupabaseAdminClient();
    const today = new Date();
    const todayIso = today.toISOString().slice(0, 10);
    const threeDaysAgo = new Date(today);
    threeDaysAgo.setDate(today.getDate() - 3);
    const threeDaysAgoIso = threeDaysAgo.toISOString().slice(0, 10);
    const { data: games } = await supabase
      .from("games")
      .select("id, game_date, opponent_name")
      .gte("game_date", threeDaysAgoIso)
      .lt("game_date", todayIso);
    for (const game of (games as { id: string; game_date: string; opponent_name: string | null }[]) ?? []) {
      const { count } = await supabase
        .from("game_stats")
        .select("*", { count: "exact", head: true })
        .eq("game_id", game.id);
      if ((count ?? 0) > 0) continue;
      const { data: existingNotif } = await supabase
        .from("notifications")
        .select("id")
        .eq("type", "stats_remind")
        .eq("link_url", `${publicEnv.siteUrl}/stats/input/${game.id}`)
        .gte("created_at", todayIso)
        .limit(1);
      if (existingNotif && existingNotif.length > 0) continue;
      await supabase.from("notifications").insert({
        user_id: null,
        type: "stats_remind",
        title: `成績入力リマインド: ${game.game_date} vs ${game.opponent_name ?? "未定"}`,
        body: `試合終了から日が経っています。スカイツリーグ管理画面への転記期限(3日以内)があるため、成績入力をお願いします。`,
        link_url: `${publicEnv.siteUrl}/stats/input/${game.id}`,
      });
      result.reminder.created += 1;
    }
  } catch (e) {
    result.reminder.error = e instanceof Error ? e.message : String(e);
  }

  return NextResponse.json({ ok: true, synced_at: new Date().toISOString(), result });
}
