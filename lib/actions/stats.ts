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

  revalidatePath(`/stats/ts/${game_id}`);
  revalidatePath(`/schedule/${game_id}`);
}
