"use client";

import { useState } from "react";
import { setAttendance } from "@/lib/actions/attendances";

type Player = { id: string; name: string };
type Attendance = {
  game_id: string;
  player_id: string;
  status: "attending" | "absent" | "undecided";
};

type Props = {
  gameId: string;
  players: Player[];
  attendances: Attendance[];
};

export default function AttendanceSection({ gameId, players, attendances }: Props) {
  // 「自分」を選んでから出欠を登録するスタイル
  const [meId, setMeId] = useState<string>("");

  const attMap = new Map<string, Attendance["status"]>();
  for (const a of attendances) attMap.set(a.player_id, a.status);

  const counts = {
    attending: attendances.filter((a) => a.status === "attending").length,
    absent: attendances.filter((a) => a.status === "absent").length,
    undecided: attendances.filter((a) => a.status === "undecided").length,
  };

  return (
    <div className="space-y-4">
      {/* 自分を選択 */}
      <div className="pawapro-panel p-4">
        <label className="block">
          <span className="text-sm font-bold text-zinc-700">あなたは誰?</span>
          <select
            value={meId}
            onChange={(e) => setMeId(e.target.value)}
            className="mt-1 w-full rounded-lg border-2 border-zinc-300 px-3 py-2 text-base font-bold focus:outline-none focus:border-[var(--pawapro-navy)]"
          >
            <option value="">— 選んでください —</option>
            {players.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>

        {meId && (
          <div className="mt-3 grid grid-cols-3 gap-2">
            <StatusButton
              gameId={gameId}
              playerId={meId}
              status="attending"
              current={attMap.get(meId)}
              label="⭕ 出席"
              tone="green"
            />
            <StatusButton
              gameId={gameId}
              playerId={meId}
              status="absent"
              current={attMap.get(meId)}
              label="❌ 欠席"
              tone="red"
            />
            <StatusButton
              gameId={gameId}
              playerId={meId}
              status="undecided"
              current={attMap.get(meId)}
              label="🔺 未定"
              tone="amber"
            />
          </div>
        )}
      </div>

      {/* 出席率 */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <Tile label="出席" value={counts.attending} color="text-emerald-700" />
        <Tile label="欠席" value={counts.absent} color="text-red-700" />
        <Tile label="未定" value={counts.undecided} color="text-amber-700" />
      </div>

      {/* 全員のステータス */}
      <div className="pawapro-panel p-4">
        <h3 className="text-base font-extrabold text-[var(--pawapro-navy)] mb-2">
          メンバー出欠状況
        </h3>
        <ul className="divide-y divide-zinc-200">
          {players.length === 0 && (
            <li className="text-sm text-zinc-500 py-3">
              選手がまだ登録されていません。
            </li>
          )}
          {players.map((p) => (
            <li
              key={p.id}
              className="flex items-center justify-between py-2 text-base"
            >
              <span className="font-semibold">{p.name}</span>
              <span>{statusLabel(attMap.get(p.id))}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function StatusButton({
  gameId,
  playerId,
  status,
  current,
  label,
  tone,
}: {
  gameId: string;
  playerId: string;
  status: Attendance["status"];
  current: Attendance["status"] | undefined;
  label: string;
  tone: "green" | "red" | "amber";
}) {
  const active = current === status;
  const base = "py-2 rounded-lg font-extrabold text-base border-2";
  const color = active
    ? tone === "green"
      ? "bg-emerald-600 text-white border-emerald-700"
      : tone === "red"
        ? "bg-red-600 text-white border-red-700"
        : "bg-amber-500 text-white border-amber-600"
    : "bg-white text-zinc-700 border-zinc-300";
  return (
    <form action={setAttendance}>
      <input type="hidden" name="game_id" value={gameId} />
      <input type="hidden" name="player_id" value={playerId} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={`${base} ${color} w-full`}>
        {label}
      </button>
    </form>
  );
}

function Tile({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="pawapro-panel p-3">
      <p className="text-xs font-bold text-zinc-500">{label}</p>
      <p className={`bignum text-3xl ${color}`}>{value}</p>
    </div>
  );
}

function statusLabel(s: Attendance["status"] | undefined) {
  switch (s) {
    case "attending":
      return <span className="text-emerald-700 font-bold">⭕ 出席</span>;
    case "absent":
      return <span className="text-red-700 font-bold">❌ 欠席</span>;
    case "undecided":
      return <span className="text-amber-700 font-bold">🔺 未定</span>;
    default:
      return <span className="text-zinc-400">未登録</span>;
  }
}
