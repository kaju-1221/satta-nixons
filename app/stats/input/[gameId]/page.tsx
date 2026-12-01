import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import PlayerStatsSection from "@/components/PlayerStatsSection";
import StatsTable from "@/components/StatsTable";
import InningsScoreEditor from "@/components/InningsScoreEditor";
import CommentGenerator from "@/components/CommentGenerator";
import type { Game, GameStat, InningsScore, Player } from "@/lib/types";
import { expandLegacyPositions } from "@/lib/positions";

export const dynamic = "force-dynamic";

export default async function StatsInputPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  const supabase = getSupabaseServerClient();

  const [
    { data: game },
    { data: players },
    { data: stats },
    { data: innings },
    { data: attendances },
    { data: lineups },
  ] = await Promise.all([
    supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
    supabase.from("players").select("*").order("name"),
    supabase.from("game_stats").select("*").eq("game_id", gameId),
    supabase.from("innings_score").select("*").eq("game_id", gameId).order("inning"),
    supabase
      .from("attendances")
      .select("player_id, status")
      .eq("game_id", gameId)
      .eq("status", "attending"),
    supabase
      .from("lineups")
      .select("player_id, batting_order")
      .eq("game_id", gameId)
      .order("batting_order", { ascending: true, nullsFirst: false }),
  ]);

  if (!game) notFound();
  const g = game as Game;
  const playerList = (players as Player[] | null) ?? [];
  const statsList = (stats as GameStat[] | null) ?? [];
  const inningsList = (innings as InningsScore[] | null) ?? [];

  const playerLite = playerList.map((p) => ({
    id: p.id,
    name: p.name,
    isPitcher: expandLegacyPositions(p.positions).includes("P"),
  }));

  const attendingIds = new Set(
    ((attendances as { player_id: string }[] | null) ?? []).map(
      (a) => a.player_id
    )
  );

  const statRowsForTable = playerList.map((p) => ({
    player_name: p.name,
    stat: statsList.find((s) => s.player_id === p.id),
  }));

  // オーダー順(打順 1, 2, 3, ...) で player_name を並べた配列
  const playerIdToName = new Map(playerList.map((p) => [p.id, p.name]));
  const lineupOrderNames = (
    (lineups as { player_id: string; batting_order: number | null }[] | null) ??
    []
  )
    .filter((l) => l.batting_order != null)
    .sort((a, b) => (a.batting_order ?? 999) - (b.batting_order ?? 999))
    .map((l) => playerIdToName.get(l.player_id))
    .filter((n): n is string => !!n);

  const inputCount = statsList.length;

  return (
    <main className="max-w-4xl mx-auto px-4 py-6 space-y-8">
      <Link
        href={`/schedule/${g.id}`}
        className="text-sm text-[var(--pawapro-navy)] underline font-bold"
      >
        ← 試合詳細に戻る
      </Link>

      <header>
        <h1 className="bignum text-3xl mb-1">成績入力</h1>
        <p className="text-base text-zinc-700">
          {formatDate(g.game_date)} vs {g.opponent_name ?? "未定"}
        </p>
        <Link
          href={`/stats/ts/${g.id}`}
          className="inline-block mt-3 bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-4 py-2 rounded-lg shadow hover:brightness-95"
        >
          ⚾ 打席ごとに入力してスカイツリーグに反映する
        </Link>
      </header>

      {/* 1. 個別選手成績入力 */}
      <section>
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          ① 選手の成績を入力
        </h2>
        <PlayerStatsSection
          gameId={g.id}
          players={playerLite}
          stats={statsList}
        />
      </section>

      {/* 2. 入力済み成績の確認テーブル(担当者がスカイツリーグに転記する際に見る) */}
      <section>
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          ② 入力済み成績(担当者の確認用)
        </h2>
        <p className="text-sm text-zinc-600 mb-2">
          スカイツリーグ管理画面に転記する用。{inputCount} 名分の成績が入力済みです。
        </p>
        <StatsTable rows={statRowsForTable} lineupOrder={lineupOrderNames} />
      </section>

      {/* 3. イニング別スコア */}
      <section>
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          ③ イニング別スコア
        </h2>
        <InningsScoreEditor gameId={g.id} initial={inningsList} />
      </section>

      {/* 4. 試合コメント生成 */}
      <section>
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          ④ 試合コメントを生成
        </h2>
        <CommentGenerator
          gameId={g.id}
          date={g.game_date}
          opponent={g.opponent_name}
          ourScore={g.our_score}
          oppScore={g.opp_score}
          initialComment={g.final_comment}
        />
      </section>
    </main>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()} (${"日月火水木金土"[d.getDay()]})`;
}
