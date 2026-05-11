"use client";

import { useState } from "react";
import { saveInningsScore } from "@/lib/actions/stats";
import type { InningsScore } from "@/lib/types";

type Props = {
  gameId: string;
  initial: InningsScore[];
};

export default function InningsScoreEditor({ gameId, initial }: Props) {
  const initialMap = new Map(initial.map((i) => [i.inning, i]));
  const [maxInnings, setMaxInnings] = useState<number>(
    Math.max(9, ...initial.map((i) => i.inning))
  );
  const [our, setOur] = useState<Record<number, number>>(() => {
    const m: Record<number, number> = {};
    for (let i = 1; i <= maxInnings; i++) m[i] = initialMap.get(i)?.our_score ?? 0;
    return m;
  });
  const [opp, setOpp] = useState<Record<number, number>>(() => {
    const m: Record<number, number> = {};
    for (let i = 1; i <= maxInnings; i++) m[i] = initialMap.get(i)?.opp_score ?? 0;
    return m;
  });
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  // 先攻/後攻: true=Satta先攻(表に攻撃) / false=相手先攻
  const [ourFirst, setOurFirst] = useState<boolean>(true);

  const ourTotal = Object.values(our).reduce((s, v) => s + (v || 0), 0);
  const oppTotal = Object.values(opp).reduce((s, v) => s + (v || 0), 0);

  async function save() {
    setSaving(true);
    const fd = new FormData();
    fd.set("game_id", gameId);
    fd.set("max_innings", String(maxInnings));
    for (let i = 1; i <= maxInnings; i++) {
      fd.set(`our_inning_${i}`, String(our[i] ?? 0));
      fd.set(`opp_inning_${i}`, String(opp[i] ?? 0));
    }
    await saveInningsScore(fd);
    setSaving(false);
    setSavedAt(new Date());
  }

  function setVal(side: "our" | "opp", inning: number, value: string) {
    const num = Number(value) || 0;
    if (side === "our") setOur((p) => ({ ...p, [inning]: num }));
    else setOpp((p) => ({ ...p, [inning]: num }));
  }

  return (
    <div className="pawapro-panel p-5 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-lg font-extrabold text-[var(--pawapro-navy)]">
          🏟 イニング別スコア
        </h3>
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            onClick={() => setOurFirst(!ourFirst)}
            className="px-2 py-1 rounded border-2 border-[var(--pawapro-navy)] text-[var(--pawapro-navy)] hover:bg-zinc-100 font-bold text-xs"
          >
            ⇅ Satta {ourFirst ? "先攻" : "後攻"}
          </button>
          <button
            type="button"
            onClick={() => setMaxInnings(Math.max(1, maxInnings - 1))}
            className="px-2 py-1 rounded border-2 border-zinc-300 hover:bg-zinc-100 font-bold"
          >
            −
          </button>
          <span className="font-bold">{maxInnings}回まで</span>
          <button
            type="button"
            onClick={() => setMaxInnings(Math.min(12, maxInnings + 1))}
            className="px-2 py-1 rounded border-2 border-zinc-300 hover:bg-zinc-100 font-bold"
          >
            ＋
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="text-base">
          <thead>
            <tr>
              <th className="px-2 py-1 text-left text-sm">回</th>
              {Array.from({ length: maxInnings }, (_, i) => i + 1).map((i) => (
                <th key={i} className="px-1 py-1 text-center text-sm font-bold">
                  {i}
                </th>
              ))}
              <th className="px-3 py-1 text-center text-sm font-extrabold">
                計
              </th>
            </tr>
          </thead>
          <tbody>
            {(ourFirst
              ? ([
                  { side: "our", label: "Satta", state: our, total: ourTotal },
                  { side: "opp", label: "相手", state: opp, total: oppTotal },
                ] as const)
              : ([
                  { side: "opp", label: "相手", state: opp, total: oppTotal },
                  { side: "our", label: "Satta", state: our, total: ourTotal },
                ] as const)
            ).map(({ side, label, state, total }) => (
              <tr key={side} className="border-t border-zinc-200">
                <td className="px-2 py-1 font-extrabold whitespace-nowrap">
                  {label}
                </td>
                {Array.from({ length: maxInnings }, (_, i) => i + 1).map((i) => (
                  <td key={i} className="px-1 py-1">
                    <input
                      type="number"
                      min={0}
                      value={state[i] ?? 0}
                      onChange={(e) =>
                        setVal(side as "our" | "opp", i, e.target.value)
                      }
                      className="w-12 text-center rounded border-2 border-zinc-300 px-1 py-0.5 font-bold tabular-nums"
                    />
                  </td>
                ))}
                <td className="px-3 py-1 text-center bignum text-2xl">
                  {total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2 rounded-lg disabled:opacity-50"
        >
          {saving ? "保存中..." : "💾 イニングスコアを保存"}
        </button>
        {savedAt && (
          <span className="text-xs text-emerald-700 font-bold">
            ✅ {savedAt.toLocaleTimeString("ja-JP")} に保存
          </span>
        )}
      </div>
    </div>
  );
}
