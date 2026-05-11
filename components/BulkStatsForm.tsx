"use client";

import { useMemo, useState } from "react";
import { saveBulkPlayerStats } from "@/lib/actions/stats";
import type { GameStat } from "@/lib/types";

type PlayerLite = { id: string; name: string };

type Props = {
  gameId: string;
  players: PlayerLite[];
  stats: GameStat[];
  attendingIds: Set<string>;
};

type Row = {
  player_id: string;
  name: string;
  attending: boolean;
  // 打者
  plate_appearances: number;
  ab: number;
  hits: number;
  rbi: number;
  sb: number;
  batting_detail: string;
  fielding_great: string;
  // 投手
  ip: number;
  er: number;
  runs_allowed: number;
  pitcher_so: number;
  pitcher_bb: number;
  hbp_allowed: number;
  pitcher_h: number;
  hr_allowed: number;
};

type SortKey = "default" | "name" | "ab" | "hits" | "rbi" | "ip" | "input";
type SortDir = "asc" | "desc";

export default function BulkStatsForm({
  gameId,
  players,
  stats,
  attendingIds,
}: Props) {
  const statMap = new Map(stats.map((s) => [s.player_id, s]));

  const [rows, setRows] = useState<Row[]>(() =>
    players.map((p) => {
      const s = statMap.get(p.id);
      return {
        player_id: p.id,
        name: p.name,
        attending: attendingIds.has(p.id),
        plate_appearances: s?.plate_appearances ?? 0,
        ab: s?.ab ?? 0,
        hits: s?.hits ?? 0,
        rbi: s?.rbi ?? 0,
        sb: s?.sb ?? 0,
        batting_detail: s?.batting_detail ?? "",
        fielding_great: s?.fielding_great ?? "",
        ip: s?.ip ?? 0,
        er: s?.er ?? 0,
        runs_allowed: s?.runs_allowed ?? 0,
        pitcher_so: s?.pitcher_so ?? 0,
        pitcher_bb: s?.pitcher_bb ?? 0,
        hbp_allowed: s?.hbp_allowed ?? 0,
        pitcher_h: s?.pitcher_h ?? 0,
        hr_allowed: s?.hr_allowed ?? 0,
      };
    })
  );

  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("default");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  const ordered = useMemo(() => {
    const has = (r: Row) =>
      r.plate_appearances > 0 ||
      r.ab > 0 ||
      r.hits > 0 ||
      r.rbi > 0 ||
      r.sb > 0 ||
      r.ip > 0 ||
      (r.batting_detail ?? "").length > 0;
    const copy = [...rows];
    switch (sortKey) {
      case "name":
        copy.sort((a, b) => a.name.localeCompare(b.name, "ja"));
        break;
      case "ab":
        copy.sort((a, b) => b.ab - a.ab);
        break;
      case "hits":
        copy.sort((a, b) => b.hits - a.hits);
        break;
      case "rbi":
        copy.sort((a, b) => b.rbi - a.rbi);
        break;
      case "ip":
        copy.sort((a, b) => b.ip - a.ip);
        break;
      case "input":
        copy.sort((a, b) => Number(has(b)) - Number(has(a)));
        break;
      default:
        // 出席者を上に、その他を下
        copy.sort(
          (a, b) =>
            Number(b.attending) - Number(a.attending) ||
            a.name.localeCompare(b.name, "ja")
        );
    }
    if (sortDir === "asc") copy.reverse();
    return copy;
  }, [rows, sortKey, sortDir]);

  function update<K extends keyof Row>(playerId: string, key: K, value: Row[K]) {
    setRows((prev) =>
      prev.map((r) => (r.player_id === playerId ? { ...r, [key]: value } : r))
    );
  }

  async function save() {
    setSaving(true);
    const fd = new FormData();
    fd.set("game_id", gameId);
    fd.set(
      "payload",
      JSON.stringify(
        rows.map((r) => ({
          player_id: r.player_id,
          plate_appearances: r.plate_appearances || 0,
          ab: r.ab || 0,
          hits: r.hits || 0,
          rbi: r.rbi || 0,
          sb: r.sb || 0,
          batting_detail: r.batting_detail || null,
          fielding_great: r.fielding_great || null,
          ip: r.ip || 0,
          er: r.er || 0,
          runs_allowed: r.runs_allowed || 0,
          pitcher_so: r.pitcher_so || 0,
          pitcher_bb: r.pitcher_bb || 0,
          hbp_allowed: r.hbp_allowed || 0,
          pitcher_h: r.pitcher_h || 0,
          hr_allowed: r.hr_allowed || 0,
        }))
      )
    );
    await saveBulkPlayerStats(fd);
    setSaving(false);
    setSavedAt(new Date());
  }

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(sortDir === "desc" ? "asc" : "desc");
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  return (
    <div className="space-y-4">
      {/* ソート切替 */}
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <span className="text-zinc-600 font-bold">並び替え:</span>
        {(
          [
            ["default", "出席順"],
            ["name", "名前"],
            ["input", "入力済優先"],
            ["ab", "打数"],
            ["hits", "安打"],
            ["rbi", "打点"],
            ["ip", "投球回"],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => toggleSort(k)}
            className={`px-2 py-1 rounded font-bold ${
              sortKey === k
                ? "bg-[var(--pawapro-navy)] text-white"
                : "bg-white border border-zinc-300 text-zinc-700"
            }`}
          >
            {label}
            {sortKey === k && (sortDir === "desc" ? " ▼" : " ▲")}
          </button>
        ))}
      </div>

      {/* 打者成績 */}
      <div className="pawapro-panel p-3 overflow-x-auto">
        <h3 className="text-base font-extrabold text-[var(--pawapro-navy)] mb-2">
          打者成績
        </h3>
        <table className="min-w-full text-xs">
          <thead>
            <tr className="border-b-2 border-zinc-300 text-zinc-600">
              <th className="py-1 pr-2 text-left whitespace-nowrap">選手</th>
              <th className="py-1 px-1 text-center">打席</th>
              <th className="py-1 px-1 text-center">打数</th>
              <th className="py-1 px-1 text-center">安打</th>
              <th className="py-1 px-1 text-center">打点</th>
              <th className="py-1 px-1 text-center">盗塁</th>
              <th className="py-1 px-1 text-left">打撃内容</th>
              <th className="py-1 px-1 text-left">美技</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((r) => (
              <tr key={r.player_id} className="border-b border-zinc-100">
                <td className="py-1 pr-2 font-bold whitespace-nowrap">
                  {r.attending ? "⭕" : "·"} {r.name}
                </td>
                <NumCell
                  value={r.plate_appearances}
                  onChange={(v) => update(r.player_id, "plate_appearances", v)}
                />
                <NumCell
                  value={r.ab}
                  onChange={(v) => update(r.player_id, "ab", v)}
                />
                <NumCell
                  value={r.hits}
                  onChange={(v) => update(r.player_id, "hits", v)}
                />
                <NumCell
                  value={r.rbi}
                  onChange={(v) => update(r.player_id, "rbi", v)}
                />
                <NumCell
                  value={r.sb}
                  onChange={(v) => update(r.player_id, "sb", v)}
                />
                <TxtCell
                  value={r.batting_detail}
                  onChange={(v) => update(r.player_id, "batting_detail", v)}
                />
                <TxtCell
                  value={r.fielding_great}
                  onChange={(v) => update(r.player_id, "fielding_great", v)}
                />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 投手成績 */}
      <div className="pawapro-panel p-3 overflow-x-auto">
        <h3 className="text-base font-extrabold text-[var(--pawapro-navy)] mb-2">
          投手成績
        </h3>
        <table className="min-w-full text-xs">
          <thead>
            <tr className="border-b-2 border-zinc-300 text-zinc-600">
              <th className="py-1 pr-2 text-left whitespace-nowrap">選手</th>
              <th className="py-1 px-1 text-center">IP</th>
              <th className="py-1 px-1 text-center">自責</th>
              <th className="py-1 px-1 text-center">失点</th>
              <th className="py-1 px-1 text-center">奪三振</th>
              <th className="py-1 px-1 text-center">与四球</th>
              <th className="py-1 px-1 text-center">与死球</th>
              <th className="py-1 px-1 text-center">被安打</th>
              <th className="py-1 px-1 text-center">被本塁打</th>
            </tr>
          </thead>
          <tbody>
            {ordered.map((r) => (
              <tr key={r.player_id} className="border-b border-zinc-100">
                <td className="py-1 pr-2 font-bold whitespace-nowrap">
                  {r.attending ? "⭕" : "·"} {r.name}
                </td>
                <NumCell
                  step={0.1}
                  value={r.ip}
                  onChange={(v) => update(r.player_id, "ip", v)}
                />
                <NumCell
                  value={r.er}
                  onChange={(v) => update(r.player_id, "er", v)}
                />
                <NumCell
                  value={r.runs_allowed}
                  onChange={(v) => update(r.player_id, "runs_allowed", v)}
                />
                <NumCell
                  value={r.pitcher_so}
                  onChange={(v) => update(r.player_id, "pitcher_so", v)}
                />
                <NumCell
                  value={r.pitcher_bb}
                  onChange={(v) => update(r.player_id, "pitcher_bb", v)}
                />
                <NumCell
                  value={r.hbp_allowed}
                  onChange={(v) => update(r.player_id, "hbp_allowed", v)}
                />
                <NumCell
                  value={r.pitcher_h}
                  onChange={(v) => update(r.player_id, "pitcher_h", v)}
                />
                <NumCell
                  value={r.hr_allowed}
                  onChange={(v) => update(r.player_id, "hr_allowed", v)}
                />
              </tr>
            ))}
          </tbody>
        </table>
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
          className="bg-[var(--pawapro-navy)] text-white font-extrabold px-6 py-2.5 rounded-lg disabled:opacity-50"
        >
          {saving ? "保存中..." : "💾 全員分の成績を保存"}
        </button>
      </div>
    </div>
  );
}

function NumCell({
  value,
  onChange,
  step = 1,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
}) {
  return (
    <td className="py-1 px-0.5">
      <input
        type="number"
        min={0}
        step={step}
        value={value || ""}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
        className="w-12 rounded border-2 border-zinc-300 px-1 py-0.5 text-center text-xs font-bold tabular-nums"
      />
    </td>
  );
}

function TxtCell({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <td className="py-1 px-0.5">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-32 rounded border-2 border-zinc-300 px-1 py-0.5 text-xs"
      />
    </td>
  );
}
