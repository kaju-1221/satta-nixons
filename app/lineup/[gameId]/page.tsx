import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  autoGenerateLineup,
  clearLineup,
} from "@/lib/actions/lineups";
import LineupEditor from "@/components/LineupEditor";
import ShareLinkButton from "@/components/ShareLinkButton";
import { publicEnv } from "@/lib/env";
import type { Game, Player } from "@/lib/types";
import {
  isManager,
  type LineupRow,
  type Position,
  type PositionChange,
} from "@/lib/lineup-generator";

export const dynamic = "force-dynamic";

type LineupDbRow = {
  id: string;
  game_id: string;
  player_id: string;
  batting_order: number | null;
  position: string | null;
  innings_played: number | null;
  start_inning: number | null;
  end_inning: number | null;
  position_changes: PositionChange[] | null;
  // 旧データ(マイグレーション前に保存された行)用フォールバック
  second_position: string | null;
  second_start_inning: number | null;
  third_position: string | null;
  third_start_inning: number | null;
  pitcher_order: number | null;
};

/** position_changes があればそれを、無ければ旧 second_/third_ から組み立てる */
function readPositionChanges(r: LineupDbRow): PositionChange[] {
  if (Array.isArray(r.position_changes) && r.position_changes.length > 0) {
    return r.position_changes.map((c) => ({
      position: c.position,
      start_inning: c.start_inning ?? null,
    }));
  }
  const legacy: PositionChange[] = [];
  if (r.second_position) {
    legacy.push({
      position: r.second_position as Position,
      start_inning: r.second_start_inning,
    });
  }
  if (r.third_position) {
    legacy.push({
      position: r.third_position as Position,
      start_inning: r.third_start_inning,
    });
  }
  return legacy;
}

export default async function LineupPage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  const supabase = getSupabaseServerClient();

  const [{ data: game }, { data: players }, { data: lineup }, { data: attendances }] =
    await Promise.all([
      supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
      supabase.from("players").select("id, name, stats_json").order("name"),
      supabase
        .from("lineups")
        .select("*")
        .eq("game_id", gameId)
        .order("batting_order", { ascending: true, nullsFirst: false }),
      supabase
        .from("attendances")
        .select("player_id, status")
        .eq("game_id", gameId)
        .eq("status", "attending"),
    ]);

  if (!game) notFound();
  const g = game as Game;
  const playerList =
    (players as Pick<Player, "id" | "name" | "stats_json">[] | null) ?? [];
  const playerMap = new Map(playerList.map((p) => [p.id, p.name]));
  const lineupRows = (lineup as LineupDbRow[] | null) ?? [];
  const attendingIds = new Set(
    ((attendances as { player_id: string }[] | null) ?? []).map((a) => a.player_id)
  );
  const attendingCount = attendingIds.size;
  // オーダー作成画面の「選手を追加」の候補(マネージャーは除く。出席者を先に)
  const candidates = playerList
    .filter((p) => !isManager(p))
    .map((p) => ({ id: p.id, name: p.name, attending: attendingIds.has(p.id) }));
  const battingMode: "all" | "nine" =
    g.batting_mode === "nine" ? "nine" : "all";

  const initialRows: LineupRow[] = lineupRows.map((r) => ({
    player_id: r.player_id,
    player_name: playerMap.get(r.player_id) ?? "?",
    batting_order: r.batting_order,
    position: (r.position as Position | null) ?? "BENCH",
    innings_played: r.innings_played ?? 0,
    start_inning: r.start_inning,
    end_inning: r.end_inning,
    position_changes: readPositionChanges(r),
    pitcher_order: r.pitcher_order,
  }));

  const shareUrl = `${publicEnv.siteUrl}/lineup/${g.id}/share`;

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <Link
        href={`/schedule/${g.id}`}
        className="text-sm text-[var(--pawapro-navy)] underline font-bold"
      >
        ← 試合詳細に戻る
      </Link>

      <header>
        <h1 className="bignum text-3xl mb-1">オーダー作成</h1>
        <p className="text-base text-zinc-700">
          {formatDate(g.game_date)} vs {g.opponent_name ?? "未定"} ｜ 出席登録{" "}
          <span className="font-extrabold text-[var(--pawapro-navy)]">
            {attendingCount}
          </span>{" "}
          名
        </p>
      </header>

      {/* 操作: モード + 自動生成 + 共有 */}
      <div className="pawapro-panel p-4 space-y-3">
        <form action={autoGenerateLineup} className="flex items-end gap-3 flex-wrap">
          <input type="hidden" name="game_id" value={g.id} />
          <label className="block">
            <span className="text-sm font-bold text-zinc-700">打順モード</span>
            <select
              name="batting_mode"
              defaultValue={battingMode}
              className="mt-1 block rounded border-2 border-zinc-300 px-3 py-1.5 text-base font-bold"
            >
              <option value="all">全員打ち</option>
              <option value="nine">9人打ち</option>
            </select>
          </label>
          <button
            type="submit"
            className="bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-5 py-2 rounded-lg shadow hover:brightness-95"
          >
            ⚙ このモードで自動生成
          </button>
          {initialRows.length > 0 && (
            <ShareLinkButton url={shareUrl} />
          )}
        </form>
        {initialRows.length > 0 && (
          <div className="flex items-center gap-2 flex-wrap">
            <Link
              href={`/lineup/${g.id}/share`}
              target="_blank"
              className="text-sm underline text-[var(--pawapro-navy)] font-bold"
            >
              👀 共有ページをプレビュー
            </Link>
            <form action={clearLineup}>
              <input type="hidden" name="game_id" value={g.id} />
              <button
                type="submit"
                className="text-sm px-3 py-1.5 rounded border-2 border-red-300 text-red-700 hover:bg-red-50 font-bold"
              >
                🗑 オーダーをクリア
              </button>
            </form>
            <span className="text-xs text-zinc-500 ml-auto">
              現在のモード:{" "}
              <span className="font-bold">
                {battingMode === "nine" ? "9人打ち" : "全員打ち"}
              </span>
            </span>
          </div>
        )}
      </div>

      {initialRows.length === 0 && (
        <div className="pawapro-panel p-6 text-center text-base text-zinc-700">
          {attendingCount === 0
            ? "まだ出席者がいません。試合詳細ページで出欠を登録するか、下の「＋ 選手を追加」から手で入れてください。"
            : "オーダー未作成です。「⚙ このモードで自動生成」を押すか、下の「＋ 選手を追加」から手で入れてください。"}
        </div>
      )}
      <LineupEditor
        gameId={g.id}
        initialRows={initialRows}
        innings={7}
        battingMode={battingMode}
        candidates={candidates}
      />

      <details className="text-sm text-zinc-600">
        <summary className="cursor-pointer font-bold">自動生成のロジック</summary>
        <ul className="list-disc pl-5 mt-2 space-y-1 leading-relaxed">
          <li>
            出席者(⭕出席のみ、マネージャー除外)から優先度を計算:{" "}
            <b>出席率×0.5 + 打率×0.2 + OPS×0.15 + 盗塁×0.15</b>
          </li>
          <li>守備配置: 投手 → 捕手 → 内野 → 外野 → 残りはDH/控え</li>
          <li>
            全投手 <b>1人あたり最大3イニング</b>。残りは別投手で継投
          </li>
          <li>
            <b>全員打ち</b>: 守備に入った人 + 控え 全員に打順を振る
            <br />
            <b>9人打ち</b>: 守備に入った先頭9人だけ打順、それ以降は打順なし
          </li>
          <li>
            「出場〜退場」イニングは初期値 1〜末。途中交代がある場合は手動で調整
          </li>
        </ul>
      </details>
    </main>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()} (${"日月火水木金土"[d.getDay()]})`;
}
