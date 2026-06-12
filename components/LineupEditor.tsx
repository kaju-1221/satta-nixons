"use client";

import { useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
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
import { saveLineup } from "@/lib/actions/lineups";
import {
  POSITIONS,
  type Position,
  type LineupRow,
} from "@/lib/lineup-generator";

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
  // 投手起用順序を独立した state で持つ(IP>=1 の選手の id を順番に保持)
  const [pitcherIdOrder, setPitcherIdOrder] = useState<string[]>(() =>
    initialRows
      .filter((r) => (r.innings_played || 0) >= 1)
      .sort(
        (a, b) =>
          (a.pitcher_order ?? 999) - (b.pitcher_order ?? 999) ||
          (a.batting_order ?? 999) - (b.batting_order ?? 999)
      )
      .map((r) => r.player_id)
  );

  // PointerSensor は mouse/touch/pen を統一して扱う。TouchSensor との併用は競合を起こすため
  // モバイルでも PointerSensor のみで運用する。
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setRows((prev) => {
      const oldIdx = prev.findIndex((r) => r.player_id === active.id);
      const newIdx = prev.findIndex((r) => r.player_id === over.id);
      if (oldIdx < 0 || newIdx < 0) return prev;
      return reassignBattingOrder(arrayMove(prev, oldIdx, newIdx), battingMode);
    });
  }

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
              ...(pos === "NONE"
                ? { third_position: null, third_start_inning: null }
                : {}),
            }
          : r
      )
    );
  }

  function changeThirdPosition(
    playerId: string,
    pos: Position | "BENCH" | "NONE"
  ) {
    setRows((prev) =>
      prev.map((r) =>
        r.player_id === playerId
          ? {
              ...r,
              third_position: pos === "NONE" ? null : (pos as Position),
              third_start_inning:
                pos === "NONE" ? null : (r.third_start_inning ?? 6),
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
      | "second_start_inning"
      | "third_start_inning",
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

  async function save() {
    setSaving(true);
    // 投手の表示順序を pitcher_order に焼き直して保存
    const pitcherOrderMap = new Map<string, number>();
    pitcherRows.forEach((r, i) => pitcherOrderMap.set(r.player_id, i + 1));
    const rowsToSave = rows.map((r) =>
      pitcherOrderMap.has(r.player_id)
        ? { ...r, pitcher_order: pitcherOrderMap.get(r.player_id)! }
        : { ...r, pitcher_order: null }
    );
    const fd = new FormData();
    fd.set("game_id", gameId);
    fd.set("payload", JSON.stringify(rowsToSave));
    await saveLineup(fd);
    setSaving(false);
    setSavedAt(new Date());
  }

  const totalIp = rows.reduce((sum, r) => sum + (r.innings_played || 0), 0);
  // 投手起用: pitcherIdOrder の順で並べる。
  // 新たに IP>=1 になった選手は末尾に追加、IP=0 になった選手は除外する。
  const eligiblePitchers = rows.filter((r) => (r.innings_played || 0) >= 1);
  const eligibleIds = new Set(eligiblePitchers.map((r) => r.player_id));
  const orderedIds = [
    ...pitcherIdOrder.filter((id) => eligibleIds.has(id)),
    ...eligiblePitchers
      .filter((r) => !pitcherIdOrder.includes(r.player_id))
      .map((r) => r.player_id),
  ];
  const pitcherRows = orderedIds
    .map((id) => eligiblePitchers.find((r) => r.player_id === id))
    .filter((r): r is LineupRow => r != null);

  return (
    <div className="space-y-4">
      <p className="text-xs text-zinc-500">
        💡 行の左端 ⋮⋮ をドラッグするか ▲▼ ボタンで並び替えできます
      </p>
      {/* オーダー編集 */}
      <div className="pawapro-panel p-3 sm:p-4">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <div className="overflow-x-auto">
          <table className="w-full text-sm sm:text-base table-fixed">
            <thead>
              <tr className="text-left text-sm text-zinc-600 border-b-2 border-zinc-200">
                <th className="py-2 w-5 sm:w-6"></th>
                <th className="py-2 w-7 sm:w-8 text-center">#</th>
                <th className="py-2 w-[64px] sm:w-auto">選手</th>
                <th className="py-2 w-12 sm:w-20 text-center">守備</th>
                <th className="py-2 w-14 sm:w-24 text-center">交代後</th>
                <th className="py-2 w-10 sm:w-16 text-center">投球回</th>
                <th className="py-2 w-9 sm:w-20 text-center">並替</th>
              </tr>
            </thead>
            <SortableContext
              items={rows.map((r) => r.player_id)}
              strategy={verticalListSortingStrategy}
            >
              <tbody>
                {rows.map((r) => (
                  <SortableRow
                    key={r.player_id}
                    r={r}
                    innings={innings}
                    onMove={move}
                    onChangePosition={changePosition}
                    onChangeSecondPosition={changeSecondPosition}
                    onChangeThirdPosition={changeThirdPosition}
                    onChangeNumber={changeNumber}
                  />
                ))}
              </tbody>
            </SortableContext>
          </table>
          </div>
        </DndContext>
      </div>

      {/* 投手登板表 */}
      <div className="pawapro-panel p-4">
        <h3 className="text-base font-extrabold text-[var(--pawapro-navy)] mb-2">
          🎯 投手起用 (行をドラッグ または ▲▼ で順序変更)
        </h3>
        {pitcherRows.length === 0 ? (
          <p className="text-sm text-zinc-500">
            投手IPに数値が入っている選手がいません。上の表で投手のIPを入力してください。
          </p>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handlePitcherDragEnd}
          >
            <div className="w-full text-sm">
              {/* ヘッダ */}
              <div className="grid grid-cols-[24px_32px_1fr_64px_56px] gap-1 items-center text-left text-xs text-zinc-600 border-b border-zinc-200 py-1">
                <div></div>
                <div className="text-center">順</div>
                <div>投手</div>
                <div className="text-center">投球回</div>
                <div className="text-center">並替</div>
              </div>
              <SortableContext
                items={pitcherRows.map((r) => r.player_id)}
                strategy={verticalListSortingStrategy}
              >
                <div>
                  {pitcherRows.map((r, i) => (
                    <PitcherSortableRow
                      key={r.player_id}
                      r={r}
                      orderNo={i + 1}
                      onMove={movePitcherDir}
                    />
                  ))}
                </div>
              </SortableContext>
              {/* 合計行 (SortableContext の外に出す) */}
              <div className="grid grid-cols-[24px_32px_1fr_64px_56px] gap-1 items-center py-1 border-t border-zinc-200">
                <div></div>
                <div></div>
                <div className="font-bold text-zinc-700">合計</div>
                <div className="text-center font-display text-xl text-[var(--pawapro-navy)]">
                  {totalIp}{" "}
                  <span className="text-xs text-zinc-500">/ {innings}</span>
                </div>
                <div></div>
              </div>
            </div>
          </DndContext>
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

  function movePitcherDir(playerId: string, dir: -1 | 1) {
    // pitcherRows は新規投手も含む最新の表示順 (pitcherIdOrder + 未登録投手の末尾追加)
    const currentOrder = pitcherRows.map((r) => r.player_id);
    const idx = currentOrder.indexOf(playerId);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= currentOrder.length) return;
    const next = [...currentOrder];
    [next[idx], next[target]] = [next[target], next[idx]];
    setPitcherIdOrder(next);
  }

  function handlePitcherDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const currentOrder = pitcherRows.map((r) => r.player_id);
    const oldIdx = currentOrder.indexOf(String(active.id));
    const newIdx = currentOrder.indexOf(String(over.id));
    if (oldIdx < 0 || newIdx < 0) return;
    setPitcherIdOrder(arrayMove(currentOrder, oldIdx, newIdx));
  }
}

/* ===== Pitcher Sortable Row ====================================== */

function PitcherSortableRow({
  r,
  orderNo,
  onMove,
}: {
  r: LineupRow;
  orderNo: number;
  onMove: (id: string, dir: -1 | 1) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: r.player_id });
  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    background: isDragging ? "var(--pawapro-cream)" : undefined,
  };
  // ▲▼ボタンはドラッグ開始を抑止する (capture phase で止めて PointerSensor まで届かないように)
  const stopDrag = (e: ReactPointerEvent) => {
    e.stopPropagation();
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className="grid grid-cols-[24px_32px_1fr_64px_56px] gap-1 items-center border-b border-zinc-100 py-1 cursor-grab touch-none active:cursor-grabbing select-none"
    >
      <div className="text-center text-zinc-400" aria-hidden>
        ⋮⋮
      </div>
      <div className="text-center font-extrabold text-[var(--pawapro-navy)]">
        {orderNo}
      </div>
      <div className="font-bold truncate">{r.player_name}</div>
      <div className="text-center font-display text-lg">
        {r.innings_played}
      </div>
      <div className="text-center whitespace-nowrap">
        <button
          type="button"
          onPointerDownCapture={stopDrag}
          onClick={(e) => {
            e.stopPropagation();
            onMove(r.player_id, -1);
          }}
          className="px-2 py-1 text-sm font-bold border border-zinc-300 rounded mr-0.5 hover:bg-zinc-100"
          aria-label="上へ"
        >
          ▲
        </button>
        <button
          type="button"
          onPointerDownCapture={stopDrag}
          onClick={(e) => {
            e.stopPropagation();
            onMove(r.player_id, 1);
          }}
          className="px-2 py-1 text-sm font-bold border border-zinc-300 rounded hover:bg-zinc-100"
          aria-label="下へ"
        >
          ▼
        </button>
      </div>
    </div>
  );
}

/* ===== Sortable Row ============================================== */

type RowProps = {
  r: LineupRow;
  innings: number;
  onMove: (id: string, dir: -1 | 1) => void;
  onChangePosition: (id: string, pos: Position | "BENCH") => void;
  onChangeSecondPosition: (
    id: string,
    pos: Position | "BENCH" | "NONE"
  ) => void;
  onChangeThirdPosition: (
    id: string,
    pos: Position | "BENCH" | "NONE"
  ) => void;
  onChangeNumber: (
    id: string,
    key:
      | "innings_played"
      | "start_inning"
      | "end_inning"
      | "second_start_inning"
      | "third_start_inning",
    raw: string
  ) => void;
};

function SortableRow({
  r,
  innings,
  onMove,
  onChangePosition,
  onChangeSecondPosition,
  onChangeThirdPosition,
  onChangeNumber,
}: RowProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: r.player_id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    background: isDragging ? "var(--pawapro-cream)" : undefined,
  };

  return (
    <tr
      ref={setNodeRef}
      style={style}
      className="border-b border-zinc-100"
    >
      <td className="py-2 text-center">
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
            onChangePosition(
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
            onChangeSecondPosition(
              r.player_id,
              e.target.value as Position | "BENCH" | "NONE"
            )
          }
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
              onChangeNumber(
                r.player_id,
                "second_start_inning",
                e.target.value
              )
            }
            className="mt-0.5 w-full rounded border-2 border-zinc-300 px-0.5 py-0.5 text-center font-bold tabular-nums text-xs"
            placeholder="回"
          />
        )}
        {r.second_position && (
          <>
            <select
              value={r.third_position ?? "NONE"}
              onChange={(e) =>
                onChangeThirdPosition(
                  r.player_id,
                  e.target.value as Position | "BENCH" | "NONE"
                )
              }
              className="mt-1 w-full rounded border-2 border-zinc-300 px-0.5 py-0.5 text-xs font-bold"
            >
              <option value="NONE">—</option>
              {ALL_POSITIONS.map((p) => (
                <option key={p} value={p}>
                  {p === "BENCH" ? "控" : p}
                </option>
              ))}
            </select>
            {r.third_position && (
              <input
                type="number"
                min={1}
                max={innings}
                value={r.third_start_inning ?? ""}
                onChange={(e) =>
                  onChangeNumber(
                    r.player_id,
                    "third_start_inning",
                    e.target.value
                  )
                }
                className="mt-0.5 w-full rounded border-2 border-zinc-300 px-0.5 py-0.5 text-center font-bold tabular-nums text-xs"
                placeholder="回"
              />
            )}
          </>
        )}
      </td>
      <td className="py-2 text-center">
        <input
          type="number"
          min={0}
          max={innings}
          step={1}
          value={r.innings_played}
          onChange={(e) =>
            onChangeNumber(r.player_id, "innings_played", e.target.value)
          }
          className="w-10 sm:w-12 rounded border-2 border-zinc-300 px-0.5 py-1 text-center text-sm font-bold tabular-nums"
        />
      </td>
      <td className="py-2">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-0.5">
          <button
            type="button"
            onClick={() => onMove(r.player_id, -1)}
            className="px-1 py-0.5 text-xs sm:text-sm font-bold leading-none border border-zinc-300 rounded hover:bg-zinc-100"
            aria-label="上へ"
          >
            ▲
          </button>
          <button
            type="button"
            onClick={() => onMove(r.player_id, 1)}
            className="px-1 py-0.5 text-xs sm:text-sm font-bold leading-none border border-zinc-300 rounded hover:bg-zinc-100"
            aria-label="下へ"
          >
            ▼
          </button>
        </div>
      </td>
    </tr>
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
