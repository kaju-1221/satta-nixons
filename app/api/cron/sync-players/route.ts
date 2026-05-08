import { NextResponse, type NextRequest } from "next/server";
import { importFromOfficial } from "@/lib/actions/players";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5分まで(Vercel Pro推奨。Hobbyでは60秒制限あり)

/**
 * Vercel Cron から日次で呼ばれる: 公式サイトから選手プロフィール・成績・順位を一括同期。
 * 試合後の成績は スカイツリーグの集計に応じて(通常 試合の数日〜1週間後)自動反映される。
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
    await importFromOfficial();
    return NextResponse.json({ ok: true, synced_at: new Date().toISOString() });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
