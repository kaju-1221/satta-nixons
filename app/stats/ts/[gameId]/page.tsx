import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import TsScorebook from "@/components/TsScorebook";
import { isManager } from "@/lib/lineup-generator";
import { TS_POSITION, type TsBatterData, type TsGameMeta, type TsPitcherData } from "@/lib/ts-league/codes";
import type { Game, InningsScore, Player } from "@/lib/types";
import { LEGACY_COLS, toLegacy, type LegacyStat } from "@/lib/ts-league/legacy";

export const dynamic = "force-dynamic";

type LineupRow = {
  player_id: string;
  batting_order: number | null;
  position: string | null;
  pitcher_order: number | null;
  innings_played: number | null;
};

export default async function TsLeaguePage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  const supabase = getSupabaseServerClient();
  const [{ data: game }, { data: players }, { data: stats }, { data: lineups }, { data: innings }] = await Promise.all([
    supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
    supabase.from("players").select("id, name, stats_json").order("name"),
    supabase.from("game_stats").select(`player_id, raw_form, ${LEGACY_COLS}`).eq("game_id", gameId),
    supabase.from("lineups").select("player_id, batting_order, position, pitcher_order, innings_played").eq("game_id", gameId),
    supabase.from("innings_score").select("*").eq("game_id", gameId).order("inning"),
  ]);
  if (!game) notFound();
  const g = game as Game & { ts_meta?: TsGameMeta };
  const meta: TsGameMeta = g.ts_meta ?? {};
  const metaReady = "ts_meta" in (game as object);

  const lineupList = (lineups as LineupRow[] | null) ?? [];
  const playerOpts = ((players as Pick<Player, "id" | "name" | "stats_json">[] | null) ?? [])
    .filter((p) => !isManager(p))
    .map((p) => {
      const l = lineupList.find((x) => x.player_id === p.id);
      return { id: p.id, name: p.name, pos: TS_POSITION[l?.position ?? ""] ?? 0, order: l?.batting_order ?? null };
    });
  const known = new Set(playerOpts.map((p) => p.id));

  // オーダーの打順(打順のある人を1番から)
  const lineupBatOrder = lineupList
    .filter((l) => l.batting_order != null && known.has(l.player_id))
    .sort((a, b) => (a.batting_order ?? 0) - (b.batting_order ?? 0))
    .map((l) => l.player_id);
  // オーダーで決めた登板順(登板順か投球回のある人。なければ守備が投手の人)
  let lineupPitOrder = lineupList
    .filter((l) => known.has(l.player_id) && (l.pitcher_order != null || (l.innings_played ?? 0) >= 1))
    .sort((a, b) => (a.pitcher_order ?? 999) - (b.pitcher_order ?? 999) || (a.batting_order ?? 999) - (b.batting_order ?? 999))
    .map((l) => l.player_id);
  if (!lineupPitOrder.length) lineupPitOrder = lineupList.filter((l) => l.position === "P" && known.has(l.player_id)).map((l) => l.player_id);

  const initialBatters: Record<string, TsBatterData> = {};
  const initialPitchers: Record<string, TsPitcherData> = {};
  // 旧「成績入力」画面で入れた成績(打席ごとの記録がなく、合計と打席内容の文だけ)。消さずにそのまま見せる
  const legacy: Record<string, LegacyStat> = {};
  type StatRow = { player_id: string; raw_form: { ts?: TsBatterData; ts_p?: TsPitcherData } | null } & Record<string, unknown>;
  for (const s of (stats as unknown as StatRow[] | null) ?? []) {
    if (!known.has(s.player_id)) continue;
    if (s.raw_form?.ts) initialBatters[s.player_id] = s.raw_form.ts;
    if (s.raw_form?.ts_p) initialPitchers[s.player_id] = s.raw_form.ts_p;
    const l = toLegacy(s);
    const bat = l?.bat && !s.raw_form?.ts ? l.bat : null;
    const pit = l?.pit && !s.raw_form?.ts_p ? l.pit : null;
    if (bat || pit) legacy[s.player_id] = { bat, pit };
  }
  const legacyBat = Object.keys(legacy).filter((id) => legacy[id].bat);
  const legacyPit = Object.keys(legacy).filter((id) => legacy[id].pit);

  // 当日の並び：このページで保存した並びがあればそれ、なければオーダーどおり(+ オーダー外で成績が入っている人を後ろに)
  // 保存した並びにいない人でも成績が入っていれば末尾に出す(入力が見えなくならないように)
  const savedBat = meta.batOrder?.length ? meta.batOrder.filter((id) => known.has(id)) : lineupBatOrder;
  const batOrder = [...savedBat, ...Object.keys(initialBatters).filter((id) => !savedBat.includes(id))];
  for (const id of legacyBat) if (!batOrder.includes(id)) batOrder.push(id);
  const savedPit = meta.pitOrder?.length ? meta.pitOrder.filter((id) => known.has(id)) : lineupPitOrder;
  const pitOrder = [
        ...savedPit,
        ...Object.keys(initialPitchers)
          .filter((id) => !savedPit.includes(id))
          .sort((a, b) => initialPitchers[a].order - initialPitchers[b].order),
      ];
  for (const id of legacyPit) if (!pitOrder.includes(id)) pitOrder.push(id);

  const inningsList = (innings as InningsScore[] | null) ?? [];
  const lastSent = meta.sent?.[meta.sent.length - 1];

  return (
    <main className="max-w-5xl mx-auto px-4 py-6 space-y-6 min-w-0 overflow-x-clip">
      <Link href={`/schedule/${g.id}`} className="text-sm text-[var(--pawapro-navy)] underline font-bold">← 試合詳細に戻る</Link>
      <header>
        <h1 className="bignum text-3xl mb-1">成績入力(スカイツリーグに反映)</h1>
        <p className="text-base text-zinc-700">{g.game_date} vs {g.opponent_name ?? "未定"}</p>
        <p className="text-sm text-zinc-600 mt-1">
          打順どおりに並んでいます。自分の名前をタップして、打席ごとの結果を入れて「保存」を押してください。ここで入れた成績は、そのままスカイツリーグ(試合結果・打撃・投手・コメントの4画面)に送れます。期限は試合日から3日以内です。
        </p>
        {lastSent && (
          <p className={`text-sm font-bold mt-2 ${lastSent.ok ? "text-emerald-700" : "text-red-700"}`}>
            前回のスカイツリーグへの送信：{new Date(lastSent.at).toLocaleString("ja-JP")} {lastSent.ok ? "反映済み" : "一部失敗"}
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
        opponent={g.opponent_name ?? null}
        players={playerOpts}
        initialBatters={initialBatters}
        initialPitchers={initialPitchers}
        initialBatOrder={batOrder}
        initialPitOrder={pitOrder}
        meta={meta}
        innings={inningsList}
        legacy={legacy}
        legacyComment={g.final_comment ?? null}
      />
    </main>
  );
}
