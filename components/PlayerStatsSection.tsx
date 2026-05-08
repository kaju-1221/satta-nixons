"use client";

import { useState } from "react";
import PlayerStatsForm from "@/components/PlayerStatsForm";
import type { GameStat } from "@/lib/types";

type PlayerLite = { id: string; name: string; isPitcher?: boolean };

type Props = {
  gameId: string;
  players: PlayerLite[];
  stats: GameStat[];
};

/** 選手選択 → 個人別の打者/投手成績フォーム */
export default function PlayerStatsSection({ gameId, players, stats }: Props) {
  const [selectedId, setSelectedId] = useState<string>("");
  const statMap = new Map(stats.map((s) => [s.player_id, s]));
  const inputtedIds = new Set(stats.map((s) => s.player_id));

  const target = players.find((p) => p.id === selectedId);

  return (
    <div className="space-y-3">
      <div className="pawapro-panel p-4">
        <label className="block">
          <span className="text-sm font-bold text-zinc-700">選手を選択</span>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="mt-1 w-full rounded-lg border-2 border-zinc-300 px-3 py-2 text-base font-bold focus:outline-none focus:border-[var(--pawapro-navy)]"
          >
            <option value="">— 選んでください —</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {inputtedIds.has(p.id) ? "✅ " : ""}
                {p.name}
                {p.isPitcher ? " (投手)" : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-zinc-500 mt-2">
          ✅ は成績入力済み。入力済み{inputtedIds.size} / 全選手{players.length}名
        </p>
      </div>

      {target && (
        <PlayerStatsForm
          gameId={gameId}
          player={target}
          initial={statMap.get(target.id) ?? null}
          isPitcher={target.isPitcher}
        />
      )}
    </div>
  );
}
