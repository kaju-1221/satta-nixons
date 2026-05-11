"use client";

import { useState } from "react";
import type { GameStat } from "@/lib/types";

type Row = { player_name: string; stat: GameStat | undefined };
type Props = { rows: Row[] };

type BatterKey =
  | "name"
  | "plate_appearances"
  | "ab"
  | "hits"
  | "rbi"
  | "sb"
  | "default";
type PitcherKey =
  | "name"
  | "ip"
  | "er"
  | "runs_allowed"
  | "pitcher_so"
  | "pitcher_bb"
  | "hbp_allowed"
  | "pitcher_h"
  | "hr_allowed"
  | "default";

/** 入力済み成績の確認用テーブル(担当者がスカイツリーグ管理画面に転記する際に見る) */
export default function StatsTable({ rows }: Props) {
  const hasAny = rows.some((r) => r.stat);
  if (!hasAny) {
    return (
      <div className="pawapro-panel p-6 text-center text-base text-zinc-500">
        成績がまだ入力されていません。
      </div>
    );
  }

  const batters = rows.filter(
    (r) => (r.stat?.plate_appearances ?? 0) > 0 || (r.stat?.ab ?? 0) > 0
  );
  const pitchers = rows.filter((r) => (r.stat?.ip ?? 0) > 0);

  return (
    <div className="space-y-5">
      <BatterTable batters={batters} />
      <PitcherTable pitchers={pitchers} />
    </div>
  );
}

function BatterTable({ batters }: { batters: Row[] }) {
  const [sortKey, setSortKey] = useState<BatterKey>("default");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const sorted = [...batters].sort((a, b) => {
    if (sortKey === "default") return 0;
    if (sortKey === "name")
      return a.player_name.localeCompare(b.player_name, "ja");
    const av = (a.stat?.[sortKey as keyof GameStat] as number) ?? 0;
    const bv = (b.stat?.[sortKey as keyof GameStat] as number) ?? 0;
    return bv - av;
  });
  if (sortDir === "asc" && sortKey !== "default") sorted.reverse();

  const click = (k: BatterKey) => {
    if (sortKey === k) setSortDir(sortDir === "desc" ? "asc" : "desc");
    else {
      setSortKey(k);
      setSortDir("desc");
    }
  };

  return (
    <div>
      <h4 className="text-base font-extrabold text-[var(--pawapro-navy)] mb-2">
        打者成績
      </h4>
      <div className="pawapro-panel p-3 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b-2 border-zinc-300 text-zinc-600">
              <SortableTh active={sortKey === "name"} dir={sortDir} onClick={() => click("name")}>
                選手
              </SortableTh>
              <SortableTh
                active={sortKey === "plate_appearances"}
                dir={sortDir}
                onClick={() => click("plate_appearances")}
              >
                打席
              </SortableTh>
              <SortableTh
                active={sortKey === "ab"}
                dir={sortDir}
                onClick={() => click("ab")}
              >
                打数
              </SortableTh>
              <SortableTh
                active={sortKey === "hits"}
                dir={sortDir}
                onClick={() => click("hits")}
              >
                安打
              </SortableTh>
              <SortableTh
                active={sortKey === "rbi"}
                dir={sortDir}
                onClick={() => click("rbi")}
              >
                打点
              </SortableTh>
              <SortableTh
                active={sortKey === "sb"}
                dir={sortDir}
                onClick={() => click("sb")}
              >
                盗塁
              </SortableTh>
              <Th>打撃内容</Th>
              <Th>美技</Th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-3 text-zinc-400">
                  入力なし
                </td>
              </tr>
            ) : (
              sorted.map(({ player_name, stat }) => (
                <tr key={player_name} className="border-b border-zinc-100">
                  <Td bold>{player_name}</Td>
                  <Td>{stat?.plate_appearances ?? 0}</Td>
                  <Td>{stat?.ab ?? 0}</Td>
                  <Td>{stat?.hits ?? 0}</Td>
                  <Td>{stat?.rbi ?? 0}</Td>
                  <Td>{stat?.sb ?? 0}</Td>
                  <Td left>{stat?.batting_detail ?? "—"}</Td>
                  <Td left>{stat?.fielding_great ?? "—"}</Td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PitcherTable({ pitchers }: { pitchers: Row[] }) {
  const [sortKey, setSortKey] = useState<PitcherKey>("default");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const sorted = [...pitchers].sort((a, b) => {
    if (sortKey === "default") return 0;
    if (sortKey === "name")
      return a.player_name.localeCompare(b.player_name, "ja");
    const av = (a.stat?.[sortKey as keyof GameStat] as number) ?? 0;
    const bv = (b.stat?.[sortKey as keyof GameStat] as number) ?? 0;
    return bv - av;
  });
  if (sortDir === "asc" && sortKey !== "default") sorted.reverse();

  const click = (k: PitcherKey) => {
    if (sortKey === k) setSortDir(sortDir === "desc" ? "asc" : "desc");
    else {
      setSortKey(k);
      setSortDir("desc");
    }
  };

  return (
    <div>
      <h4 className="text-base font-extrabold text-[var(--pawapro-navy)] mb-2">
        投手成績
      </h4>
      <div className="pawapro-panel p-3 overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b-2 border-zinc-300 text-zinc-600">
              <SortableTh active={sortKey === "name"} dir={sortDir} onClick={() => click("name")}>
                選手
              </SortableTh>
              <SortableTh
                active={sortKey === "ip"}
                dir={sortDir}
                onClick={() => click("ip")}
              >
                IP
              </SortableTh>
              <SortableTh
                active={sortKey === "er"}
                dir={sortDir}
                onClick={() => click("er")}
              >
                自責
              </SortableTh>
              <SortableTh
                active={sortKey === "runs_allowed"}
                dir={sortDir}
                onClick={() => click("runs_allowed")}
              >
                失点
              </SortableTh>
              <SortableTh
                active={sortKey === "pitcher_so"}
                dir={sortDir}
                onClick={() => click("pitcher_so")}
              >
                奪三振
              </SortableTh>
              <SortableTh
                active={sortKey === "pitcher_bb"}
                dir={sortDir}
                onClick={() => click("pitcher_bb")}
              >
                与四球
              </SortableTh>
              <SortableTh
                active={sortKey === "hbp_allowed"}
                dir={sortDir}
                onClick={() => click("hbp_allowed")}
              >
                与死球
              </SortableTh>
              <SortableTh
                active={sortKey === "pitcher_h"}
                dir={sortDir}
                onClick={() => click("pitcher_h")}
              >
                被安打
              </SortableTh>
              <SortableTh
                active={sortKey === "hr_allowed"}
                dir={sortDir}
                onClick={() => click("hr_allowed")}
              >
                被本塁打
              </SortableTh>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center py-3 text-zinc-400">
                  入力なし
                </td>
              </tr>
            ) : (
              sorted.map(({ player_name, stat }) => (
                <tr key={player_name} className="border-b border-zinc-100">
                  <Td bold>{player_name}</Td>
                  <Td>{stat?.ip ?? 0}</Td>
                  <Td>{stat?.er ?? 0}</Td>
                  <Td>{stat?.runs_allowed ?? 0}</Td>
                  <Td>{stat?.pitcher_so ?? 0}</Td>
                  <Td>{stat?.pitcher_bb ?? 0}</Td>
                  <Td>{stat?.hbp_allowed ?? 0}</Td>
                  <Td>{stat?.pitcher_h ?? 0}</Td>
                  <Td>{stat?.hr_allowed ?? 0}</Td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SortableTh({
  active,
  dir,
  onClick,
  children,
}: {
  active: boolean;
  dir: "asc" | "desc";
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <th
      onClick={onClick}
      className={`px-2 py-1 text-center text-xs font-bold whitespace-nowrap cursor-pointer select-none ${
        active ? "text-[var(--pawapro-navy)]" : "hover:text-zinc-900"
      }`}
    >
      {children}
      {active && <span className="ml-0.5">{dir === "desc" ? "▼" : "▲"}</span>}
    </th>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="px-2 py-1 text-center text-xs font-bold whitespace-nowrap">
      {children}
    </th>
  );
}

function Td({
  children,
  bold,
  left,
}: {
  children: React.ReactNode;
  bold?: boolean;
  left?: boolean;
}) {
  return (
    <td
      className={`px-2 py-1 ${left ? "text-left" : "text-center"} ${bold ? "font-extrabold" : "tabular-nums"}`}
    >
      {children}
    </td>
  );
}
