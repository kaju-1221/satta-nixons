"use client";

import { useState } from "react";
import { savePlayerStats, deletePlayerStats } from "@/lib/actions/stats";
import type { GameStat } from "@/lib/types";

type Props = {
  gameId: string;
  player: { id: string; name: string };
  initial?: GameStat | null;
  isPitcher?: boolean;
  onSaved?: () => void;
};

export default function PlayerStatsForm({
  gameId,
  player,
  initial,
  isPitcher = false,
  onSaved,
}: Props) {
  const [tab, setTab] = useState<"batter" | "pitcher">(
    isPitcher ? "pitcher" : "batter"
  );
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    const fd = new FormData(e.currentTarget);
    fd.set("game_id", gameId);
    fd.set("player_id", player.id);
    await savePlayerStats(fd);
    setSaving(false);
    setSavedAt(new Date());
    onSaved?.();
  }

  async function handleDelete() {
    if (!confirm(`${player.name} の成績を削除しますか?`)) return;
    const fd = new FormData();
    fd.set("game_id", gameId);
    fd.set("player_id", player.id);
    await deletePlayerStats(fd);
    onSaved?.();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="pawapro-panel p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="bignum text-2xl">{player.name}</h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("batter")}
            className={`px-3 py-1 rounded font-bold text-sm ${
              tab === "batter"
                ? "bg-[var(--pawapro-navy)] text-white"
                : "bg-zinc-100 text-zinc-700"
            }`}
          >
            打者
          </button>
          <button
            type="button"
            onClick={() => setTab("pitcher")}
            className={`px-3 py-1 rounded font-bold text-sm ${
              tab === "pitcher"
                ? "bg-[var(--pawapro-navy)] text-white"
                : "bg-zinc-100 text-zinc-700"
            }`}
          >
            投手
          </button>
        </div>
      </div>

      {tab === "batter" ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <NumField name="plate_appearances" label="打席" defaultValue={initial?.plate_appearances} />
          <NumField name="ab" label="打数" defaultValue={initial?.ab} />
          <NumField name="hits" label="安打" defaultValue={initial?.hits} />
          <NumField name="rbi" label="打点" defaultValue={initial?.rbi} />
          <NumField name="sb" label="盗塁" defaultValue={initial?.sb} />
          <div className="col-span-2 sm:col-span-3">
            <TextField
              name="batting_detail"
              label="打撃内容(右安打、二ゴロ など)"
              defaultValue={initial?.batting_detail ?? ""}
            />
          </div>
          <div className="col-span-2 sm:col-span-3">
            <TextField
              name="fielding_great"
              label="美技(守備時)"
              defaultValue={initial?.fielding_great ?? ""}
            />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <NumField name="ip" label="イニング" defaultValue={initial?.ip} step={0.1} />
          <NumField name="er" label="自責点" defaultValue={initial?.er} />
          <NumField name="runs_allowed" label="失点" defaultValue={initial?.runs_allowed} />
          <NumField name="pitcher_so" label="奪三振" defaultValue={initial?.pitcher_so} />
          <NumField name="pitcher_bb" label="与四球" defaultValue={initial?.pitcher_bb} />
          <NumField name="hbp_allowed" label="与死球" defaultValue={initial?.hbp_allowed} />
          <NumField name="pitcher_h" label="被安打" defaultValue={initial?.pitcher_h} />
          <NumField name="hr_allowed" label="被本塁打" defaultValue={initial?.hr_allowed} />
        </div>
      )}

      {/* 隠しフィールドで他カテゴリの値も持ち越し(打者タブ保存時に投手成績を消さない) */}
      {tab === "batter" && initial && (
        <>
          <input type="hidden" name="ip" value={initial.ip ?? 0} />
          <input type="hidden" name="er" value={initial.er ?? 0} />
          <input type="hidden" name="runs_allowed" value={initial.runs_allowed ?? 0} />
          <input type="hidden" name="pitcher_so" value={initial.pitcher_so ?? 0} />
          <input type="hidden" name="pitcher_bb" value={initial.pitcher_bb ?? 0} />
          <input type="hidden" name="hbp_allowed" value={initial.hbp_allowed ?? 0} />
          <input type="hidden" name="pitcher_h" value={initial.pitcher_h ?? 0} />
          <input type="hidden" name="hr_allowed" value={initial.hr_allowed ?? 0} />
        </>
      )}
      {tab === "pitcher" && initial && (
        <>
          <input type="hidden" name="plate_appearances" value={initial.plate_appearances ?? 0} />
          <input type="hidden" name="ab" value={initial.ab ?? 0} />
          <input type="hidden" name="hits" value={initial.hits ?? 0} />
          <input type="hidden" name="rbi" value={initial.rbi ?? 0} />
          <input type="hidden" name="sb" value={initial.sb ?? 0} />
          <input type="hidden" name="batting_detail" value={initial.batting_detail ?? ""} />
          <input type="hidden" name="fielding_great" value={initial.fielding_great ?? ""} />
        </>
      )}

      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={saving}
          className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2 rounded-lg disabled:opacity-50"
        >
          {saving ? "保存中..." : "💾 保存"}
        </button>
        {initial && (
          <button
            type="button"
            onClick={handleDelete}
            className="px-3 py-2 rounded-lg border-2 border-red-300 text-red-700 font-bold hover:bg-red-50"
          >
            🗑 この選手の成績を削除
          </button>
        )}
        {savedAt && (
          <span className="text-xs text-emerald-700 font-bold ml-auto">
            ✅ {savedAt.toLocaleTimeString("ja-JP")} に保存
          </span>
        )}
      </div>
    </form>
  );
}

function NumField({
  name,
  label,
  defaultValue,
  step = 1,
}: {
  name: string;
  label: string;
  defaultValue?: number | null;
  step?: number;
}) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-zinc-700">{label}</span>
      <input
        type="number"
        name={name}
        step={step}
        min={0}
        defaultValue={defaultValue ?? ""}
        className="mt-1 w-full rounded border-2 border-zinc-300 px-3 py-1.5 text-base font-bold tabular-nums text-center focus:outline-none focus:border-[var(--pawapro-navy)]"
      />
    </label>
  );
}

function TextField({
  name,
  label,
  defaultValue,
}: {
  name: string;
  label: string;
  defaultValue?: string;
}) {
  return (
    <label className="block">
      <span className="text-xs font-bold text-zinc-700">{label}</span>
      <input
        type="text"
        name={name}
        defaultValue={defaultValue}
        className="mt-1 w-full rounded border-2 border-zinc-300 px-3 py-1.5 text-base focus:outline-none focus:border-[var(--pawapro-navy)]"
      />
    </label>
  );
}
