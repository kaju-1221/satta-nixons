"use server";
import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  describeBatting,
  summarizeBatting,
  type TsBatterData,
  type TsGameMeta,
  type TsPitcherData,
} from "@/lib/ts-league/codes";
import { LEGACY_COLS, toLegacy } from "@/lib/ts-league/legacy";
import { buildAutoComments } from "@/lib/ts-league/comment";
import { loadAndBuild, PART_INFO, type BuildResult, type PartKey } from "@/lib/ts-league/build";
import { tsListGames, tsLogin, tsOpenEditForm, tsSubmit } from "@/lib/ts-league/client";

const paths = (gameId: string) => {
  revalidatePath(`/stats/ts/${gameId}`);
  revalidatePath(`/schedule/${gameId}`);
};

export type ScorebookPayload = {
  batters: { player_id: string; data: TsBatterData | null }[];
  pitchers: { player_id: string; data: TsPitcherData | null }[];
};

/**
 * 打席入力・投手入力を保存する。
 * スカイツリーグ用の細かいデータは game_stats.raw_form に入れ、打数・安打などの合計は今までの列にも書く
 * (ホームページの成績表やランキングはこれまでどおり動く)。
 */
export async function saveScorebook(gameId: string, payload: ScorebookPayload): Promise<{ ok: boolean; message: string } & AutoComments> {
  if (!gameId) return { ok: false, message: "試合がわかりません" };
  const supabase = getSupabaseServerClient();
  const ids = [...new Set([...payload.batters.map((b) => b.player_id), ...payload.pitchers.map((p) => p.player_id)])];
  const { data: existing } = await supabase.from("game_stats").select(`player_id, raw_form, ${LEGACY_COLS}`).eq("game_id", gameId);
  type ExRow = { player_id: string; raw_form: Record<string, unknown> | null } & Record<string, unknown>;
  const exRows = (existing as unknown as ExRow[] | null) ?? [];
  const rawBy = new Map(exRows.map((r) => [r.player_id, r.raw_form ?? {}]));
  const legacyBy = new Map(exRows.map((r) => [r.player_id, toLegacy(r)]));

  const records = ids.map((pid) => {
    let b = payload.batters.find((x) => x.player_id === pid)?.data ?? null;
    let p = payload.pitchers.find((x) => x.player_id === pid)?.data ?? null;
    const raw: Record<string, unknown> = { ...(rawBy.get(pid) ?? {}) };
    const hadBat = "ts" in raw, hadPit = "ts_p" in raw;
    // 旧画面の成績しかない人に、打席なし・投球回なしの空の入力が来ても、旧画面の成績は上書きしない
    const old = legacyBy.get(pid);
    if (b && !hadBat && old?.bat && summarizeBatting(b.pas).pa === 0) b = null;
    if (p && !hadPit && old?.pit && p.outs === 0) p = null;
    const touchBat = payload.batters.some((x) => x.player_id === pid);
    const touchPit = payload.pitchers.some((x) => x.player_id === pid);
    // 送られてきた側(打者 or 投手)だけを書きかえる。送られていない側は今のまま残す(ほかの人の入力を消さない)
    if (touchBat) { if (b) raw.ts = b; else delete raw.ts; }
    if (touchPit) { if (p) raw.ts_p = p; else delete raw.ts_p; }
    const rec: Record<string, unknown> = { game_id: gameId, player_id: pid, raw_form: raw };
    // 外した選手は、前に入れた成績の合計も0に戻す(ホームページの成績表に残らないように)
    if (touchBat && !b && hadBat) {
      Object.assign(rec, { plate_appearances: 0, ab: 0, hits: 0, doubles: 0, triples: 0, hr: 0, rbi: 0, runs: 0, bb: 0, so: 0, sb: 0, batting_detail: null, fielding_great: null });
    }
    if (touchPit && !p && hadPit) {
      Object.assign(rec, { ip: 0, er: 0, runs_allowed: 0, pitcher_so: 0, pitcher_bb: 0, hbp_allowed: 0, pitcher_h: 0, hr_allowed: 0 });
    }
    if (b) {
      const s = summarizeBatting(b.pas);
      Object.assign(rec, {
        plate_appearances: s.pa, ab: s.ab, hits: s.hits, doubles: s.doubles, triples: s.triples, hr: s.hr,
        rbi: b.rbiTotal ?? s.rbi, runs: b.runs, bb: s.bb + s.hbp, so: s.so, sb: b.sb,
        batting_detail: describeBatting(b.pas) || null,
        fielding_great: b.great ? `美技${b.great}` : null,
      });
    }
    if (p) {
      Object.assign(rec, {
        ip: Number((Math.floor(p.outs / 3) + (p.outs % 3) / 10).toFixed(1)),
        er: p.er, runs_allowed: p.runs, pitcher_so: p.so, pitcher_bb: p.bb, hbp_allowed: p.hbp,
        pitcher_h: p.hits, hr_allowed: p.hr,
      });
    }
    return rec;
  });

  if (records.length) {
    const { error } = await supabase.from("game_stats").upsert(records, { onConflict: "game_id,player_id" });
    if (error) return { ok: false, message: `保存に失敗しました：${error.message}` };
  }
  const auto = await refreshAutoComments(gameId);
  paths(gameId);
  return { ok: true, message: `${records.length}人分を保存しました`, ...auto };
}

export type AutoComments = { comments?: string[]; commentsAuto?: boolean[] };

/** コメント i が「自動で作った文のまま」か(人が書いた文は上書きしない) */
const isAutoSlot = (meta: TsGameMeta, i: number) => meta.commentsAuto?.[i] === true || !(meta.comments?.[i] ?? "").trim();

/**
 * 保存されている成績・スコアから試合コメント5問の下書きを作り直し、自動の欄だけ書きかえる。
 * 成績やスコアを保存するたびに呼ぶ(誰が入れても、最新の全員分の成績で作り直す)。
 */
export async function refreshAutoComments(gameId: string): Promise<AutoComments> {
  const supabase = getSupabaseServerClient();
  const [{ data: game }, { data: players }, { data: stats }, { data: innings }, { data: lineups }] = await Promise.all([
    supabase.from("games").select("opponent_name, ts_meta").eq("id", gameId).maybeSingle(),
    supabase.from("players").select("id, name"),
    supabase.from("game_stats").select("player_id, raw_form").eq("game_id", gameId),
    supabase.from("innings_score").select("inning, our_score, opp_score").eq("game_id", gameId),
    supabase.from("lineups").select("player_id, batting_order").eq("game_id", gameId),
  ]);
  const g = game as { opponent_name: string | null; ts_meta?: TsGameMeta } | null;
  if (!g || !("ts_meta" in g)) return {};
  const meta: TsGameMeta = g.ts_meta ?? {};
  const slots = [0, 1, 2, 3, 4].filter((i) => isAutoSlot(meta, i));
  if (!slots.length) return { comments: meta.comments, commentsAuto: meta.commentsAuto };

  const nameOf = new Map(((players as { id: string; name: string }[] | null) ?? []).map((p) => [p.id, p.name]));
  const rows = (stats as { player_id: string; raw_form: { ts?: TsBatterData; ts_p?: TsPitcherData } | null }[] | null) ?? [];
  const batBy = new Map(rows.filter((r) => r.raw_form?.ts).map((r) => [r.player_id, r.raw_form!.ts!]));
  const pitBy = new Map(rows.filter((r) => r.raw_form?.ts_p).map((r) => [r.player_id, r.raw_form!.ts_p!]));
  const lineupOrder = ((lineups as { player_id: string; batting_order: number | null }[] | null) ?? [])
    .filter((l) => l.batting_order != null).sort((a, b) => (a.batting_order ?? 0) - (b.batting_order ?? 0)).map((l) => l.player_id);
  const baseBat = meta.batOrder?.length ? meta.batOrder : lineupOrder;
  const batIds = [...baseBat.filter((id) => batBy.has(id)), ...[...batBy.keys()].filter((id) => !baseBat.includes(id))];
  const basePit = meta.pitOrder ?? [];
  const pitIds = [...basePit.filter((id) => pitBy.has(id)), ...[...pitBy.keys()].filter((id) => !basePit.includes(id)).sort((a, b) => pitBy.get(a)!.order - pitBy.get(b)!.order)];

  const inn = (innings as { inning: number; our_score: number; opp_score: number }[] | null) ?? [];
  const paMax = Math.max(0, ...[...batBy.values()].flatMap((d) => d.pas.map((p) => p.inning)), ...inn.map((x) => x.inning));
  const generated = buildAutoComments({
    opponent: g.opponent_name,
    innings: meta.innings || Math.max(paMax, 7),
    our: Object.fromEntries(inn.map((x) => [x.inning, x.our_score])),
    opp: Object.fromEntries(inn.map((x) => [x.inning, x.opp_score])),
    batters: batIds.map((id) => { const d = batBy.get(id)!; return { name: nameOf.get(id) ?? "", pas: d.pas, runs: d.runs, sb: d.sb, err: d.err, rbiTotal: d.rbiTotal }; }),
    pitchers: pitIds.map((id) => { const d = pitBy.get(id)!; return { name: nameOf.get(id) ?? "", outs: d.outs, runs: d.runs, er: d.er, so: d.so, bb: d.bb, hbp: d.hbp, hits: d.hits, decision: d.decision }; }),
  });
  if (!generated.some((t) => t)) return { comments: meta.comments, commentsAuto: meta.commentsAuto };

  const comments = Array.from({ length: 5 }, (_, i) => meta.comments?.[i] ?? "");
  const commentsAuto = Array.from({ length: 5 }, (_, i) => meta.commentsAuto?.[i] ?? !comments[i].trim());
  for (const i of slots) { comments[i] = generated[i]; commentsAuto[i] = true; }
  // 読んでから書くまでに人がコメントを保存していたら、その人の文を消さないように読み直して自動の欄だけ当てる
  const { data: latest } = await supabase.from("games").select("ts_meta").eq("id", gameId).maybeSingle();
  const now: TsGameMeta = (latest as { ts_meta?: TsGameMeta } | null)?.ts_meta ?? {};
  const finalComments = Array.from({ length: 5 }, (_, i) => (isAutoSlot(now, i) ? comments[i] : now.comments?.[i] ?? ""));
  const finalAuto = Array.from({ length: 5 }, (_, i) => (isAutoSlot(now, i) ? true : false));
  await supabase.from("games").update({ ts_meta: { ...now, comments: finalComments, commentsAuto: finalAuto } }).eq("id", gameId);
  return { comments: finalComments, commentsAuto: finalAuto };
}

/** スコアを保存したあとに呼ぶ(先攻・後攻と何回までを保存し、コメントの自動の欄を作り直す) */
export async function saveScoreMeta(gameId: string, patch: Pick<TsGameMeta, "ourFirst" | "innings">): Promise<{ ok: boolean; message: string } & AutoComments> {
  const r = await saveTsMeta(gameId, patch);
  if (!r.ok) return r;
  return { ...r, ...(await refreshAutoComments(gameId)) };
}

/** 先攻・後攻、イニング数、献上点、コメント5問を保存する(games.ts_meta) */
export async function saveTsMeta(gameId: string, patch: TsGameMeta): Promise<{ ok: boolean; message: string }> {
  const supabase = getSupabaseServerClient();
  const { data, error: e1 } = await supabase.from("games").select("ts_meta").eq("id", gameId).maybeSingle();
  if (e1) return { ok: false, message: missingColumn(e1.message) };
  const meta = { ...((data as { ts_meta?: TsGameMeta } | null)?.ts_meta ?? {}), ...patch };
  const { error } = await supabase.from("games").update({ ts_meta: meta }).eq("id", gameId);
  if (error) return { ok: false, message: missingColumn(error.message) };
  paths(gameId);
  return { ok: true, message: "保存しました" };
}

export type OrderOp = { type: "add" | "remove"; pid: string } | { type: "move"; pid: string; dir: -1 | 1 };

/**
 * 当日の並び(打順・登板順)を1操作だけ変えて保存する。
 * 画面の手元の並びを丸ごと送ると、別の人が先に足した選手を消してしまうため、
 * 必ずデータベースの最新の並びを読み、その上に「追加・削除・移動」を1つだけ当てる。
 * まだ並びが保存されていなければ base(オーダーから作った並び)から始める。
 */
export async function updateOrder(
  gameId: string,
  kind: "bat" | "pit",
  op: OrderOp,
  base: string[],
): Promise<{ ok: boolean; message: string; order: string[]; saved?: Record<string, TsBatterData | TsPitcherData> }> {
  const supabase = getSupabaseServerClient();
  const { data, error: e1 } = await supabase.from("games").select("ts_meta").eq("id", gameId).maybeSingle();
  if (e1) return { ok: false, message: missingColumn(e1.message), order: base };
  const meta: TsGameMeta = (data as { ts_meta?: TsGameMeta } | null)?.ts_meta ?? {};
  const key = kind === "bat" ? "batOrder" : "pitOrder";
  const cur = meta[key]?.length ? [...(meta[key] as string[])] : [...base];
  let next = cur;
  if (op.type === "add") next = cur.includes(op.pid) ? cur : [...cur, op.pid];
  else if (op.type === "remove") next = cur.filter((x) => x !== op.pid);
  else if (op.type === "move") {
    const i = cur.indexOf(op.pid), j = i + op.dir;
    if (i >= 0 && j >= 0 && j < cur.length) { next = [...cur]; [next[i], next[j]] = [next[j], next[i]]; }
  }
  const { error } = await supabase.from("games").update({ ts_meta: { ...meta, [key]: next } }).eq("id", gameId);
  if (error) return { ok: false, message: missingColumn(error.message), order: cur };
  // 別の人が足した選手の入力済みの成績も画面に取り込めるように、並びにいる人の保存済みデータを返す
  const { data: st } = await supabase.from("game_stats").select("player_id, raw_form").eq("game_id", gameId).in("player_id", next.length ? next : ["-"]);
  const saved: Record<string, TsBatterData | TsPitcherData> = {};
  for (const r of (st as { player_id: string; raw_form: { ts?: TsBatterData; ts_p?: TsPitcherData } | null }[] | null) ?? []) {
    const v = kind === "bat" ? r.raw_form?.ts : r.raw_form?.ts_p;
    if (v) saved[r.player_id] = v;
  }
  paths(gameId);
  return { ok: true, message: "並びを保存しました", order: next, saved };
}

function missingColumn(msg: string) {
  return /ts_meta/.test(msg)
    ? "データベースの準備がまだです。Supabase の SQL Editor で supabase/migrations/009_ts_league_sync.sql を実行してください。"
    : `保存に失敗しました：${msg}`;
}

/** スカイツリーグに送る内容を組み立てて見せる(スカイツリーグの編集画面を開いて読むだけ。保存はしない) */
export async function previewTsLeague(gameId: string): Promise<BuildResult> {
  const r = await loadAndBuild(gameId);
  // 画面に出すのに要らない送信値は外す
  return { ...r, parts: r.parts.map((p) => ({ ...p, values: [] })) };
}

export type SendResult = { ok: boolean; message: string; parts: { key: PartKey; label: string; ok: boolean; note: string }[] };

/** スカイツリーグに送る(選んだ画面だけ)。送ったあと編集画面を開き直して、送った値が入っているか確かめる */
export async function sendToTsLeague(gameId: string, keys: PartKey[]): Promise<SendResult> {
  const built = await loadAndBuild(gameId);
  if (built.errors.length) return { ok: false, message: built.errors.join(" / "), parts: [] };
  const targets = built.parts.filter((p) => keys.includes(p.key));
  const blocked = targets.filter((p) => p.errors.length);
  if (blocked.length) return { ok: false, message: `直してから送ってください：${blocked.map((p) => `${p.label}（${p.errors[0]}）`).join(" / ")}`, parts: [] };

  const s = await tsLogin();
  const out: SendResult["parts"] = [];
  for (const p of targets) {
    try {
      await tsSubmit(s, p.action, p.values);
      out.push({ key: p.key, label: p.label, ok: true, note: "送信しました" });
    } catch (e) {
      out.push({ key: p.key, label: p.label, ok: false, note: e instanceof Error ? e.message : String(e) });
    }
  }

  // 確かめ: 編集画面を開き直して、主な値が送ったとおりか比べる
  try {
    const rows = await tsListGames(s);
    const row = rows.find((r) => r.id === built.tsGame?.id);
    if (row) {
      for (const p of targets) {
        const o = out.find((x) => x.key === p.key);
        if (!o || !o.ok) continue;
        const f = await tsOpenEditForm(s, row, PART_INFO[p.key].open, PART_INFO[p.key].complete);
        const now = new Map(f.fields.map((x) => [x.name, x.value]));
        const important = p.values.filter(([n]) => /Score|TeamId|UserId|MemberScoreOf\d|Ining|Kaisu|Jiseki|Siten|CommentId/.test(n));
        const diff = important.filter(([n, v]) => now.has(n) && (now.get(n) ?? "").trim() !== v.trim() && !(v === "0" && (now.get(n) ?? "") === ""));
        if (diff.length) { o.ok = false; o.note = `送信後の画面で${diff.length}か所が送った値と違います（例：${diff[0][0]}）`; }
        else o.note = "送信して、スカイツリーグの画面で反映を確認しました";
      }
    }
  } catch {
    out.forEach((o) => { if (o.ok) o.note = "送信しました（反映の確認はできませんでした）"; });
  }

  const ok = out.every((o) => o.ok);
  const supabase = getSupabaseServerClient();
  const { data } = await supabase.from("games").select("ts_meta").eq("id", gameId).maybeSingle();
  const meta: TsGameMeta = (data as { ts_meta?: TsGameMeta } | null)?.ts_meta ?? {};
  const sent = [...(meta.sent ?? []), { at: new Date().toISOString(), parts: out.map((o) => o.key), ok, note: out.map((o) => `${o.label}:${o.note}`).join(" / ") }].slice(-10);
  await supabase.from("games").update({ ts_meta: { ...meta, sent } }).eq("id", gameId);
  paths(gameId);
  return { ok, message: ok ? "スカイツリーグに反映しました" : "一部うまくいきませんでした。下の内容を確認してください", parts: out };
}
