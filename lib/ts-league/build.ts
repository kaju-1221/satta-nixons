import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  TS_POSITION,
  TS_RESULT_LABELS,
  TS_COMMENT_MIN,
  tsCommentLength,
  type PlateAppearance,
  type TsBatterData,
  type TsGameMeta,
  type TsPitcherData,
} from "@/lib/ts-league/codes";
import { tsListGames, tsLogin, tsOpenEditForm, type TsForm, type TsGameRow, type TsSession } from "@/lib/ts-league/client";

/**
 * ホームページに入っている1試合のデータから、スカイツリーグの4つの画面(結果・打撃・投手・コメント)に
 * 送る値を組み立てる。ここではスカイツリーグの編集画面を開いて読むだけで、保存はしない。
 */

export type PartKey = "result" | "of" | "df" | "cmt";
export const PART_INFO: Record<PartKey, { label: string; open: string; complete: string }> = {
  result: { label: "試合結果", open: "game_change.php", complete: "game_change_complete.php" },
  of: { label: "打撃成績", open: "gameof_edit.php", complete: "gameof_edit_complete.php" },
  df: { label: "投手成績", open: "gamedf_edit.php", complete: "gamedf_edit_complete.php" },
  cmt: { label: "試合コメント", open: "gamecmt_edit.php", complete: "gamecmt_edit_complete.php" },
};

export type BuiltPart = {
  key: PartKey;
  label: string;
  action: string;
  values: [string, string][];
  preview: { headers: string[]; rows: string[][] };
  warnings: string[]; // 送れるが確認してほしいこと
  errors: string[]; // これがあると送れない
};

export type BuildResult = {
  tsGame: { id: string; day: string; text: string } | null;
  parts: BuiltPart[];
  errors: string[];
};

type PlayerLite = { id: string; name: string; number: string };
type StatRow = {
  player_id: string;
  ip: number | null; er: number | null; runs_allowed: number | null; pitcher_so: number | null;
  pitcher_bb: number | null; hbp_allowed: number | null; pitcher_h: number | null; hr_allowed: number | null;
  raw_form: { ts?: TsBatterData; ts_p?: TsPitcherData } | null;
};
type LineupLite = { player_id: string; batting_order: number | null; position: string | null; pitcher_order: number | null; innings_played: number | null };

/** 「[9]佐々木きみひこ」→ {num:"9", name:"佐々木きみひこ"} */
function parseMember(label: string) {
  const m = label.match(/^\[(\d+)\]\s*(.*)$/);
  return m ? { num: m[1], name: m[2].trim() } : { num: "", name: label.trim() };
}
const clean = (n: string) => n.replace(/[(（].*?[)）]/g, "").replace(/\s+/g, "").trim();

/** ホームページの選手 → スカイツリーグの選手番号(選択肢の value) */
function matchMember(p: PlayerLite, options: { value: string; label: string }[]): string | null {
  const opts = options.filter((o) => o.value && o.value !== "0").map((o) => ({ ...o, ...parseMember(o.label) }));
  const name = clean(p.name);
  const exact = opts.find((o) => clean(o.name) === name);
  if (exact) return exact.value;
  const byNumName = opts.find((o) => p.number && o.num === p.number && (clean(o.name).startsWith(name) || name.startsWith(clean(o.name))));
  if (byNumName) return byNumName.value;
  const prefix = opts.filter((o) => clean(o.name).startsWith(name) || name.startsWith(clean(o.name)));
  if (prefix.length === 1) return prefix[0].value;
  const byNum = opts.filter((o) => p.number && o.num === p.number);
  if (byNum.length === 1) return byNum[0].value;
  return null;
}

const optionValueByLabel = (f: TsForm, fieldPrefix: string, label: string) => {
  if (!label) return "0";
  const field = f.fields.find((x) => x.name.startsWith(fieldPrefix) && x.options);
  return field?.options?.find((o) => o.label === label)?.value ?? "0";
};

/** 行ごとの欄([1],[2],…)を除いた、フォームの共通の値 */
const commonValues = (f: TsForm) => f.fields.filter((x) => !/\[\d+\]$/.test(x.name)).map((x) => [x.name, x.value] as [string, string]);
const setValue = (vals: [string, string][], name: string, v: string) => {
  const i = vals.findIndex(([n]) => n === name);
  if (i >= 0) vals[i] = [name, v]; else vals.push([name, v]);
};

function ipToOuts(ip: number | null): number {
  const v = Number(ip) || 0;
  const whole = Math.floor(v);
  const frac = Math.round((v - whole) * 10) / 10;
  const thirds = frac === 0.1 ? 1 : frac === 0.2 ? 2 : Math.round((v - whole) * 3);
  return whole * 3 + Math.min(2, thirds);
}

export type BuildCtx = {
  team: string;
  meta: TsGameMeta;
  game: { our_score: number | null; opponent_name: string | null };
  statsList: StatRow[];
  lineupList: LineupLite[];
  innList: { inning: number; our_score: number; opp_score: number }[];
  playerById: Map<string, PlayerLite>;
};
export type { PlayerLite, StatRow, LineupLite };

export async function loadAndBuild(gameId: string): Promise<BuildResult> {
  const supabase = getSupabaseServerClient();
  const [{ data: game }, { data: players }, { data: stats }, { data: innings }, { data: lineups }] = await Promise.all([
    supabase.from("games").select("*").eq("id", gameId).maybeSingle(),
    supabase.from("players").select("id, name, stats_json"),
    supabase.from("game_stats").select("player_id, ip, er, runs_allowed, pitcher_so, pitcher_bb, hbp_allowed, pitcher_h, hr_allowed, raw_form").eq("game_id", gameId),
    supabase.from("innings_score").select("inning, our_score, opp_score").eq("game_id", gameId),
    supabase.from("lineups").select("player_id, batting_order, position, pitcher_order, innings_played").eq("game_id", gameId),
  ]);
  if (!game) return { tsGame: null, parts: [], errors: ["試合が見つかりません"] };

  const meta: TsGameMeta = (game as { ts_meta?: TsGameMeta }).ts_meta ?? {};
  const playerList: PlayerLite[] = ((players as { id: string; name: string; stats_json: { number?: string } | null }[] | null) ?? [])
    .map((p) => ({ id: p.id, name: p.name, number: String(p.stats_json?.number ?? "") }));
  const playerById = new Map(playerList.map((p) => [p.id, p]));

  let s: TsSession;
  let rows: TsGameRow[];
  try { s = await tsLogin(); rows = await tsListGames(s); }
  catch (e) { return { tsGame: null, parts: [], errors: [e instanceof Error ? e.message : String(e)] }; }

  const day = String(game.game_date).replace(/-/g, "");
  const sameDay = rows.filter((r) => r.day === day);
  const row = sameDay.length > 1 && game.opponent_name
    ? sameDay.find((r) => r.text.includes(String(game.opponent_name))) ?? null
    : sameDay[0] ?? null;
  if (!row) {
    return { tsGame: null, parts: [], errors: [`スカイツリーグの試合結果一覧に ${game.game_date} の試合がありません。対戦が成立しているか、日付が合っているか確かめてください。`] };
  }

  const parts: BuiltPart[] = [];
  const statsList = (stats as StatRow[] | null) ?? [];
  const lineupList = (lineups as LineupLite[] | null) ?? [];

  const ctx: BuildCtx = { team: s.team, meta, game: { our_score: game.our_score ?? null, opponent_name: game.opponent_name ?? null }, statsList, lineupList, innList: (innings as BuildCtx["innList"] | null) ?? [], playerById };
  parts.push(buildResultPart(await tsOpenEditForm(s, row, PART_INFO.result.open, PART_INFO.result.complete), ctx));
  parts.push(buildBattingPart(await tsOpenEditForm(s, row, PART_INFO.of.open, PART_INFO.of.complete), ctx));
  parts.push(buildPitchingPart(await tsOpenEditForm(s, row, PART_INFO.df.open, PART_INFO.df.complete), ctx));
  parts.push(buildCommentPart(await tsOpenEditForm(s, row, PART_INFO.cmt.open, PART_INFO.cmt.complete), ctx));
  return { tsGame: { id: row.id, day: row.day, text: row.text.slice(0, 80) }, parts, errors: [] };
}

export function buildResultPart(f: TsForm, ctx: BuildCtx): BuiltPart {
  const { meta, statsList, game } = ctx;
  const s = { team: ctx.team };
  {
    const vals = commonValues(f);
    const errors: string[] = [], warnings: string[] = [];
    const teamOpts = f.fields.find((x) => x.name === "GameHomeTeamId")?.options ?? [];
    const opp = teamOpts.find((o) => o.value && o.value !== s.team)?.value ?? "";
    const currentFirst = f.fields.find((x) => x.name === "GameHomeTeamId")?.value;
    const ourFirst = meta.ourFirst ?? (currentFirst ? currentFirst === s.team : undefined);
    if (ourFirst === undefined) errors.push("先攻・後攻が決まっていません(このページの「③ スコア」で選んでください)");
    const innList = ctx.innList;
    const paMax = Math.max(0, ...statsList.flatMap((st) => (st.raw_form?.ts?.pas ?? []).map((p) => p.inning)));
    const n = Math.min(9, meta.innings || Math.max(paMax, ...innList.map((i) => i.inning), 1));
    const ourBy = (i: number) => innList.find((x) => x.inning === i)?.our_score ?? 0;
    const oppBy = (i: number) => innList.find((x) => x.inning === i)?.opp_score ?? 0;
    const ourTotal = Array.from({ length: n }, (_, i) => ourBy(i + 1)).reduce((a, b) => a + b, 0) + (meta.offeredOur ?? 0);
    const oppTotal = Array.from({ length: n }, (_, i) => oppBy(i + 1)).reduce((a, b) => a + b, 0) + (meta.offeredOpp ?? 0);
    if (!innList.length && !meta.innings) errors.push("スコア(各回の得点)が入っていません(このページの「③ スコア」)");
    const first = ourFirst ? { team: s.team, by: ourBy, off: meta.offeredOur ?? 0, total: ourTotal } : { team: opp, by: oppBy, off: meta.offeredOpp ?? 0, total: oppTotal };
    const second = ourFirst ? { team: opp, by: oppBy, off: meta.offeredOpp ?? 0, total: oppTotal } : { team: s.team, by: ourBy, off: meta.offeredOur ?? 0, total: ourTotal };
    // スカイツリーグの欄名: 1行目(先攻)= GameHomeTeamId / GameAwayTeamScoreNo* / GameHomeTeamAllScore、2行目(後攻)= GameAwayTeamId / GameHomeTeamScoreNo* / GameAwayTeamAllScore
    setValue(vals, "GameHomeTeamId", first.team);
    setValue(vals, "GameAwayTeamId", second.team);
    for (let i = 1; i <= 9; i++) {
      setValue(vals, `GameAwayTeamScoreNo${i}`, i <= n ? String(first.by(i)) : "");
      setValue(vals, `GameHomeTeamScoreNo${i}`, i <= n ? String(second.by(i)) : "");
    }
    setValue(vals, "GameAwayTeamScoreNoS", first.off ? String(first.off) : "");
    setValue(vals, "GameHomeTeamScoreNoS", second.off ? String(second.off) : "");
    setValue(vals, "GameHomeTeamAllScore", String(first.total));
    setValue(vals, "GameAwayTeamAllScore", String(second.total));
    if (ourTotal === oppTotal) {
      setValue(vals, "GameWinTeamId", ""); setValue(vals, "GameLoseTeamId", ""); setValue(vals, "GameDrawnId", "1");
    } else {
      setValue(vals, "GameWinTeamId", ourTotal > oppTotal ? s.team : opp);
      setValue(vals, "GameLoseTeamId", ourTotal > oppTotal ? opp : s.team);
      setValue(vals, "GameDrawnId", "0");
    }
    if (game.our_score != null && game.our_score !== ourTotal - (meta.offeredOur ?? 0)) warnings.push(`ホームページの合計得点(${game.our_score})とイニング別の合計が違います`);
    const oppName = teamOpts.find((o) => o.value === opp)?.label ?? "相手";
    const label = (t: string) => (t === s.team ? "Satta Nixons" : oppName);
    return {
      key: "result", label: PART_INFO.result.label, action: PART_INFO.result.complete, values: vals, warnings, errors,
      preview: {
        headers: ["", ...Array.from({ length: n }, (_, i) => String(i + 1)), "献上", "計"],
        rows: [
          [`${label(first.team)}(先攻)`, ...Array.from({ length: n }, (_, i) => String(first.by(i + 1))), String(first.off || ""), String(first.total)],
          [`${label(second.team)}(後攻)`, ...Array.from({ length: n }, (_, i) => String(second.by(i + 1))), String(second.off || ""), String(second.total)],
        ],
      },
    };
  }
}

export function buildBattingPart(f: TsForm, ctx: BuildCtx): BuiltPart {
  const { statsList, lineupList, playerById } = ctx;
  {
    const vals = commonValues(f);
    const errors: string[] = [], warnings: string[] = [];
    const memberOpts = f.fields.find((x) => x.name.startsWith("MemberScoreOfUserId"))?.options ?? [];
    // 当日の打順(このページで並べ替え・追加・削除したもの)があればそれを使い、なければオーダーの打順
    const batOrder = ctx.meta.batOrder;
    const order = (pid: string) => batOrder?.length
      ? (batOrder.indexOf(pid) >= 0 ? batOrder.indexOf(pid) + 1 : 999)
      : lineupList.find((l) => l.player_id === pid)?.batting_order ?? 999;
    const batters = statsList
      .filter((st) => (st.raw_form?.ts?.pas ?? []).some((p) => p.code) || (st.raw_form?.ts?.sub ?? 0) > 0)
      .sort((a, b) => order(a.player_id) - order(b.player_id));
    for (const st of batters) if (batOrder?.length && !batOrder.includes(st.player_id)) warnings.push(`「${playerById.get(st.player_id)?.name ?? "?"}」さんが当日の打順にいないため、最後に入れています(画面で並びを確認してください)`);
    if (!batters.length) errors.push("打席の結果がまだ入っていません(このページの「① 打者成績」)");
    const prevRows = Math.max(0, ...f.fields.map((x) => Number((x.name.match(/^MemberScoreOfUserId\[(\d+)\]$/) || [])[1] || 0)));
    const total = Math.max(batters.length, prevRows);
    const pRows: string[][] = [];
    for (let i = 1; i <= total; i++) {
      const st = batters[i - 1];
      const d = st?.raw_form?.ts;
      const p = st ? playerById.get(st.player_id) : undefined;
      const member = p ? matchMember(p, memberOpts) : null;
      if (st && !member) errors.push(`「${p?.name ?? "?"}」がスカイツリーグの選手一覧にいません(メンバー登録か名前を確認)`);
      const lineupPos = lineupList.find((l) => l.player_id === st?.player_id)?.position ?? "";
      const pos = d?.pos || TS_POSITION[lineupPos] || 0;
      const pas: PlateAppearance[] = d?.pas ?? [];
      const rbi = d?.rbiTotal ?? pas.reduce((a, x) => a + (x.rbi || 0), 0);
      setValue(vals, `MemberScoreOfUserId[${i}]`, st ? member ?? "0" : "0");
      setValue(vals, `MemberScoreOfKoutai[${i}]`, String(d?.sub ?? 0));
      setValue(vals, `MemberScoreOfSyubi[${i}]`, String(st ? pos : 0));
      setValue(vals, `MemberScoreOfDaten[${i}]`, String(st ? rbi : 0));
      setValue(vals, `MemberScoreOfTokuten[${i}]`, String(d?.runs ?? 0));
      setValue(vals, `MemberScoreOfTorui[${i}]`, String(d?.sb ?? 0));
      setValue(vals, `MemberScoreOfTouruisi[${i}]`, String(d?.cs ?? 0));
      setValue(vals, `MemberScoreOfEr[${i}]`, String(d?.err ?? 0));
      setValue(vals, `MemberScoreOfBigi[${i}]`, String(d?.great ?? 0));
      for (let inn = 1; inn <= 9; inn++) {
        for (const seq of [0, 1] as const) {
          const pa = pas.find((x) => x.inning === inn && x.seq === seq);
          const key = `MemberScoreOf${inn}${seq ? "s" : ""}`;
          setValue(vals, `${key}[${i}]`, String(pa?.code ?? 0));
          setValue(vals, `${key}_daten[${i}]`, String(pa?.rbi ?? 0));
        }
      }
      if (st && p) {
        if (!pos) warnings.push(`「${p.name}」の守備位置が空です`);
        pRows.push([String(i), p.name, String(pos ? ["", "投", "捕", "一", "二", "三", "遊", "左", "中", "右", "DH"][pos] : "-"),
          pas.filter((x) => x.code).sort((a, b) => a.inning - b.inning || a.seq - b.seq).map((x) => `${x.inning}回${TS_RESULT_LABELS[x.code]}${x.rbi ? `(${x.rbi})` : ""}`).join(" "),
          String(rbi), String(d?.runs ?? 0), String(d?.sb ?? 0)]);
      }
    }
    setValue(vals, "bcount", String(total + 1));
    return { key: "of", label: PART_INFO.of.label, action: PART_INFO.of.complete, values: vals, warnings, errors,
      preview: { headers: ["打順", "選手", "守備", "打席の結果", "打点", "得点", "盗塁"], rows: pRows } };
  }
}

export function buildPitchingPart(f: TsForm, ctx: BuildCtx): BuiltPart {
  const { statsList, lineupList, playerById } = ctx;
  {
    const vals = commonValues(f);
    const errors: string[] = [], warnings: string[] = [];
    const memberOpts = f.fields.find((x) => x.name.startsWith("MemberScoreDfUserId"))?.options ?? [];
    const pitchers = statsList
      .map((st) => {
        const t = st.raw_form?.ts_p;
        const outs = t ? t.outs : ipToOuts(st.ip);
        const lo = lineupList.find((l) => l.player_id === st.player_id)?.pitcher_order ?? 99;
        const po = ctx.meta.pitOrder;
        const order = po?.length ? (po.indexOf(st.player_id) >= 0 ? po.indexOf(st.player_id) + 1 : 99) : t?.order ?? lo;
        return { st, t, outs, order };
      })
      .filter((x) => x.outs > 0 || (x.t && (x.t.runs || x.t.hits || x.t.bb)))
      .sort((a, b) => a.order - b.order);
    for (const x of pitchers) if (ctx.meta.pitOrder?.length && !ctx.meta.pitOrder.includes(x.st.player_id)) warnings.push(`「${playerById.get(x.st.player_id)?.name ?? "?"}」さんが当日の登板順にいないため、最後に入れています`);
    if (!pitchers.length) errors.push("投手の成績がまだ入っていません(このページの「② 投手成績」)");
    const prevRows = Math.max(0, ...f.fields.map((x) => Number((x.name.match(/^MemberScoreDfUserId\[(\d+)\]$/) || [])[1] || 0)));
    const total = Math.max(pitchers.length, prevRows);
    const pRows: string[][] = [];
    for (let i = 1; i <= total; i++) {
      const x = pitchers[i - 1];
      const p = x ? playerById.get(x.st.player_id) : undefined;
      const member = p ? matchMember(p, memberOpts) : null;
      if (x && !member) errors.push(`「${p?.name ?? "?"}」がスカイツリーグの投手登録選手にいません(投手登録を確認)`);
      const t = x?.t;
      const v = (a: number | undefined, b: number | null | undefined) => String(x ? (t ? a ?? 0 : b ?? 0) : 0);
      setValue(vals, `MemberScoreDfUserId[${i}]`, x ? member ?? "" : "");
      setValue(vals, `MemberScoreDfIning[${i}]`, String(x ? Math.floor(x.outs / 3) : 0));
      setValue(vals, `MemberScoreDfKaisu[${i}]`, String(x ? x.outs % 3 : 0));
      setValue(vals, `MemberScoreDfJiseki[${i}]`, v(t?.er, x?.st.er));
      setValue(vals, `MemberScoreDfSiten[${i}]`, v(t?.runs, x?.st.runs_allowed));
      setValue(vals, `MemberScoreDfDatusansin[${i}]`, v(t?.so, x?.st.pitcher_so));
      setValue(vals, `MemberScoreDfSikyu[${i}]`, v(t?.bb, x?.st.pitcher_bb));
      setValue(vals, `MemberScoreDfSisikyu[${i}]`, v(t?.hbp, x?.st.hbp_allowed));
      setValue(vals, `MemberScoreDfHianda[${i}]`, v(t?.hits, x?.st.pitcher_h));
      setValue(vals, `MemberScoreDfHiHr[${i}]`, v(t?.hr, x?.st.hr_allowed));
      setValue(vals, `MemberScoreDfBoutou[${i}]`, String(t?.wp ?? 0));
      setValue(vals, `MemberScoreDfBok[${i}]`, String(t?.bk ?? 0));
      setValue(vals, `MemberScoreDfsyouhai[${i}]`, optionValueByLabel(f, "MemberScoreDfsyouhai", t?.decision ?? ""));
      setValue(vals, `MemberScoreDfKantou[${i}]`, optionValueByLabel(f, "MemberScoreDfKantou", t?.complete ?? ""));
      if (x && p) pRows.push([String(i), p.name, `${Math.floor(x.outs / 3)}${x.outs % 3 ? ` ${x.outs % 3}/3` : ""}`, v(t?.runs, x.st.runs_allowed), v(t?.er, x.st.er), v(t?.so, x.st.pitcher_so), v(t?.bb, x.st.pitcher_bb), v(t?.hits, x.st.pitcher_h), t?.decision || "-"]);
    }
    if (pitchers.length && !pitchers.some((x) => x.t?.decision)) warnings.push("勝ち・負けの投手が選ばれていません");
    setValue(vals, "bcount", String(total + 1));
    return { key: "df", label: PART_INFO.df.label, action: PART_INFO.df.complete, values: vals, warnings, errors,
      preview: { headers: ["順", "投手", "投球回", "失点", "自責", "三振", "四球", "被安打", "勝敗"], rows: pRows } };
  }
}

export function buildCommentPart(f: TsForm, ctx: BuildCtx): BuiltPart {
  const { meta } = ctx;
  {
    const vals = commonValues(f);
    const errors: string[] = [], warnings: string[] = [];
    const cs = meta.comments ?? [];
    for (let i = 0; i < 5; i++) {
      const t = (cs[i] ?? "").trim();
      const len = tsCommentLength(t);
      if (len < TS_COMMENT_MIN) errors.push(`コメント${i + 1}が短すぎます(${len} / ${TS_COMMENT_MIN})`);
      setValue(vals, `CommentId${i + 1}`, t);
    }
    if (cs[0] && !/ありがと|感謝/.test(cs[0])) warnings.push("コメント1に相手チームへのお礼が入っていません(リーグのルールで必須)");
    vals.push(["action", "send"]);
    return { key: "cmt", label: PART_INFO.cmt.label, action: PART_INFO.cmt.complete, values: vals, warnings, errors,
      preview: { headers: ["質問", "回答"], rows: cs.slice(0, 5).map((t, i) => [String(i + 1), t]) } };
  }
}
