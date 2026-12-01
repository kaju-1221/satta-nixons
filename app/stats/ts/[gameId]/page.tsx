import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import TsScorebook from "@/components/TsScorebook";
import { isManager } from "@/lib/lineup-generator";
import { TS_POSITION, type TsBatterData, type TsGameMeta, type TsPitcherData } from "@/lib/ts-league/codes";
import type { Game, Player } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function TsLeaguePage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  const supabase = getSupabaseServerClient();
  const [{ data: game }, { data: players }, { data: stats }, { data: lineups }, { data: innings }] = await Promise.all([
    supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
    supabase.from("players").select("id, name, stats_json").order("name"),
    supabase.from("game_stats").select("player_id, raw_form").eq("game_id", gameId),
    supabase.from("lineups").select("player_id, batting_order, position").eq("game_id", gameId),
    supabase.from("innings_score").select("inning").eq("game_id", gameId),
  ]);
  if (!game) notFound();
  const g = game as Game & { ts_meta?: TsGameMeta };
  const meta: TsGameMeta = g.ts_meta ?? {};
  const metaReady = "ts_meta" in (game as object);

  const lineupList = (lineups as { player_id: string; batting_order: number | null; position: string | null }[] | null) ?? [];
  const playerOpts = ((players as Pick<Player, "id" | "name" | "stats_json">[] | null) ?? [])
    .filter((p) => !isManager(p))
    .map((p) => {
      const l = lineupList.find((x) => x.player_id === p.id);
      return { id: p.id, name: p.name, pos: TS_POSITION[l?.position ?? ""] ?? 0, order: l?.batting_order ?? null };
    });

  const initialBatters: Record<string, TsBatterData> = {};
  const initialPitchers: Record<string, TsPitcherData> = {};
  for (const s of (stats as { player_id: string; raw_form: { ts?: TsBatterData; ts_p?: TsPitcherData } | null }[] | null) ?? []) {
    if (s.raw_form?.ts) initialBatters[s.player_id] = s.raw_form.ts;
    if (s.raw_form?.ts_p) initialPitchers[s.player_id] = s.raw_form.ts_p;
  }
  const maxInning = Math.max(7, ...((innings as { inning: number }[] | null) ?? []).map((i) => i.inning));
  const lastSent = meta.sent?.[meta.sent.length - 1];

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div className="flex gap-4 flex-wrap">
        <Link href={`/stats/input/${g.id}`} className="text-sm text-[var(--pawapro-navy)] underline font-bold">← 成績入力に戻る</Link>
        <Link href={`/schedule/${g.id}`} className="text-sm text-[var(--pawapro-navy)] underline font-bold">試合詳細</Link>
      </div>
      <header>
        <h1 className="bignum text-3xl mb-1">スカイツリーグに反映</h1>
        <p className="text-base text-zinc-700">{g.game_date} vs {g.opponent_name ?? "未定"}</p>
        <p className="text-sm text-zinc-600 mt-1">
          打席ごとの結果・投手・コメントをここで入れると、スカイツリーグの「試合結果・打撃・投手・コメント」の4画面にまとめて送れます。期限は試合日から3日以内です。
        </p>
        {lastSent && (
          <p className={`text-sm font-bold mt-2 ${lastSent.ok ? "text-emerald-700" : "text-red-700"}`}>
            前回の送信：{new Date(lastSent.at).toLocaleString("ja-JP")} {lastSent.ok ? "反映済み" : "一部失敗"}
          </p>
        )}
      </header>
      {!metaReady && (
        <div className="pawapro-panel p-4 text-sm font-bold text-red-700">
          データベースの準備がまだです。Supabase の SQL Editor で supabase/migrations/009_ts_league_sync.sql を実行してください(試合情報とコメントの保存に必要)。
        </div>
      )}
      <TsScorebook
        gameId={g.id}
        players={playerOpts}
        initialBatters={initialBatters}
        initialPitchers={initialPitchers}
        meta={meta}
        defaultInnings={maxInning}
      />
    </main>
  );
}
