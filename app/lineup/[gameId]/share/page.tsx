import { notFound } from "next/navigation";
import Image from "next/image";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Game } from "@/lib/types";

export const dynamic = "force-dynamic";

type LineupRow = {
  id: string;
  player_id: string;
  batting_order: number | null;
  position: string | null;
  innings_played: number | null;
  start_inning: number | null;
  end_inning: number | null;
  second_position: string | null;
  second_start_inning: number | null;
  third_position: string | null;
  third_start_inning: number | null;
  pitcher_order: number | null;
};

export default async function LineupSharePage({
  params,
}: {
  params: Promise<{ gameId: string }>;
}) {
  const { gameId } = await params;
  const supabase = getSupabaseServerClient();

  const [
    { data: game },
    { data: players },
    { data: lineup },
  ] = await Promise.all([
    supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
    supabase.from("players").select("id, name"),
    supabase
      .from("lineups")
      .select("*")
      .eq("game_id", gameId)
      .order("batting_order", { ascending: true, nullsFirst: false }),
  ]);

  if (!game) notFound();
  const g = game as Game;
  const playerMap = new Map(
    (players as { id: string; name: string }[] | null)?.map((p) => [p.id, p.name]) ?? []
  );
  const rows = (lineup as LineupRow[] | null) ?? [];

  // 全員打ちでは「打順がある人 = スターティング」、控えは表示しない
  // 9人打ちでは打順1〜9 がスターティング、それ以外は控え
  const isAllBat = g.batting_mode === "all" || g.batting_mode == null;
  const startingRows = rows.filter((r) => r.batting_order != null);
  const benchRows = isAllBat
    ? []
    : rows.filter((r) => r.batting_order == null);
  const pitcherRows = rows
    .filter((r) => (r.innings_played || 0) >= 1)
    .sort(
      (a, b) =>
        (a.pitcher_order ?? 999) - (b.pitcher_order ?? 999) ||
        (b.innings_played || 0) - (a.innings_played || 0)
    );

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 space-y-6">
      <header className="pawapro-panel-dark p-5 text-center">
        <Image
          src="/logo.jpg"
          alt="Satta Nixons"
          width={64}
          height={64}
          className="rounded-full mx-auto ring-2 ring-[var(--pawapro-gold)]"
        />
        <p className="team-logo-text-sm text-2xl mt-2">SATTA NIXONS</p>
        <p className="text-sm text-zinc-100 mt-1">
          {formatDate(g.game_date)} vs {g.opponent_name ?? "未定"}
          {g.start_time ? ` ${g.start_time.slice(0, 5)}〜` : ""}
        </p>
      </header>

      {/* スターティング・オーダー */}
      <section>
        <h2 className="text-base sm:text-lg font-extrabold text-[var(--pawapro-navy)] mb-2">
          ⚾ スターティング・オーダー(
          {g.batting_mode === "nine" ? "9人打ち" : "全員打ち"})
        </h2>
        <div className="pawapro-panel p-2 sm:p-3">
          {startingRows.length === 0 ? (
            <p className="text-sm text-zinc-500 text-center py-3">
              オーダー未作成です。
            </p>
          ) : (
            <table className="w-full text-xs sm:text-sm table-fixed">
              <thead>
                <tr className="border-b-2 border-zinc-300 text-zinc-600 text-[11px] sm:text-xs">
                  <th className="py-1 w-7 text-center">#</th>
                  <th className="py-1 w-[60px] sm:w-[72px]">選手</th>
                  <th className="py-1 text-left">守備</th>
                  <th className="py-1 w-12 sm:w-16 text-center">出〜退</th>
                </tr>
              </thead>
              <tbody>
                {startingRows.map((r) => (
                  <tr key={r.id} className="border-b border-zinc-100">
                    <td className="py-1 text-center font-display text-base sm:text-xl text-[var(--pawapro-navy)]">
                      {r.batting_order}
                    </td>
                    <td className="py-1 font-bold truncate text-xs sm:text-sm">
                      {playerMap.get(r.player_id) ?? "?"}
                    </td>
                    <td className="py-1 text-left whitespace-nowrap">
                      <span
                        className={`inline-block min-w-[28px] px-1.5 py-0.5 rounded text-center font-extrabold text-[11px] sm:text-xs ${r.position === "BENCH" ? "bg-zinc-300 text-zinc-700" : "bg-[var(--pawapro-navy)] text-white"}`}
                      >
                        {r.position === "BENCH" ? "—" : r.position}
                      </span>
                      {r.second_position && (
                        <>
                          <span className="mx-0.5 text-zinc-400 text-[10px]">
                            →
                          </span>
                          <span className="inline-block min-w-[24px] px-1 py-0.5 rounded text-center bg-amber-500 text-white font-extrabold text-[11px]">
                            {r.second_position}
                          </span>
                          <span className="text-[10px] text-zinc-500 ml-0.5">
                            {r.second_start_inning ?? "—"}回〜
                          </span>
                        </>
                      )}
                      {r.third_position && (
                        <>
                          <span className="mx-0.5 text-zinc-400 text-[10px]">
                            →
                          </span>
                          <span className="inline-block min-w-[24px] px-1 py-0.5 rounded text-center bg-orange-600 text-white font-extrabold text-[11px]">
                            {r.third_position}
                          </span>
                          <span className="text-[10px] text-zinc-500 ml-0.5">
                            {r.third_start_inning ?? "—"}回〜
                          </span>
                        </>
                      )}
                    </td>
                    <td className="py-1 text-center text-[11px] sm:text-xs tabular-nums">
                      {r.start_inning ?? "1"}〜{r.end_inning ?? "末"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* 投手起用 */}
      {pitcherRows.length > 0 && (
        <section>
          <h2 className="text-base sm:text-lg font-extrabold text-[var(--pawapro-navy)] mb-2">
            🎯 投手起用
          </h2>
          <div className="pawapro-panel p-2 sm:p-3">
            <table className="w-full text-xs sm:text-sm table-fixed">
              <thead>
                <tr className="border-b-2 border-zinc-300 text-zinc-600 text-[11px] sm:text-xs">
                  <th className="py-1 text-left">投手</th>
                  <th className="py-1 w-14 sm:w-16 text-center">IP</th>
                  <th className="py-1 w-16 sm:w-20 text-center">登板〜退場</th>
                </tr>
              </thead>
              <tbody>
                {pitcherRows.map((r) => (
                  <tr key={r.id} className="border-b border-zinc-100">
                    <td className="py-1 font-bold truncate text-xs sm:text-sm">
                      {playerMap.get(r.player_id) ?? "?"}
                    </td>
                    <td className="py-1 text-center font-display text-sm sm:text-lg">
                      {r.innings_played}
                    </td>
                    <td className="py-1 text-center text-[11px] sm:text-xs tabular-nums">
                      {r.start_inning ?? "—"}〜{r.end_inning ?? "末"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 控え */}
      {benchRows.length > 0 && (
        <section>
          <h2 className="text-lg font-extrabold text-zinc-700 mb-2">
            控え / その他
          </h2>
          <div className="pawapro-panel p-4">
            <ul className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-base">
              {benchRows.map((r) => (
                <li key={r.id} className="font-bold">
                  · {playerMap.get(r.player_id) ?? "?"}
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <footer className="text-center text-xs text-zinc-400 pt-4">
        Satta Nixons チーム管理サイト
      </footer>
    </main>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()} (${"日月火水木金土"[d.getDay()]})`;
}
