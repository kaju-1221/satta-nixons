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
export async function saveScorebook(gameId: string, payload: ScorebookPayload): Promise<{ ok: boolean; message: string }> {
  if (!gameId) return { ok: false, message: "試合がわかりません" };
  const supabase = getSupabaseServerClient();
  const ids = [...new Set([...payload.batters.map((b) => b.player_id), ...payload.pitchers.map((p) => p.player_id)])];
  const { data: existing } = await supabase.from("game_stats").select("player_id, raw_form").eq("game_id", gameId);
  const rawBy = new Map(((existing as { player_id: string; raw_form: Record<string, unknown> | null }[] | null) ?? []).map((r) => [r.player_id, r.raw_form ?? {}]));

  const records = ids.map((pid) => {
    const b = payload.batters.find((x) => x.player_id === pid)?.data ?? null;
    const p = payload.pitchers.find((x) => x.player_id === pid)?.data ?? null;
    const raw: Record<string, unknown> = { ...(rawBy.get(pid) ?? {}) };
    const hadBat = "ts" in raw, hadPit = "ts_p" in raw;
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
  paths(gameId);
  return { ok: true, message: `${records.length}人分を保存しました` };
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
