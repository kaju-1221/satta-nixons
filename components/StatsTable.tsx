"use client";

import { useEffect, useState } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { GameStat } from "@/lib/types";

type Row = { player_name: string; stat: GameStat | undefined };
type Props = { rows: Row[]; lineupOrder?: string[] };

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
export default function StatsTable({ rows, lineupOrder = [] }: Props) {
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
      <p className="text-xs text-zinc-500">
        💡 列ヘッダクリックで並び替え、または各行の ⋮⋮ をドラッグで自由に順番変更
      </p>
      <BatterTable rows={batters} lineupOrder={lineupOrder} />
      <PitcherTable rows={pitchers} lineupOrder={lineupOrder} />
    </div>
  );
}

/** lineupOrder(打順)の順に rows を並べ替えた配列を返す */
function sortByLineup(rows: Row[], lineupOrder: string[]): Row[] {
  if (lineupOrder.length === 0) return rows;
  const lineupRank = new Map<string, number>();
  lineupOrder.forEach((name, i) => lineupRank.set(name, i));
  return [...rows].sort((a, b) => {
    const av = lineupRank.has(a.player_name)
      ? lineupRank.get(a.player_name)!
      : 9999;
    const bv = lineupRank.has(b.player_name)
      ? lineupRank.get(b.player_name)!
      : 9999;
    if (av === bv) return a.player_name.localeCompare(b.player_name, "ja");
    return av - bv;
  });
}

function useDndSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
}

function BatterTable({
  rows,
  lineupOrder,
}: {
  rows: Row[];
  lineupOrder: string[];
}) {
  const [order, setOrder] = useState<Row[]>(rows);
  const [sortKey, setSortKey] = useState<BatterKey>("default");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const sensors = useDndSensors();

  // rows が変わったら同期(他コンポーネントから更新時)
  useEffect(() => setOrder(rows), [rows]);

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setSortKey("default");
    setOrder((prev) => {
      const oldIdx = prev.findIndex((r) => r.player_name === active.id);
      const newIdx = prev.findIndex((r) => r.player_name === over.id);
      if (oldIdx < 0 || newIdx < 0) return prev;
      return arrayMove(prev, oldIdx, newIdx);
    });
  }

  const sorted =
    sortKey === "default"
      ? order
      : [...order].sort((a, b) => {
          if (sortKey === "name")
            return a.player_name.localeCompare(b.player_name, "ja");
          const av = (a.stat?.[sortKey as keyof GameStat] as number) ?? 0;
          const bv = (b.stat?.[sortKey as keyof GameStat] as number) ?? 0;
          return bv - av;
        });
  const finalRows =
    sortDir === "asc" && sortKey !== "default" ? [...sorted].reverse() : sorted;

  const click = (k: BatterKey) => {
    if (sortKey === k) setSortDir(sortDir === "desc" ? "asc" : "desc");
    else {
      setSortKey(k);
      setSortDir("desc");
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
        <h4 className="text-base font-extrabold text-[var(--pawapro-navy)]">
          打者成績
        </h4>
        {lineupOrder.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setSortKey("default");
              setOrder(sortByLineup(rows, lineupOrder));
            }}
            className="text-xs px-3 py-1 rounded bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold hover:brightness-95"
          >
            ⚾ オーダー順に並べる
          </button>
        )}
      </div>
      <div className="pawapro-panel p-3 overflow-x-auto">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b-2 border-zinc-300 text-zinc-600">
                <Th></Th>
                <SortableTh
                  active={sortKey === "name"}
                  dir={sortDir}
                  onClick={() => click("name")}
                >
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
            <SortableContext
              items={finalRows.map((r) => r.player_name)}
              strategy={verticalListSortingStrategy}
            >
              <tbody>
                {finalRows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-3 text-zinc-400">
                      入力なし
                    </td>
                  </tr>
                ) : (
                  finalRows.map((row) => (
                    <BatterSortableRow key={row.player_name} row={row} />
                  ))
                )}
              </tbody>
            </SortableContext>
          </table>
        </DndContext>
      </div>
    </div>
  );
}

function BatterSortableRow({ row }: { row: Row }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: row.player_name });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    background: isDragging ? "var(--pawapro-cream)" : undefined,
  };
  const stat = row.stat;
  return (
    <tr ref={setNodeRef} style={style} className="border-b border-zinc-100">
      <td className="px-1 py-1 text-center w-6">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label="ドラッグして並び替え"
          className="cursor-grab touch-none px-1 text-zinc-400 hover:text-zinc-700 active:cursor-grabbing"
        >
          ⋮⋮
        </button>
      </td>
      <Td bold>{row.player_name}</Td>
      <Td>{stat?.plate_appearances ?? 0}</Td>
      <Td>{stat?.ab ?? 0}</Td>
      <Td>{stat?.hits ?? 0}</Td>
      <Td>{stat?.rbi ?? 0}</Td>
      <Td>{stat?.sb ?? 0}</Td>
      <Td left>{stat?.batting_detail ?? "—"}</Td>
      <Td left>{stat?.fielding_great ?? "—"}</Td>
    </tr>
  );
}

function PitcherTable({
  rows,
  lineupOrder,
}: {
  rows: Row[];
  lineupOrder: string[];
}) {
  const [order, setOrder] = useState<Row[]>(rows);
  const [sortKey, setSortKey] = useState<PitcherKey>("default");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const sensors = useDndSensors();

  useEffect(() => setOrder(rows), [rows]);

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setSortKey("default");
    setOrder((prev) => {
      const oldIdx = prev.findIndex((r) => r.player_name === active.id);
      const newIdx = prev.findIndex((r) => r.player_name === over.id);
      if (oldIdx < 0 || newIdx < 0) return prev;
      return arrayMove(prev, oldIdx, newIdx);
    });
  }

  const sorted =
    sortKey === "default"
      ? order
      : [...order].sort((a, b) => {
          if (sortKey === "name")
            return a.player_name.localeCompare(b.player_name, "ja");
          const av = (a.stat?.[sortKey as keyof GameStat] as number) ?? 0;
          const bv = (b.stat?.[sortKey as keyof GameStat] as number) ?? 0;
          return bv - av;
        });
  const finalRows =
    sortDir === "asc" && sortKey !== "default" ? [...sorted].reverse() : sorted;

  const click = (k: PitcherKey) => {
    if (sortKey === k) setSortDir(sortDir === "desc" ? "asc" : "desc");
    else {
      setSortKey(k);
      setSortDir("desc");
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
        <h4 className="text-base font-extrabold text-[var(--pawapro-navy)]">
          投手成績
        </h4>
        {lineupOrder.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setSortKey("default");
              setOrder(sortByLineup(rows, lineupOrder));
            }}
            className="text-xs px-3 py-1 rounded bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold hover:brightness-95"
          >
            ⚾ オーダー順に並べる
          </button>
        )}
      </div>
      <div className="pawapro-panel p-3 overflow-x-auto">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b-2 border-zinc-300 text-zinc-600">
                <Th></Th>
                <SortableTh
                  active={sortKey === "name"}
                  dir={sortDir}
                  onClick={() => click("name")}
                >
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
            <SortableContext
              items={finalRows.map((r) => r.player_name)}
              strategy={verticalListSortingStrategy}
            >
              <tbody>
                {finalRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-3 text-zinc-400">
                      入力なし
                    </td>
                  </tr>
                ) : (
                  finalRows.map((row) => (
                    <PitcherSortableRow key={row.player_name} row={row} />
                  ))
                )}
              </tbody>
            </SortableContext>
          </table>
        </DndContext>
      </div>
    </div>
  );
}

function PitcherSortableRow({ row }: { row: Row }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: row.player_name });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    background: isDragging ? "var(--pawapro-cream)" : undefined,
  };
  const stat = row.stat;
  return (
    <tr ref={setNodeRef} style={style} className="border-b border-zinc-100">
      <td className="px-1 py-1 text-center w-6">
        <button
          type="button"
          {...attributes}
          {...listeners}
          aria-label="ドラッグして並び替え"
          className="cursor-grab touch-none px-1 text-zinc-400 hover:text-zinc-700 active:cursor-grabbing"
        >
          ⋮⋮
        </button>
      </td>
      <Td bold>{row.player_name}</Td>
      <Td>{stat?.ip ?? 0}</Td>
      <Td>{stat?.er ?? 0}</Td>
      <Td>{stat?.runs_allowed ?? 0}</Td>
      <Td>{stat?.pitcher_so ?? 0}</Td>
      <Td>{stat?.pitcher_bb ?? 0}</Td>
      <Td>{stat?.hbp_allowed ?? 0}</Td>
      <Td>{stat?.pitcher_h ?? 0}</Td>
      <Td>{stat?.hr_allowed ?? 0}</Td>
    </tr>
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

function Th({ children }: { children?: React.ReactNode }) {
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
