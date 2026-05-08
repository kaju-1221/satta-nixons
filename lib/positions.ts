/**
 * 野球の9ポジション定義(+互換用ヘルパー)
 */

export const POSITIONS = [
  { code: "P", ja: "投手" },
  { code: "C", ja: "捕手" },
  { code: "1B", ja: "一塁" },
  { code: "2B", ja: "二塁" },
  { code: "3B", ja: "三塁" },
  { code: "SS", ja: "遊撃" },
  { code: "LF", ja: "左翼" },
  { code: "CF", ja: "中堅" },
  { code: "RF", ja: "右翼" },
] as const;

export type PositionCode = (typeof POSITIONS)[number]["code"];

const VALID_CODES = new Set(POSITIONS.map((p) => p.code));

/**
 * 大分類(外野手/内野手/捕手/投手) や日本語表記を 9ポジションのコードに展開する。
 * 例: ["内野手"] → ["1B","2B","3B","SS"]
 *     ["外野手","P"] → ["LF","CF","RF","P"]
 *     ["捕手"] → ["C"]
 */
export function expandLegacyPositions(positions: string[]): PositionCode[] {
  const set = new Set<PositionCode>();
  for (const raw of positions) {
    const p = raw.trim();
    if (!p) continue;
    if (VALID_CODES.has(p as PositionCode)) {
      set.add(p as PositionCode);
      continue;
    }
    if (p === "投手") set.add("P");
    else if (p === "捕手") set.add("C");
    else if (p === "一塁" || p === "一塁手") set.add("1B");
    else if (p === "二塁" || p === "二塁手") set.add("2B");
    else if (p === "三塁" || p === "三塁手") set.add("3B");
    else if (p === "遊撃" || p === "遊撃手" || p === "ショート") set.add("SS");
    else if (p === "左翼" || p === "左翼手" || p === "レフト") set.add("LF");
    else if (p === "中堅" || p === "中堅手" || p === "センター") set.add("CF");
    else if (p === "右翼" || p === "右翼手" || p === "ライト") set.add("RF");
    else if (p === "内野手" || p === "内野") {
      set.add("1B");
      set.add("2B");
      set.add("3B");
      set.add("SS");
    } else if (p === "外野手" || p === "外野") {
      set.add("LF");
      set.add("CF");
      set.add("RF");
    }
    // "その他" など未知のものはスキップ
  }
  return [...set];
}

/** 表示用ラベル: "1B(一塁)" のように */
export function labelOf(code: PositionCode): string {
  const p = POSITIONS.find((x) => x.code === code);
  return p ? `${p.code}(${p.ja})` : code;
}
