"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

type GameMark = {
  id: string;
  game_date: string; // YYYY-MM-DD
  opponent_name?: string | null;
};

type Props = {
  games: GameMark[];
};

const WEEK = ["日", "月", "火", "水", "木", "金", "土"];

export default function MonthCalendar({ games }: Props) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-11

  const cells = useMemo(() => buildCells(year, month), [year, month]);

  const gamesByDate = useMemo(() => {
    const m = new Map<string, GameMark[]>();
    for (const g of games) {
      if (!m.has(g.game_date)) m.set(g.game_date, []);
      m.get(g.game_date)!.push(g);
    }
    return m;
  }, [games]);

  function shift(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 0) {
      m += 12;
      y -= 1;
    } else if (m > 11) {
      m -= 12;
      y += 1;
    }
    setMonth(m);
    setYear(y);
  }

  return (
    <div className="pawapro-panel p-4">
      {/* 月切替 */}
      <div className="flex items-center justify-between mb-3">
        <button
          onClick={() => shift(-1)}
          className="text-base px-3 py-1 rounded font-extrabold text-[var(--pawapro-navy)] hover:bg-zinc-100"
        >
          ← 前月
        </button>
        <p className="bignum text-2xl">
          {year}年 {month + 1}月
        </p>
        <button
          onClick={() => shift(1)}
          className="text-base px-3 py-1 rounded font-extrabold text-[var(--pawapro-navy)] hover:bg-zinc-100"
        >
          次月 →
        </button>
      </div>

      {/* 曜日ヘッダ */}
      <div className="grid grid-cols-7 text-center text-sm font-extrabold text-zinc-700 border-b-2 border-zinc-200 pb-1 mb-1">
        {WEEK.map((w, i) => (
          <div
            key={w}
            className={
              i === 0
                ? "text-[var(--pawapro-red)]"
                : i === 6
                  ? "text-[var(--pawapro-navy)]"
                  : ""
            }
          >
            {w}
          </div>
        ))}
      </div>

      {/* セル */}
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map(({ date, inMonth }, idx) => {
          const iso = toISO(date);
          const gs = gamesByDate.get(iso) ?? [];
          const isToday = sameDay(date, today);
          const dow = date.getDay();

          return (
            <div
              key={idx}
              className={`aspect-square rounded p-1 text-xs ${
                inMonth ? "bg-white" : "bg-zinc-50 text-zinc-400"
              } ${isToday ? "ring-2 ring-[var(--pawapro-gold)]" : ""}`}
            >
              <div
                className={`text-right font-bold ${
                  dow === 0
                    ? "text-[var(--pawapro-red)]"
                    : dow === 6
                      ? "text-[var(--pawapro-navy)]"
                      : ""
                }`}
              >
                {date.getDate()}
              </div>
              {gs.map((g) => (
                <Link
                  key={g.id}
                  href={`/schedule/${g.id}`}
                  className="block mt-0.5 truncate rounded bg-[var(--pawapro-navy)] text-white text-[10px] px-1 py-0.5 font-bold hover:bg-[var(--pawapro-navy2)]"
                  title={g.opponent_name ?? "試合"}
                >
                  ⚾ {g.opponent_name ?? "試合"}
                </Link>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function buildCells(year: number, month: number) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const startWeekday = first.getDay();
  const cells: { date: Date; inMonth: boolean }[] = [];

  // 前月の埋め
  for (let i = startWeekday - 1; i >= 0; i--) {
    cells.push({
      date: new Date(year, month, -i),
      inMonth: false,
    });
  }
  // 当月
  for (let d = 1; d <= last.getDate(); d++) {
    cells.push({ date: new Date(year, month, d), inMonth: true });
  }
  // 翌月の埋め(6行=42セル)
  while (cells.length < 42) {
    const d = cells.length - startWeekday - last.getDate() + 1;
    cells.push({ date: new Date(year, month + 1, d), inMonth: false });
  }
  return cells;
}

function toISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
