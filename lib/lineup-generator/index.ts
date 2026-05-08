import type { Player, PlayerStats } from "@/lib/types";
import { expandLegacyPositions } from "@/lib/positions";

export type AttendanceStatus = "attending" | "absent" | "undecided";

export type AttendanceRow = {
  game_id: string;
  player_id: string;
  status: AttendanceStatus;
};

export const POSITIONS = [
  "P",
  "C",
  "1B",
  "2B",
  "3B",
  "SS",
  "LF",
  "CF",
  "RF",
  "DH",
] as const;
export type Position = (typeof POSITIONS)[number] | "BENCH";

export type LineupRow = {
  player_id: string;
  player_name: string;
  batting_order: number | null; // null は控え
  position: Position;
  innings_played: number; // 投手の場合のイニング数
  start_inning: number | null; // 出場開始イニング(null は出ていない)
  end_inning: number | null; // 退場イニング(null は試合終了まで)
  second_position: Position | null; // 1回目の交代後守備位置
  second_start_inning: number | null; // 1回目の交代イニング
  third_position: Position | null; // 2回目の交代後守備位置
  third_start_inning: number | null; // 2回目の交代イニング
  pitcher_order: number | null; // 投手登板順 (null は投手以外 or 自動)
};

export type BattingMode = "all" | "nine";

export type GeneratorInput = {
  players: Player[];
  attendances: AttendanceRow[];
  attendanceRates: Map<string, number>; // 過去の出席率(0-1)
  innings?: number; // デフォルト7
  pitcherMaxInnings?: number; // 投手制限選手の上限(デフォルト3)
  battingMode?: BattingMode; // 'all'=全員打ち / 'nine'=9人打ち
};

export type GeneratorOutput = {
  rows: LineupRow[];
  pitcherRotation: { player_id: string; player_name: string; innings: number }[];
  warnings: string[];
};

/** 公式の大分類ポジション → 守備位置候補 */
const INFIELD: Position[] = ["1B", "2B", "3B", "SS"];
const OUTFIELD: Position[] = ["LF", "CF", "RF"];

/**
 * 自動オーダー生成
 *  - 出席率 x 0.7 + 打率 x 0.3 で優先度
 *  - 投手 → 捕手 → 内野 → 外野 → 残りはDH or BENCH
 *  - 投手制限あり選手は最大 pitcherMaxInnings イニング、足りなければ別の投手で繋ぐ
 *  - 打順 = 優先度順(編集前提)
 */
export function generateLineup(input: GeneratorInput): GeneratorOutput {
  const attendingIds = new Set(
    input.attendances.filter((a) => a.status === "attending").map((a) => a.player_id)
  );
  const attending = input.players.filter((p) => attendingIds.has(p.id));

  // 優先度スコア — 規定打席到達を優先 + 出席率 + 各種成績の総合
  const maxHits = Math.max(
    1,
    ...attending.map((p) => (p.stats_json as PlayerStats)?.hits ?? 0)
  );
  const maxRbi = Math.max(
    1,
    ...attending.map((p) => (p.stats_json as PlayerStats)?.rbi ?? 0)
  );
  const maxHr = Math.max(
    1,
    ...attending.map((p) => (p.stats_json as PlayerStats)?.hr ?? 0)
  );
  const maxSb = Math.max(
    1,
    ...attending.map((p) => (p.stats_json as PlayerStats)?.sb ?? 0)
  );

  const scoreOf = (p: Player) => {
    const rate = input.attendanceRates.get(p.id) ?? 0.5;
    const s = (p.stats_json as PlayerStats) ?? {};
    const avg = typeof s.avg === "number" ? s.avg : 0;
    const ops = typeof s.ops === "number" ? s.ops : 0;
    const hits = typeof s.hits === "number" ? s.hits : 0;
    const rbi = typeof s.rbi === "number" ? s.rbi : 0;
    const hr = typeof s.hr === "number" ? s.hr : 0;
    const sb = typeof s.sb === "number" ? s.sb : 0;

    // 各成績を 0-1 に正規化(チーム内最大値で割る)
    const hitsN = hits / maxHits;
    const rbiN = rbi / maxRbi;
    const hrN = hr / maxHr;
    const sbN = sb / maxSb;

    // 規定打席到達ボーナス
    const qBonus = s.qualified ? 0.3 : 0;

    // 加重スコア(合計1.0前後 + ボーナス)
    const stat =
      avg * 0.25 +
      ops * 0.5 + // OPS は 0〜2程度。重みを大きめに
      hitsN * 0.1 +
      rbiN * 0.05 +
      hrN * 0.05 +
      sbN * 0.05;

    return rate * 0.4 + stat * 0.6 + qBonus;
  };
  const sorted = [...attending].sort((a, b) => scoreOf(b) - scoreOf(a));

  // 守備位置の割り当て
  const placement = new Map<Position, Player>();
  const used = new Set<string>();

  function placeFirstWhere(
    candidates: Player[],
    posList: Position[]
  ) {
    for (const pos of posList) {
      if (placement.has(pos)) continue;
      const c = candidates.find((p) => !used.has(p.id));
      if (!c) return;
      placement.set(pos, c);
      used.add(c.id);
    }
  }

  // 各選手の守備位置を 9ポジション展開しておく
  const expanded = new Map<string, Set<string>>();
  for (const p of sorted) {
    expanded.set(p.id, new Set(expandLegacyPositions(p.positions)));
  }
  const can = (p: Player, code: string) => expanded.get(p.id)?.has(code) ?? false;

  // 投手
  const pitchers = sorted.filter((p) => can(p, "P"));
  if (pitchers.length > 0) placeFirstWhere(pitchers, ["P"]);

  // 捕手
  const catchers = sorted.filter((p) => can(p, "C"));
  placeFirstWhere(catchers, ["C"]);

  // 内野(ポジション別に最も適した人をマッチング)
  for (const pos of INFIELD) {
    if (placement.has(pos)) continue;
    const c = sorted.find((p) => !used.has(p.id) && can(p, pos));
    if (c) {
      placement.set(pos, c);
      used.add(c.id);
    }
  }

  // 外野
  for (const pos of OUTFIELD) {
    if (placement.has(pos)) continue;
    const c = sorted.find((p) => !used.has(p.id) && can(p, pos));
    if (c) {
      placement.set(pos, c);
      used.add(c.id);
    }
  }

  // 不足する守備を「投手・捕手以外」の残りで埋める
  for (const pos of [...INFIELD, ...OUTFIELD] as Position[]) {
    if (placement.has(pos)) continue;
    const c = sorted.find(
      (p) => !used.has(p.id) && !can(p, "P") && !can(p, "C")
    );
    if (c) {
      placement.set(pos, c);
      used.add(c.id);
    }
  }

  // それでも空きがあれば誰でも入れる
  for (const pos of POSITIONS) {
    if (placement.has(pos)) continue;
    const c = sorted.find((p) => !used.has(p.id));
    if (c) {
      placement.set(pos, c);
      used.add(c.id);
    }
  }

  // DH (残りで打率最高)
  if (!placement.has("DH")) {
    const c = sorted.find((p) => !used.has(p.id));
    if (c) {
      placement.set("DH", c);
      used.add(c.id);
    }
  }

  // 投手継投: 守備位置に P を持つ選手は全員 rotation に入れる(IP=0 でも入れる)
  // 投手制限ありの選手は最大 maxIp イニングまで
  const innings = input.innings ?? 7;
  const maxIp = input.pitcherMaxInnings ?? 3;
  const rotation: GeneratorOutput["pitcherRotation"] = [];
  let remainIp = innings;

  const mainP = placement.get("P");
  const orderedPitchers = mainP
    ? [mainP, ...pitchers.filter((p) => p.id !== mainP.id)]
    : [...pitchers];

  for (const p of orderedPitchers) {
    let ip = 0;
    if (remainIp > 0) {
      ip = p.is_pitcher_limited ? Math.min(maxIp, remainIp) : remainIp;
    }
    rotation.push({ player_id: p.id, player_name: p.name, innings: ip });
    remainIp -= ip;
  }
  // 投手不足の場合は警告のみ(野手から強制起用しない)

  // 行を構築
  const playing: LineupRow[] = [];
  const benched: LineupRow[] = [];
  for (const p of sorted) {
    const pos =
      ([...placement.entries()].find(([_, pl]) => pl.id === p.id)?.[0] as
        | Position
        | undefined) ?? "BENCH";
    const ip = rotation.find((r) => r.player_id === p.id)?.innings ?? 0;
    const rotationIdx = rotation.findIndex((r) => r.player_id === p.id);
    const baseRow: LineupRow = {
      player_id: p.id,
      player_name: p.name,
      batting_order: 0, // 後で振り直し
      position: pos,
      innings_played: ip,
      start_inning: pos === "BENCH" ? null : 1,
      end_inning: null,
      second_position: null,
      second_start_inning: null,
      third_position: null,
      third_start_inning: null,
      pitcher_order: rotationIdx >= 0 ? rotationIdx + 1 : null,
    };
    if (pos === "BENCH") benched.push({ ...baseRow, batting_order: null });
    else playing.push(baseRow);
  }

  // 打順を振る
  const mode: BattingMode = input.battingMode ?? "all";
  const ordered: LineupRow[] = [];
  if (mode === "nine") {
    // 9人打ち: 守備に入った先頭9人(優先度順)を打順 1〜9。残りは控え扱い
    let bo = 1;
    for (const r of playing) {
      if (bo <= 9) {
        r.batting_order = bo++;
      } else {
        r.batting_order = null;
      }
      ordered.push(r);
    }
    for (const r of benched) ordered.push(r);
  } else {
    // 全員打ち: 守備 + 控え 全員に打順 1〜N
    let bo = 1;
    for (const r of [...playing, ...benched]) {
      r.batting_order = bo++;
      ordered.push(r);
    }
  }

  const warnings: string[] = [];
  if (playing.length < 9) {
    warnings.push(
      `守備に9人配置できませんでした(${playing.length}人)。出席者を増やすか手動で調整してください。`
    );
  }
  if (remainIp > 0) {
    warnings.push(
      `投手の${remainIp}イニング分が未割当てです。投手登録のある選手で必要な人数が足りないため、手動で調整してください(投手不足)。`
    );
  }
  if (mainP?.is_pitcher_limited && rotation.length === 1) {
    warnings.push(
      `先発投手 ${mainP.name} は投手制限ありです。継投が必要です。`
    );
  }

  return { rows: ordered, pitcherRotation: rotation, warnings };
}

/**
 * 過去の試合の出欠から各選手の出席率を算出する。
 */
export function computeAttendanceRates(
  pastAttendances: AttendanceRow[],
  playerIds: string[]
): Map<string, number> {
  const total = new Map<string, number>();
  const present = new Map<string, number>();
  for (const a of pastAttendances) {
    total.set(a.player_id, (total.get(a.player_id) ?? 0) + 1);
    if (a.status === "attending") {
      present.set(a.player_id, (present.get(a.player_id) ?? 0) + 1);
    }
  }
  const rates = new Map<string, number>();
  for (const id of playerIds) {
    const t = total.get(id) ?? 0;
    const p = present.get(id) ?? 0;
    rates.set(id, t === 0 ? 0.5 : p / t);
  }
  return rates;
}
