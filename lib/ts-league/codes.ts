/**
 * スカイツリーグ(ts-league.com)の打席結果コード。
 * 管理画面「打撃成績編集」の選択肢(value → 表示名)をそのまま写したもの(2026/12/1 確認)。
 * クライアント・サーバーどちらからも使う。
 */
export const TS_RESULT_LABELS: Record<number, string> = {
  1: "安打", 2: "内安", 3: "安２", 4: "安３", 5: "本塁打", 6: "四球", 7: "死球", 8: "犠打", 9: "犠飛",
  10: "進塁打", 11: "野選", 12: "敵失", 13: "守妨害", 14: "三振", 15: "振逃", 16: "アウト", 17: "アゴ",
  18: "ア飛", 19: "ア直", 20: "邪飛", 21: "併殺", 22: "打妨害", 23: "空三振", 24: "見三振",
  25: "投安", 26: "捕安", 27: "一安", 28: "ニ安", 29: "三安", 30: "遊安", 31: "左安", 32: "中安", 33: "右安",
  34: "右２", 35: "右３", 36: "右本", 37: "右走本", 38: "中２", 39: "中３", 40: "中本", 41: "中走本",
  42: "左２", 43: "左３", 44: "左本", 45: "左走本",
  46: "投ゴ", 47: "捕ゴ", 48: "一ゴ", 49: "ニゴ", 50: "三ゴ", 51: "遊ゴ", 52: "左ゴ", 53: "中ゴ", 54: "右ゴ",
  55: "投直", 56: "捕直", 57: "一直", 58: "ニ直", 59: "三直", 60: "遊直", 61: "左直", 62: "中直", 63: "右直",
  64: "投飛", 65: "捕飛", 66: "一飛", 67: "ニ飛", 68: "三飛", 69: "遊飛", 70: "左飛", 71: "中飛", 72: "右飛",
  73: "バ三振", 74: "敬遠", 75: "邪直", 76: "三重", 77: "暴振逃", 78: "逸振逃", 79: "犠野", 80: "犠打失",
  81: "犠飛失", 82: "野選失", 83: "投失", 84: "捕失", 85: "一失", 86: "二失", 87: "三失", 88: "遊失",
  89: "左失", 90: "中失", 91: "右失", 92: "投犠打", 93: "捕犠打", 94: "一犠打", 95: "二犠打", 96: "三犠打",
  97: "遊犠打", 98: "一犠飛", 99: "二犠飛", 100: "三犠飛", 101: "遊犠飛", 102: "左犠飛", 103: "中犠飛",
  104: "右犠飛", 105: "投邪飛", 106: "捕邪飛", 107: "一邪飛", 108: "二邪飛", 109: "三邪飛", 110: "遊邪飛",
  111: "左邪飛", 112: "中邪飛", 113: "右邪飛", 114: "投併", 115: "捕併", 116: "一併", 117: "二併",
  118: "三併", 119: "遊併", 120: "投選", 121: "捕選", 122: "一選", 123: "二選", 124: "三選", 125: "遊選",
};

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** 入力画面のプルダウンの並び(よく使う順) */
export const TS_RESULT_GROUPS: { label: string; codes: number[] }[] = [
  { label: "ヒット", codes: [31, 32, 33, 27, 28, 29, 30, 25, 26, 2] },
  { label: "長打", codes: [42, 38, 34, 43, 39, 35, 44, 40, 36, 45, 41, 37] },
  { label: "四死球", codes: [6, 7, 74] },
  { label: "三振", codes: [23, 24, 15, 73, 77, 78] },
  { label: "ゴロ", codes: range(46, 54) },
  { label: "フライ", codes: range(64, 72) },
  { label: "ライナー", codes: range(55, 63) },
  { label: "ファウルフライ", codes: range(105, 113) },
  { label: "犠打・犠飛", codes: [...range(92, 97), ...range(98, 104)] },
  { label: "併殺", codes: range(114, 119) },
  { label: "エラーで出塁", codes: range(83, 91) },
  { label: "野選", codes: range(120, 125) },
  { label: "その他", codes: [1, 3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 75, 76, 79, 80, 81, 82] },
];

const SINGLE = new Set([1, 2, ...range(25, 33)]);
const DOUBLE = new Set([3, 34, 38, 42]);
const TRIPLE = new Set([4, 35, 39, 43]);
const HOMER = new Set([5, 36, 37, 40, 41, 44, 45]);
const WALK = new Set([6, 74]);
const HBP = new Set([7]);
const SAC_BUNT = new Set([8, 80, ...range(92, 97)]);
const SAC_FLY = new Set([9, 81, ...range(98, 104)]);
const STRIKEOUT = new Set([14, 15, 23, 24, 73, 77, 78]);
const INTERFERENCE = new Set([22]); // 打撃妨害は打数に数えない

export type PlateAppearance = {
  inning: number; // 1〜9
  seq: 0 | 1; // その回の何打席目か(0=1打席目, 1=2打席目)
  code: number; // TS_RESULT_LABELS のキー
  rbi: number; // この打席の打点
};

export type BattingSummary = {
  pa: number;
  ab: number;
  hits: number;
  doubles: number;
  triples: number;
  hr: number;
  bb: number;
  hbp: number;
  so: number;
  sac: number;
  sf: number;
  rbi: number;
};

/** 打席結果から打数・安打などを数える */
export function summarizeBatting(pas: PlateAppearance[]): BattingSummary {
  const s: BattingSummary = { pa: 0, ab: 0, hits: 0, doubles: 0, triples: 0, hr: 0, bb: 0, hbp: 0, so: 0, sac: 0, sf: 0, rbi: 0 };
  for (const p of pas) {
    if (!p.code) continue;
    s.pa += 1;
    s.rbi += p.rbi || 0;
    const c = p.code;
    if (WALK.has(c)) { s.bb += 1; continue; }
    if (HBP.has(c)) { s.hbp += 1; continue; }
    if (SAC_BUNT.has(c)) { s.sac += 1; continue; }
    if (SAC_FLY.has(c)) { s.sf += 1; continue; }
    if (INTERFERENCE.has(c)) continue;
    s.ab += 1;
    if (SINGLE.has(c)) s.hits += 1;
    else if (DOUBLE.has(c)) { s.hits += 1; s.doubles += 1; }
    else if (TRIPLE.has(c)) { s.hits += 1; s.triples += 1; }
    else if (HOMER.has(c)) { s.hits += 1; s.hr += 1; }
    else if (STRIKEOUT.has(c)) s.so += 1;
  }
  return s;
}

/** 打席結果を「1回 左安(1) / 3回 三振」のような文字にする(ホームページの成績表示用) */
export function describeBatting(pas: PlateAppearance[]): string {
  return [...pas]
    .filter((p) => p.code)
    .sort((a, b) => a.inning - b.inning || a.seq - b.seq)
    .map((p) => `${p.inning}回 ${TS_RESULT_LABELS[p.code] ?? "?"}${p.rbi ? `(${p.rbi})` : ""}`)
    .join(" / ");
}

/** スカイツリーグの守備の値(1=投 … 9=右, 10=DH) */
export const TS_POSITION: Record<string, number> = {
  P: 1, C: 2, "1B": 3, "2B": 4, "3B": 5, SS: 6, LF: 7, CF: 8, RF: 9, DH: 10,
};
export const TS_POSITION_LABEL: Record<number, string> = {
  0: "-", 1: "投", 2: "捕", 3: "一", 4: "二", 5: "三", 6: "遊", 7: "左", 8: "中", 9: "右", 10: "DH",
};
/** 交代の種類(スカイツリーグの値) */
export const TS_SUB_LABEL: Record<number, string> = {
  0: "スタメン", 1: "代打", 2: "代走", 3: "守備交代", 4: "その他", 5: "遅刻",
};

/** ホームページに保存する打者ごとのスカイツリーグ用データ(game_stats.raw_form.ts) */
export type TsBatterData = {
  pas: PlateAppearance[];
  sub: number; // 交代(TS_SUB_LABEL)
  pos: number; // 守備(TS_POSITION_LABEL)
  runs: number; // 得点
  sb: number; // 盗塁
  cs: number; // 盗塁死
  err: number; // 失策
  great: number; // 美技
  rbiTotal?: number; // 打点の合計を打席ごとの打点と別に決めるとき(未指定なら打席ごとの合計)
};

/** 投手ごとのスカイツリーグ用データ(game_stats.raw_form.ts_p) */
export type TsPitcherData = {
  order: number; // 登板順
  outs: number; // 投球アウト数(3で1回)
  er: number;
  runs: number;
  so: number;
  bb: number;
  hbp: number;
  hits: number;
  hr: number;
  wp: number; // 暴投
  bk: number; // ボーク
  decision: "" | "勝ち" | "負け" | "セーブ";
  complete: "" | "完投勝利" | "無四球完投" | "完全試合";
};

/** 試合ごとのスカイツリーグ用データ(games.ts_meta) */
export type TsGameMeta = {
  ourFirst?: boolean; // true = Satta が先攻
  innings?: number; // 実施したイニング数
  offeredOur?: number; // 献上点(Satta側の欄)
  offeredOpp?: number; // 献上点(相手側の欄)
  comments?: string[]; // コメント5問
  commentsAuto?: boolean[]; // コメントごとに、成績から自動で作った文のままか(true)、人が書き直したか(false)
  batOrder?: string[]; // 当日の打順(選手id)。オーダーから並べ替え・追加・削除したときに保存
  pitOrder?: string[]; // 当日の登板順(選手id)
  sent?: { at: string; parts: string[]; ok: boolean; note?: string }[];
};

export const TS_COMMENT_QUESTIONS = [
  "今回の試合を振り返ってみて？(相手チームへのお礼を必ず入れる)",
  "投手陣の調子は？",
  "打線の調子は？",
  "ポイントとなったイニングは？",
  "次戦に向けての意気込みをお聞かせください!",
];
/** コメント1問あたりの最低の長さ(リーグの基準は50バイト) */
export const TS_COMMENT_MIN = 50;
/** リーグの数え方に近い長さ(改行は2つと数える) */
export const tsCommentLength = (t: string) => t.trim().replace(/\r?\n/g, "\r\n").length;
