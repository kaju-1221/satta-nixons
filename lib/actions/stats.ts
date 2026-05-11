"use server";
import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";

function n(v: FormDataEntryValue | null): number | null {
  if (v === null) return null;
  const s = String(v).trim();
  if (s === "") return null;
  const num = Number(s);
  return Number.isFinite(num) ? num : null;
}

function s(v: FormDataEntryValue | null): string | null {
  if (v === null) return null;
  const t = String(v).trim();
  return t === "" ? null : t;
}

/**
 * 1選手分の成績を upsert する。フォームは1選手1form。
 */
export async function savePlayerStats(formData: FormData) {
  const game_id = String(formData.get("game_id") ?? "");
  const player_id = String(formData.get("player_id") ?? "");
  if (!game_id || !player_id) throw new Error("game_id, player_id が必要です");

  const row = {
    game_id,
    player_id,
    // 打者
    plate_appearances: n(formData.get("plate_appearances")) ?? 0,
    ab: n(formData.get("ab")) ?? 0,
    hits: n(formData.get("hits")) ?? 0,
    rbi: n(formData.get("rbi")) ?? 0,
    sb: n(formData.get("sb")) ?? 0,
    batting_detail: s(formData.get("batting_detail")),
    fielding_great: s(formData.get("fielding_great")),
    // 投手
    ip: n(formData.get("ip")) ?? 0,
    er: n(formData.get("er")) ?? 0,
    runs_allowed: n(formData.get("runs_allowed")) ?? 0,
    pitcher_so: n(formData.get("pitcher_so")) ?? 0,
    pitcher_bb: n(formData.get("pitcher_bb")) ?? 0,
    hbp_allowed: n(formData.get("hbp_allowed")) ?? 0,
    pitcher_h: n(formData.get("pitcher_h")) ?? 0,
    hr_allowed: n(formData.get("hr_allowed")) ?? 0,
  };

  const supabase = getSupabaseServerClient();
  const { error } = await supabase
    .from("game_stats")
    .upsert(row, { onConflict: "game_id,player_id" });
  if (error) throw new Error(`成績保存に失敗: ${error.message}`);

  revalidatePath(`/stats/input/${game_id}`);
  revalidatePath(`/schedule/${game_id}`);
}

/**
 * 全選手の成績を一括 upsert する。
 * 値が入っていない(全てゼロ/空)選手はスキップする。
 */
export async function saveBulkPlayerStats(formData: FormData) {
  const game_id = String(formData.get("game_id") ?? "");
  const payload = String(formData.get("payload") ?? "");
  if (!game_id || !payload) return;

  type Row = {
    player_id: string;
    plate_appearances: number;
    ab: number;
    hits: number;
    rbi: number;
    sb: number;
    batting_detail: string | null;
    fielding_great: string | null;
    ip: number;
    er: number;
    runs_allowed: number;
    pitcher_so: number;
    pitcher_bb: number;
    hbp_allowed: number;
    pitcher_h: number;
    hr_allowed: number;
  };

  let rows: Row[] = [];
  try {
    rows = JSON.parse(payload);
  } catch {
    return;
  }

  // 入力なしの行(全フィールドが0 or 空)はスキップ
  const meaningful = rows.filter((r) => {
    const numFields = [
      r.plate_appearances,
      r.ab,
      r.hits,
      r.rbi,
      r.sb,
      r.ip,
      r.er,
      r.runs_allowed,
      r.pitcher_so,
      r.pitcher_bb,
      r.hbp_allowed,
      r.pitcher_h,
      r.hr_allowed,
    ];
    const hasNumber = numFields.some((v) => (v ?? 0) > 0);
    const hasText = (r.batting_detail ?? "") !== "" || (r.fielding_great ?? "") !== "";
    return hasNumber || hasText;
  });

  const supabase = getSupabaseServerClient();
  if (meaningful.length === 0) {
    revalidatePath(`/stats/input/${game_id}`);
    return;
  }

  const records = meaningful.map((r) => ({
    game_id,
    player_id: r.player_id,
    plate_appearances: r.plate_appearances ?? 0,
    ab: r.ab ?? 0,
    hits: r.hits ?? 0,
    rbi: r.rbi ?? 0,
    sb: r.sb ?? 0,
    batting_detail: r.batting_detail ?? null,
    fielding_great: r.fielding_great ?? null,
    ip: r.ip ?? 0,
    er: r.er ?? 0,
    runs_allowed: r.runs_allowed ?? 0,
    pitcher_so: r.pitcher_so ?? 0,
    pitcher_bb: r.pitcher_bb ?? 0,
    hbp_allowed: r.hbp_allowed ?? 0,
    pitcher_h: r.pitcher_h ?? 0,
    hr_allowed: r.hr_allowed ?? 0,
  }));

  const { error } = await supabase
    .from("game_stats")
    .upsert(records, { onConflict: "game_id,player_id" });
  if (error) throw new Error(`一括保存に失敗: ${error.message}`);

  revalidatePath(`/stats/input/${game_id}`);
  revalidatePath(`/schedule/${game_id}`);
}

export async function deletePlayerStats(formData: FormData) {
  const game_id = String(formData.get("game_id") ?? "");
  const player_id = String(formData.get("player_id") ?? "");
  if (!game_id || !player_id) return;
  const supabase = getSupabaseServerClient();
  await supabase
    .from("game_stats")
    .delete()
    .eq("game_id", game_id)
    .eq("player_id", player_id);
  revalidatePath(`/stats/input/${game_id}`);
}

export async function saveGameMeta(formData: FormData) {
  const game_id = String(formData.get("game_id") ?? "");
  if (!game_id) throw new Error("game_id が必要です");

  const updates: Record<string, unknown> = {};
  const our = n(formData.get("our_score"));
  const opp = n(formData.get("opp_score"));
  const status = s(formData.get("status"));
  const final_comment = s(formData.get("final_comment"));
  if (our !== null) updates.our_score = our;
  if (opp !== null) updates.opp_score = opp;
  if (status) updates.status = status;
  if (final_comment !== null) updates.final_comment = final_comment;

  const supabase = getSupabaseServerClient();
  await supabase.from("games").update(updates).eq("id", game_id);
  revalidatePath(`/stats/input/${game_id}`);
  revalidatePath(`/schedule/${game_id}`);
}

/**
 * イニング毎スコアを一括保存する。
 * フォーム: our_inning_1, opp_inning_1, ..., our_inning_N, opp_inning_N
 */
export async function saveInningsScore(formData: FormData) {
  const game_id = String(formData.get("game_id") ?? "");
  if (!game_id) throw new Error("game_id が必要です");
  const maxInnings = Number(formData.get("max_innings") ?? "9") || 9;

  const supabase = getSupabaseServerClient();
  await supabase.from("innings_score").delete().eq("game_id", game_id);

  const rows: { game_id: string; inning: number; our_score: number; opp_score: number }[] = [];
  let ourTotal = 0;
  let oppTotal = 0;
  for (let i = 1; i <= maxInnings; i++) {
    const our = n(formData.get(`our_inning_${i}`)) ?? 0;
    const opp = n(formData.get(`opp_inning_${i}`)) ?? 0;
    if (our === 0 && opp === 0) continue;
    rows.push({ game_id, inning: i, our_score: our, opp_score: opp });
    ourTotal += our;
    oppTotal += opp;
  }
  if (rows.length > 0) {
    await supabase.from("innings_score").insert(rows);
  }

  // 合計スコアも自動更新
  await supabase
    .from("games")
    .update({ our_score: ourTotal, opp_score: oppTotal })
    .eq("id", game_id);

  revalidatePath(`/stats/input/${game_id}`);
  revalidatePath(`/schedule/${game_id}`);
}
