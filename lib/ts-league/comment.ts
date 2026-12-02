/**
 * 入力された成績(打席結果・投手成績・イニング別スコア)から、スカイツリーグの試合コメント5問の下書きを自動で作る。
 * AI は使わず、数字から決まった書き方で文を組み立てる(費用ゼロ・毎回同じ結果)。
 * クライアント(画面のその場の表示)とサーバー(保存したときの自動更新)の両方から使う。
 */
import { summarizeBatting, TS_COMMENT_MIN, tsCommentLength, type PlateAppearance } from "@/lib/ts-league/codes";

export type CommentBatter = { name: string; pas: PlateAppearance[]; runs: number; sb: number; err: number; rbiTotal?: number };
export type CommentPitcher = { name: string; outs: number; runs: number; er: number; so: number; bb: number; hbp: number; hits: number; decision: string };

export type CommentInput = {
  opponent: string | null;
  innings: number; // 何回まで行ったか
  our: Record<number, number>; // 回 → Satta の得点
  opp: Record<number, number>; // 回 → 相手の得点
  batters: CommentBatter[]; // 打順どおり
  pitchers: CommentPitcher[]; // 登板順
};

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const SINGLE = new Set([1, 2, ...range(25, 33)]);
const DOUBLE = new Set([3, 34, 38, 42]);
const TRIPLE = new Set([4, 35, 39, 43]);
const HOMER = new Set([5, 36, 37, 40, 41, 44, 45]);
const WALK = new Set([6, 74]);
const HBP = new Set([7]);
const SAC_FLY = new Set([9, 81, ...range(98, 104)]);
const SAC_BUNT = new Set([8, 80, ...range(92, 97)]);
const ON_ERROR = new Set([12, ...range(83, 91)]);

const isHit = (c: number) => SINGLE.has(c) || DOUBLE.has(c) || TRIPLE.has(c) || HOMER.has(c);

/** 1打席を文章用の言葉にする(タイムリー・ツーベースなど) */
function paWord(p: PlateAppearance): string {
  const c = p.code, r = p.rbi || 0;
  if (HOMER.has(c)) return r >= 4 ? "満塁ホームラン" : r === 3 ? "3ランホームラン" : r === 2 ? "2ランホームラン" : "ソロホームラン";
  if (TRIPLE.has(c)) return r ? "タイムリースリーベース" : "スリーベース";
  if (DOUBLE.has(c)) return r ? "タイムリーツーベース" : "ツーベース";
  if (SINGLE.has(c)) return r ? "タイムリーヒット" : "ヒット";
  if (SAC_FLY.has(c)) return "犠牲フライ";
  if (WALK.has(c)) return r ? "押し出しの四球" : "四球";
  if (HBP.has(c)) return r ? "押し出しの死球" : "死球";
  if (ON_ERROR.has(c)) return r ? "相手のエラーの間の得点" : "相手のエラー";
  if (SAC_BUNT.has(c)) return "送りバント";
  return r ? "内野ゴロの間の得点" : "";
}

const ipLabel = (outs: number) => {
  const f = Math.floor(outs / 3), m = outs % 3;
  return m ? `${f}回${m}/3` : `${f}回`;
};

const joinNames = (names: string[]) => (names.length <= 1 ? names[0] ?? "" : `${names.slice(0, -1).join("、")}と${names[names.length - 1]}`);

/** 1回分の打席を打席の順に並べる(前の回の最後の打者の次から打順をたどる) */
function inningSequence(batters: CommentBatter[], innings: number) {
  const seq: Record<number, { b: number; p: PlateAppearance }[]> = {};
  let next = 0; // 次の回の先頭打者(打順のindex)
  const n = batters.length;
  for (let inn = 1; inn <= innings; inn++) {
    const list: { b: number; p: PlateAppearance }[] = [];
    for (const seqNo of [0, 1] as const) {
      for (let k = 0; k < n; k++) {
        const b = (next + k) % n;
        const p = batters[b].pas.find((x) => x.inning === inn && x.seq === seqNo && x.code);
        if (p) list.push({ b, p });
      }
    }
    seq[inn] = list;
    if (list.length) next = (list[list.length - 1].b + 1) % Math.max(1, n);
  }
  return seq;
}

/** 文が短いときに足す一言(リーグの最低文字数を満たすため) */
function fill(text: string, extras: string[]): string {
  let t = text;
  for (const e of extras) {
    if (tsCommentLength(t) >= TS_COMMENT_MIN + 5) break;
    t += e;
  }
  return t;
}

/** 成績が何か入っているか(何もなければ文は作らない) */
export function hasCommentData(input: CommentInput): boolean {
  const runs = Object.values(input.our).some((v) => v > 0) || Object.values(input.opp).some((v) => v > 0);
  const pas = input.batters.some((b) => b.pas.some((p) => p.code));
  const pit = input.pitchers.some((p) => p.outs > 0);
  return runs || pas || pit;
}

/** コメント5問の下書きを作る。データがなければ空文字の5つを返す */
export function buildAutoComments(input: CommentInput): string[] {
  if (!hasCommentData(input)) return ["", "", "", "", ""];
  const opp = input.opponent?.trim() || "相手チーム";
  const innings = Math.max(1, Math.min(9, input.innings || 7));
  const inns = range(1, innings);
  const ourTotal = inns.reduce((a, i) => a + (input.our[i] || 0), 0);
  const oppTotal = inns.reduce((a, i) => a + (input.opp[i] || 0), 0);
  const result = ourTotal > oppTotal ? "win" : ourTotal < oppTotal ? "lose" : "draw";
  const resultWord = result === "win" ? "勝利" : result === "lose" ? "敗戦" : "引き分け";

  // ----- 打線 -----
  const bs = input.batters.map((b) => ({ b, s: summarizeBatting(b.pas) }));
  const teamHits = bs.reduce((a, x) => a + x.s.hits, 0);
  const teamHr = bs.reduce((a, x) => a + x.s.hr, 0);
  const teamXbh = bs.reduce((a, x) => a + x.s.doubles + x.s.triples, 0);
  const teamBb = bs.reduce((a, x) => a + x.s.bb + x.s.hbp, 0);
  const teamSo = bs.reduce((a, x) => a + x.s.so, 0);
  const teamSb = input.batters.reduce((a, b) => a + (b.sb || 0), 0);
  const teamErr = input.batters.reduce((a, b) => a + (b.err || 0), 0);
  const hasBatting = bs.some((x) => x.s.pa > 0);
  const rbiOf = (x: (typeof bs)[number]) => x.b.rbiTotal ?? x.s.rbi;
  const stars = [...bs].filter((x) => x.s.hits >= 2 || rbiOf(x) >= 2 || x.s.hr > 0)
    .sort((a, b) => b.s.hits * 2 + rbiOf(b) * 2 + b.s.hr * 3 - (a.s.hits * 2 + rbiOf(a) * 2 + a.s.hr * 3)).slice(0, 2);
  const hrNames = bs.filter((x) => x.s.hr > 0).map((x) => x.b.name);

  // ----- ポイントのイニング -----
  const seq = inningSequence(input.batters, innings);
  const ourBig = inns.reduce((best, i) => ((input.our[i] || 0) > (input.our[best] || 0) ? i : best), inns[0]);
  const oppBig = inns.reduce((best, i) => ((input.opp[i] || 0) > (input.opp[best] || 0) ? i : best), inns[0]);
  const ourBigRuns = input.our[ourBig] || 0, oppBigRuns = input.opp[oppBig] || 0;

  function describeInning(inn: number): string {
    const list = seq[inn] ?? [];
    let streak = 0, maxStreak = 0;
    for (const x of list) { streak = isHit(x.p.code) ? streak + 1 : 0; maxStreak = Math.max(maxStreak, streak); }
    const scoring = list.filter((x) => x.p.rbi > 0 && paWord(x.p)).map((x) => `${input.batters[x.b].name}の${paWord(x.p)}`);
    const hits = list.filter((x) => isHit(x.p.code)).length;
    const parts: string[] = [];
    if (list.length >= Math.max(9, input.batters.length)) parts.push("打者一巡の攻撃");
    if (maxStreak >= 3) parts.push(`${maxStreak}連打`);
    else if (maxStreak === 2) parts.push("連打");
    else if (hits >= 2) parts.push(`${hits}本のヒット`);
    const bb = list.filter((x) => WALK.has(x.p.code) || HBP.has(x.p.code)).length;
    if (bb >= 2) parts.push(`${bb}つの四死球`);
    let t = parts.length ? `${parts.join("と")}でチャンスを広げ、` : "";
    if (scoring.length) t += `${joinNames(scoring.slice(0, 3))}などで`;
    return t;
  }

  // ----- 投手 -----
  const pitched = input.pitchers.filter((p) => p.outs > 0 || p.runs > 0 || p.hits > 0);
  const pitBb = pitched.reduce((a, p) => a + p.bb + p.hbp, 0);
  const pitSo = pitched.reduce((a, p) => a + p.so, 0);

  // ===== 1. 振り返り(お礼を必ず入れる) =====
  let q1 = `${opp}の皆さま、本日は対戦していただきありがとうございました。${ourTotal}対${oppTotal}で${resultWord}となりました。`;
  if (result === "win") {
    q1 += ourBigRuns >= 2 ? `${ourBig}回の${ourBigRuns}点で流れをつかみ、最後まで集中して戦えました。` : "少ないチャンスをものにして、粘り強く戦えました。";
  } else if (result === "lose") {
    q1 += oppBigRuns >= 3 ? `${oppBig}回の${oppBigRuns}失点が重く、あと一本が出ませんでした。` : "接戦を取りきれず悔しい結果ですが、収穫もある試合でした。";
  } else {
    q1 += "最後まで点を取り合う、見応えのある試合になりました。";
  }
  q1 = fill(q1, ["またぜひ対戦をお願いします。", "チーム全員で楽しく戦えた一日でした。"]);

  // ===== 2. 投手陣 =====
  let q2: string;
  if (pitched.length) {
    const [first, ...rest] = pitched;
    q2 = `先発の${first.name}が${ipLabel(first.outs)}を${first.runs}失点${first.so ? `・${first.so}奪三振` : ""}`;
    q2 += rest.length ? "でまとめ、" : `${first.decision === "勝ち" ? "で勝ち投手になりました。" : "の内容でした。"}`;
    if (rest.length) q2 += `${rest.map((p) => `${p.name}が${ipLabel(p.outs)}を${p.runs}失点`).join("、")}でつなぎました。`;
    q2 += pitBb >= 6 ? `四死球が${pitBb}個と多く、制球が次の課題です。` : pitBb <= 2 ? `四死球は${pitBb}個と少なく、テンポ良く投げられました。` : `奪三振${pitSo}・四死球${pitBb}でした。`;
  } else {
    q2 = `投手陣は${innings}回を${oppTotal}失点。` + (oppTotal <= 3 ? "要所を締めて試合をつくってくれました。" : "粘りながらも失点がかさむ場面がありました。");
  }
  q2 = fill(q2, ["守備と声かけで投手を盛り立てていきます。", "次戦もバッテリー中心に守り勝ちたいです。"]);

  // ===== 3. 打線 =====
  let q3 = hasBatting ? `打線は${teamHits}安打${ourTotal}得点` : `打線は${ourTotal}得点`;
  q3 += teamHr ? `、${joinNames(hrNames)}のホームランも飛び出しました。` : teamXbh ? `、長打も${teamXbh}本出ました。` : "でした。";
  if (stars.length) q3 += `${stars.map((x) => `${x.b.name}が${x.s.ab}打数${x.s.hits}安打${rbiOf(x)}打点`).join("、")}と活躍しました。`;
  if (hasBatting && teamHits <= 3) q3 += "ヒットが少なく、つながりを欠いたのが課題です。";
  else if (teamBb >= 5) q3 += `四死球${teamBb}もしっかり選び、チャンスをつくれました。`;
  if (teamSb >= 2) q3 += `盗塁も${teamSb}つ決めて足でかき回せました。`;
  if (teamSo >= 8) q3 += `三振${teamSo}は減らしていきたいです。`;
  q3 = fill(q3, ["一人ひとりが次の打者につなぐ意識を持てていました。", "次戦も積極的に振っていきます。"]);

  // ===== 4. ポイントとなったイニング =====
  let q4: string;
  if (ourBigRuns >= 1 && (result !== "lose" || ourBigRuns >= oppBigRuns)) {
    q4 = `${ourBig}回の攻撃です。${describeInning(ourBig)}${ourBigRuns}点を挙げて、試合の流れを引き寄せました。`;
  } else if (oppBigRuns >= 1) {
    q4 = `${oppBig}回の守りです。${oppBigRuns}点を失い、流れを相手に渡してしまいました。`;
    if (ourBigRuns >= 1) q4 += `攻撃では${ourBig}回に${describeInning(ourBig)}${ourBigRuns}点を返しました。`;
  } else {
    q4 = "両チーム無得点の緊迫した展開で、毎回の守備の一つひとつがポイントになりました。";
  }
  q4 = fill(q4, ["ベンチも一体となって盛り上がれたイニングでした。", "この回の集中力を次戦にもつなげたいです。"]);

  // ===== 5. 次戦への意気込み =====
  const issue = pitBb >= 6 ? "四死球" : teamErr >= 2 ? "守備のミス" : hasBatting && teamHits <= 3 ? "打線のつながり" : teamSo >= 8 ? "三振の多さ" : "";
  let q5 = result === "win"
    ? `この勝利の勢いのまま、次戦も全員野球で連勝を目指します。`
    : result === "lose"
      ? `今日の悔しさを忘れず、次戦は必ず勝ちにいきます。`
      : `次戦はあと一本を出して、勝ち切れるように準備します。`;
  if (issue) q5 += `今日出た${issue}の課題を練習で修正して臨みます。`;
  q5 = fill(q5, ["チーム一丸となって頑張ります。応援よろしくお願いします。", "次も楽しく、全力でプレーします。"]);

  return [q1, q2, q3, q4, q5];
}
