import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { publicEnv } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * 試合翌日から3日間、成績未入力の選手にサイト内通知を作成する。
 * 認証なし運用なので player と user の対応はないため、通知は「全員宛て(user_id=null)」で1件作成。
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
    const supabase = getSupabaseAdminClient();
    const today = new Date();
    const todayIso = today.toISOString().slice(0, 10);
    const threeDaysAgo = new Date(today);
    threeDaysAgo.setDate(today.getDate() - 3);
    const threeDaysAgoIso = threeDaysAgo.toISOString().slice(0, 10);

    // 過去3日以内に終わった試合
    const { data: games } = await supabase
      .from("games")
      .select("id, game_date, opponent_name")
      .gte("game_date", threeDaysAgoIso)
      .lt("game_date", todayIso);

    const targets: { id: string; game_date: string; opponent_name: string | null }[] =
      (games as typeof targets) ?? [];

    let createdCount = 0;
    for (const game of targets) {
      // この試合に game_stats が0件 = 未入力扱い
      const { count } = await supabase
        .from("game_stats")
        .select("*", { count: "exact", head: true })
        .eq("game_id", game.id);
      if ((count ?? 0) > 0) continue;

      // 同じ試合の通知が今日すでに作られていないか確認(冪等)
      const { data: existing } = await supabase
        .from("notifications")
        .select("id")
        .eq("type", "stats_remind")
        .eq("link_url", `${publicEnv.siteUrl}/stats/input/${game.id}`)
        .gte("created_at", todayIso)
        .limit(1);
      if (existing && existing.length > 0) continue;

      await supabase.from("notifications").insert({
        user_id: null,
        type: "stats_remind",
        title: `成績入力リマインド: ${formatJ(game.game_date)} vs ${game.opponent_name ?? "未定"}`,
        body: `試合終了から日が経っています。スカイツリーグ管理画面への転記期限(3日以内)があるため、成績入力をお願いします。`,
        link_url: `${publicEnv.siteUrl}/stats/input/${game.id}`,
      });
      createdCount += 1;
    }

    return NextResponse.json({
      ok: true,
      checked: targets.length,
      created: createdCount,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

function formatJ(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()}(${"日月火水木金土"[d.getDay()]})`;
}
