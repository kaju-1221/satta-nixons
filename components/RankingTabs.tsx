"use client";

import { useState } from "react";
import type { Player, PlayerStats } from "@/lib/types";

type Tab = {
  key: keyof PlayerStats;
  label: string;
  format: (v: number) => string;
  /** 昇順(防御率は低いほうがトップ) */
  ascending?: boolean;
  /** 投手指標(規定到達は pitcher_qualified を見る) */
  pitcher?: boolean;
  /** タブカテゴリ */
  category: "rate" | "count";
};

const TABS: Tab[] = [
  // 率系(規定到達フィルタの意味あり)
  { key: "avg", label: "打率", format: (v) => v.toFixed(3), category: "rate" },
  { key: "ops", label: "OPS", format: (v) => v.toFixed(3), category: "rate" },
  { key: "obp", label: "出塁率", format: (v) => v.toFixed(3), category: "rate" },
  { key: "slg", label: "長打率", format: (v) => v.toFixed(3), category: "rate" },
  { key: "era", label: "防御率", format: (v) => v.toFixed(2), ascending: true, pitcher: true, category: "rate" },
  // 累計系
  { key: "hits", label: "安打", format: (v) => `${v} 本`, category: "count" },
  { key: "hr", label: "本塁打", format: (v) => `${v} 本`, category: "count" },
  { key: "rbi", label: "打点", format: (v) => `${v} 点`, category: "count" },
  { key: "sb", label: "盗塁", format: (v) => `${v} 個`, category: "count" },
  { key: "runs", label: "得点", format: (v) => `${v} 点`, category: "count" },
  { key: "wins", label: "勝利", format: (v) => `${v} 勝`, category: "count", pitcher: true },
  { key: "saves", label: "セーブ", format: (v) => `${v} S`, category: "count", pitcher: true },
];

export default function RankingTabs({ players }: { players: Player[] }) {
  const [activeKey, setActiveKey] = useState<Tab["key"]>(TABS[0].key);
  const tab = TABS.find((t) => t.key === activeKey) ?? TABS[0];

  const isRate = tab.category === "rate";

  const filterAndSort = (qualifiedOnly: boolean) =>
    [...players]
      .filter((p) => {
        const s = (p.stats_json as PlayerStats) ?? {};
        const v = s[tab.key];
        if (typeof v !== "number" || !Number.isFinite(v)) return false;
        if (isRate) {
          const isQ = tab.pitcher ? s.pitcher_qualified : s.qualified;
          if (qualifiedOnly && !isQ) return false;
          if (!qualifiedOnly && isQ) return false;
        }
        if (tab.ascending) return v >= 0;
        return v > 0;
      })
      .sort((a, b) => {
        const av = ((a.stats_json as PlayerStats)[tab.key] as number) ?? 0;
        const bv = ((b.stats_json as PlayerStats)[tab.key] as number) ?? 0;
        return tab.ascending ? av - bv : bv - av;
      })
      .slice(0, 5);

  // 率系: 規定到達 / 未満 の2つに分割表示
  // 累計系: 全選手1ランキング
  const qualifiedRanked = isRate ? filterAndSort(true) : [];
  const allRanked = isRate ? filterAndSort(false) : filterAndSort(true);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {TABS.map((t) => {
          const active = t.key === activeKey;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveKey(t.key)}
              className={`px-3 py-1.5 rounded-full text-sm font-bold transition ${
                active
                  ? "bg-[var(--pawapro-navy)] text-white shadow"
                  : "bg-white text-zinc-700 border-2 border-zinc-200 hover:bg-zinc-50"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {isRate ? (
        <>
          <div className="pawapro-panel p-4">
            <h3 className="text-sm font-extrabold text-[var(--pawapro-navy)] mb-2">
              {tab.label} ランキング(規定{tab.pitcher ? "投球回" : "打席"}到達者)
            </h3>
            <RankList ranked={qualifiedRanked} tab={tab} />
          </div>
          <div className="pawapro-panel p-4">
            <h3 className="text-sm font-extrabold text-zinc-700 mb-2">
              {tab.label} ランキング(規定{tab.pitcher ? "投球回" : "打席"}未満)
            </h3>
            <RankList ranked={allRanked} tab={tab} />
          </div>
        </>
      ) : (
        <div className="pawapro-panel p-4">
          <h3 className="text-sm font-extrabold text-[var(--pawapro-navy)] mb-2">
            {tab.label} 累計ランキング(全選手)
          </h3>
          <RankList ranked={allRanked} tab={tab} />
        </div>
      )}
    </div>
  );
}

function RankList({ ranked, tab }: { ranked: Player[]; tab: Tab }) {
  if (ranked.length === 0) {
    return <p className="text-sm text-zinc-400 py-2">データなし</p>;
  }
  return (
    <ol className="space-y-1.5">
      {ranked.map((p, i) => {
        const stats = (p.stats_json as PlayerStats) ?? {};
        const v = stats[tab.key] as number;
        return (
          <li
            key={p.id}
            className="flex items-center gap-2 border-b border-dashed border-zinc-200 last:border-0 py-1"
          >
            <span
              className={`font-extrabold w-6 text-center ${
                i === 0
                  ? "text-[var(--pawapro-gold2)] text-lg"
                  : i === 1
                    ? "text-zinc-500"
                    : "text-zinc-400 text-sm"
              }`}
            >
              {i + 1}
            </span>
            {p.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.photo_url}
                alt={p.name}
                className="w-9 h-9 rounded-full object-cover ring-1 ring-zinc-300"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-zinc-200" />
            )}
            <span className="font-bold flex-1 text-sm">{p.name}</span>
            <span className="font-display text-base text-[var(--pawapro-navy)] tabular-nums">
              {tab.format(v)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
