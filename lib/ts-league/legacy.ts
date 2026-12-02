/**
 * 旧「成績入力」画面(2026/12/2 に廃止)で入れた成績。
 * 打席ごと・回ごとの記録はなく、game_stats の合計の列と「打席内容」の文(batting_detail)だけがある。
 * 新しい画面では消さずにそのまま見せ、打席を入れ直して保存したときだけ置きかえる。
 */
export const LEGACY_COLS =
  "plate_appearances, ab, hits, doubles, triples, hr, rbi, runs, bb, so, sb, batting_detail, fielding_great, ip, er, runs_allowed, pitcher_so, pitcher_bb, hbp_allowed, pitcher_h, hr_allowed";

export type LegacyBat = {
  pa: number; ab: number; hits: number; doubles: number; triples: number; hr: number;
  rbi: number; runs: number; bb: number; so: number; sb: number; detail: string | null; great: string | null;
};
export type LegacyPit = { ip: number; er: number; runs: number; so: number; bb: number; hbp: number; hits: number; hr: number };
export type LegacyStat = { bat: LegacyBat | null; pit: LegacyPit | null };

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const t = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/** game_stats の1行から旧画面の成績を取り出す(何も入っていなければ null) */
export function toLegacy(r: Record<string, unknown>): LegacyStat | null {
  const bat: LegacyBat = {
    pa: n(r.plate_appearances), ab: n(r.ab), hits: n(r.hits), doubles: n(r.doubles), triples: n(r.triples), hr: n(r.hr),
    rbi: n(r.rbi), runs: n(r.runs), bb: n(r.bb), so: n(r.so), sb: n(r.sb), detail: t(r.batting_detail), great: t(r.fielding_great),
  };
  const pit: LegacyPit = {
    ip: n(r.ip), er: n(r.er), runs: n(r.runs_allowed), so: n(r.pitcher_so), bb: n(r.pitcher_bb),
    hbp: n(r.hbp_allowed), hits: n(r.pitcher_h), hr: n(r.hr_allowed),
  };
  const hasBat = bat.pa + bat.ab + bat.hits + bat.rbi + bat.runs + bat.bb + bat.sb > 0 || !!bat.detail || !!bat.great;
  const hasPit = pit.ip + pit.er + pit.runs + pit.so + pit.bb + pit.hits > 0;
  if (!hasBat && !hasPit) return null;
  return { bat: hasBat ? bat : null, pit: hasPit ? pit : null };
}

export const legacyBatLine = (b: LegacyBat) =>
  `${b.ab}打数 ${b.hits}安打 ${b.rbi}打点${b.hr ? ` ${b.hr}本塁打` : ""}${b.sb ? ` ${b.sb}盗塁` : ""}`;
export const legacyPitLine = (p: LegacyPit) =>
  `${p.ip}回 失点${p.runs} 自責${p.er} 奪三振${p.so}${p.bb ? ` 与四球${p.bb}` : ""}`;
