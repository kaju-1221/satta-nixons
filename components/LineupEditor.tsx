"use client";

import { useState } from "react";
import { saveLineup } from "@/lib/actions/lineups";
import { POSITIONS, type Position, type LineupRow } from "@/lib/lineup-generator";

type Props = {
  gameId: string;
  initialRows: LineupRow[];
  innings: number;
  battingMode: "all" | "nine";
};

const ALL_POSITIONS: (Position | "BENCH")[] = [...POSITIONS, "BENCH"];

export default function LineupEditor({
  gameId,
  initialRows,
  innings,
  battingMode,
}: Props) {
  const [rows, setRows] = useState<LineupRow[]>(initialRows);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  function move(playerId: string, dir: -1 | 1) {
    const idx = rows.findIndex((r) => r.player_id === playerId);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= rows.length) return;
    const copy = [...rows];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setRows(reassignBattingOrder(copy, battingMode));
  }

  function changePosition(playerId: string, pos: Position | "BENCH") {
    setRows((prev) =>
      reassignBattingOrder(
        prev.map((r) =>
          r.player_id === playerId
            ? {
                ...r,
                position: pos,
                start_inning: pos === "BENCH" ? null : (r.start_inning ?? 1),
              }
            : r
        ),
        battingMode
      )
    );
  }

  function changeSecondPosition(
    playerId: string,
    pos: Position | "BENCH" | "NONE"
  ) {
    setRows((prev) =>
      prev.map((r) =>
        r.player_id === playerId
          ? {
              ...r,
              second_position: pos === "NONE" ? null : (pos as Position),
              second_start_inning:
                pos === "NONE" ? null : (r.second_start_inning ?? 4),
            }
          : r
      )
    );
  }

  function changeNumber(
    playerId: string,
    key:
      | "innings_played"
      | "start_inning"
      | "end_inning"
      | "second_start_inning",
    raw: string
  ) {
    const v = raw === "" ? null : Number(raw);
    setRows((prev) =>
      prev.map((r) =>
        r.player_id === playerId
          ? {
              ...r,
              [key]:
                key === "innings_played"
                  ? Number.isFinite(v as number)
                    ? (v as number)
                    : 0
                  : v,
            }
          : r
      )
    );
  }

  function movePitcher(playerId: string, dir: -1 | 1) {
    // pitcher_order の昇順で並んでいる投手陣のうち、対象を上下移動
    const pitchers = rows
      .filter((r) => (r.innings_played || 0) > 0)
      .sort(
        (a, b) =>
          (a.pitcher_order ?? 999) - (b.pitcher_order ?? 999) ||
          (b.innings_played || 0) - (a.innings_played || 0)
      );
    const idx = pitchers.findIndex((r) => r.player_id === playerId);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= pitchers.length) return;
    [pitchers[idx], pitchers[target]] = [pitchers[target], pitchers[idx]];
    pitchers.forEach((p, i) => (p.pitcher_order = i + 1));
    setRows((prev) =>
      prev.map((r) => {
        const found = pitchers.find((p) => p.player_id === r.player_id);
        return found ? { ...r, pitcher_order: found.pitcher_order } : r;
      })
    );
  }

  async function save() {
    setSaving(true);
    const fd = new FormData();
    fd.set("game_id", gameId);
    fd.set("payload", JSON.stringify(rows));
    await saveLineup(fd);
    setSaving(false);
    setSavedAt(new Date());
  }

  const totalIp = rows.reduce((sum, r) => sum + (r.innings_played || 0), 0);
  // 投手起用に表示する条件: 登板回数(IP)が 1 以上の選手のみ
  const pitcherRows = rows
    .filter((r) => (r.innings_played || 0) >= 1)
    .sort(
      (a, b) =>
        (a.pitcher_order ?? 999) - (b.pitcher_order ?? 999) ||
        (b.innings_played || 0) - (a.innings_played || 0)
    );

  return (
    <div className="space-y-4">
      {/* オーダー編集 */}
      <div className="pawapro-panel p-3 sm:p-4">
        <table className="w-full text-sm sm:text-base table-fixed">
          <thead>
            <tr className="text-left text-sm text-zinc-600 border-b-2 border-zinc-200">
              <th className="py-2 w-9 text-center">#</th>
              <th className="py-2 w-[68px] sm:w-auto">選手</th>
              <th className="py-2 w-14 sm:w-20 text-center">守備</th>
              <th className="py-2 w-16 sm:w-24 text-center">交代後</th>
              <th className="py-2 w-16 sm:w-24 text-center">出〜退</th>
              <th className="py-2 w-10 sm:w-14 text-center">IP</th>
              <th className="py-2 w-14 sm:w-20 text-center">並替</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.player_id} className="border-b border-zinc-100">
                <td className="py-2 font-display text-lg sm:text-xl text-[var(--pawapro-navy)] text-center">
                  {r.batting_order ?? "—"}
                </td>
                <td className="py-2 font-bold truncate text-sm sm:text-base">
                  {r.player_name}
                </td>
                <td className="py-2 text-center">
                  <select
                    value={r.position}
                    onChange={(e) =>
                      changePosition(
                        r.player_id,
                        e.target.value as Position | "BENCH"
                      )
                    }
                    className="w-full rounded border-2 border-zinc-300 px-1 py-1 text-sm font-bold"
                  >
                    {ALL_POSITIONS.map((p) => (
                      <option key={p} value={p}>
                        {p === "BENCH" ? "控" : p}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-2 text-center">
                  <select
                    value={r.second_position ?? "NONE"}
                    onChange={(e) =>
                      changeSecondPosition(
                        r.player_id,
                        e.target.value as Position | "BENCH" | "NONE"
                      )
                    }
                    disabled={r.position === "BENCH"}
                    className="w-full rounded border-2 border-zinc-300 px-0.5 py-1 text-xs font-bold"
                  >
                    <option value="NONE">—</option>
                    {ALL_POSITIONS.map((p) => (
                      <option key={p} value={p}>
                        {p === "BENCH" ? "控" : p}
                      </option>
                    ))}
                  </select>
                  {r.second_position && (
                    <input
                      type="number"
                      min={1}
                      max={innings}
                      value={r.second_start_inning ?? ""}
                      onChange={(e) =>
                        changeNumber(
                          r.player_id,
                          "second_start_inning",
                          e.target.value
                        )
                      }
                      className="mt-0.5 w-full rounded border-2 border-zinc-300 px-0.5 py-0.5 text-center font-bold tabular-nums text-xs"
                      placeholder="回"
                    />
                  )}
                </td>
                <td className="py-2 text-center">
                  <div className="flex items-center justify-center gap-0.5">
                    <input
                      type="number"
                      min={1}
                      max={innings}
                      value={r.start_inning ?? ""}
                      onChange={(e) =>
                        changeNumber(
                          r.player_id,
                          "start_inning",
                          e.target.value
                        )
                      }
                      className="w-6 sm:w-9 rounded border-2 border-zinc-300 px-0 py-0.5 text-center font-bold tabular-nums text-xs"
                      placeholder="1"
                      disabled={r.position === "BENCH"}
                    />
                    <span className="text-xs">〜</span>
                    <input
                      type="number"
                      min={1}
                      max={innings}
                      value={r.end_inning ?? ""}
                      onChange={(e) =>
                        changeNumber(r.player_id, "end_inning", e.target.value)
                      }
                      className="w-6 sm:w-9 rounded border-2 border-zinc-300 px-0 py-0.5 text-center font-bold tabular-nums text-xs"
                      placeholder="末"
                      disabled={r.position === "BENCH"}
                    />
                  </div>
                </td>
                <td className="py-2 text-center">
                  <input
                    type="number"
                    min={0}
                    max={innings}
                    step={1}
                    value={r.innings_played}
                    onChange={(e) =>
                      changeNumber(
                        r.player_id,
                        "innings_played",
                        e.target.value
                      )
                    }
                    className="w-8 sm:w-12 rounded border-2 border-zinc-300 px-0.5 py-1 text-center text-sm font-bold tabular-nums"
                  />
                </td>
                <td className="py-2 text-center whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => move(r.player_id, -1)}
                    className="px-1 py-0.5 text-sm font-bold border border-zinc-300 rounded mr-0.5 hover:bg-zinc-100"
                    aria-label="上へ"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    onClick={() => move(r.player_id, 1)}
                    className="px-1 py-0.5 text-sm font-bold border border-zinc-300 rounded hover:bg-zinc-100"
                    aria-label="下へ"
                  >
                    ▼
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 投手登板表 (順序変更可) */}
      <div className="pawapro-panel p-4">
        <h3 className="text-base font-extrabold text-[var(--pawapro-navy)] mb-2">
          🎯 投手起用(▲▼ で登板順を変更可)
        </h3>
        {pitcherRows.length === 0 ? (
          <p className="text-sm text-zinc-500">
            投手IPに数値が入っている選手がいません。上の表で投手のIPを入力してください。
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-zinc-600 border-b border-zinc-200">
                <th className="py-1 w-10 text-center">順</th>
                <th className="py-1">投手</th>
                <th className="py-1 w-20 text-center">登板回数</th>
                <th className="py-1 w-24 text-center">登板〜退場</th>
                <th className="py-1 w-16 text-center">並替</th>
              </tr>
            </thead>
            <tbody>
              {pitcherRows.map((r, i) => (
                <tr key={r.player_id} className="border-b border-zinc-100">
                  <td className="py-1 text-center font-extrabold text-[var(--pawapro-navy)]">
                    {i + 1}
                  </td>
                  <td className="py-1 font-bold">{r.player_name}</td>
                  <td className="py-1 text-center font-display text-lg">
                    {r.innings_played}
                  </td>
                  <td className="py-1 text-center text-sm">
                    {r.start_inning ?? "—"} 〜 {r.end_inning ?? "末"}
                  </td>
                  <td className="py-1 text-center whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => movePitcher(r.player_id, -1)}
                      className="px-1.5 py-0.5 text-sm font-bold border border-zinc-300 rounded mr-0.5 hover:bg-zinc-100"
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      onClick={() => movePitcher(r.player_id, 1)}
                      className="px-1.5 py-0.5 text-sm font-bold border border-zinc-300 rounded hover:bg-zinc-100"
                    >
                      ▼
                    </button>
                  </td>
                </tr>
              ))}
              <tr>
                <td colSpan={2} className="py-1 font-bold text-zinc-700">
                  合計
                </td>
                <td className="py-1 text-center font-display text-xl text-[var(--pawapro-navy)]">
                  {totalIp}
                </td>
                <td className="py-1 text-center text-xs text-zinc-500">
                  / {innings} イニング
                </td>
                <td></td>
              </tr>
            </tbody>
          </table>
        )}
      </div>

      <div className="flex items-center justify-end gap-3 flex-wrap">
        {savedAt && (
          <span className="text-xs text-emerald-700 font-bold">
            ✅ {savedAt.toLocaleTimeString("ja-JP")} に保存
          </span>
        )}
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2 rounded-lg disabled:opacity-50"
        >
          {saving ? "保存中..." : "💾 オーダーを保存"}
        </button>
      </div>
    </div>
  );
}

/** 打順を上から振り直す。全員打ちなら BENCH でも打順を維持、9人打ちなら BENCH は打順なし */
function reassignBattingOrder(
  rows: LineupRow[],
  mode: "all" | "nine"
): LineupRow[] {
  let bo = 1;
  return rows.map((r) => {
    if (mode === "all") {
      return { ...r, batting_order: bo++ };
    }
    return r.position === "BENCH"
      ? { ...r, batting_order: null }
      : { ...r, batting_order: bo++ };
  });
}
