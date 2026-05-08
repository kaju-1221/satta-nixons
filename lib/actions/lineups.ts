"use server";
import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  computeAttendanceRates,
  generateLineup,
  type BattingMode,
  type LineupRow,
} from "@/lib/lineup-generator";
import type { Player } from "@/lib/types";

export type SavedLineupRow = LineupRow;

/**
 * 自動生成して DB に保存する。
 */
export async function autoGenerateLineup(formData: FormData) {
  const game_id = String(formData.get("game_id") ?? "");
  if (!game_id) throw new Error("game_id が必要です");
  const mode: BattingMode =
    String(formData.get("batting_mode") ?? "all") === "nine" ? "nine" : "all";

  const supabase = getSupabaseServerClient();

  const today = new Date().toISOString().slice(0, 10);
  const [
    { data: players },
    { data: attendances },
    { data: pastGames },
  ] = await Promise.all([
    supabase.from("players").select("*"),
    supabase.from("attendances").select("game_id, player_id, status").eq("game_id", game_id),
    supabase.from("games").select("id").lt("game_date", today),
  ]);

  const pastGameIds = (pastGames ?? []).map((g: { id: string }) => g.id);
  let pastAttendances: { game_id: string; player_id: string; status: string }[] = [];
  if (pastGameIds.length > 0) {
    const { data } = await supabase
      .from("attendances")
      .select("game_id, player_id, status")
      .in("game_id", pastGameIds);
    pastAttendances = (data as typeof pastAttendances) ?? [];
  }

  const playerList = (players as Player[] | null) ?? [];
  const rates = computeAttendanceRates(
    pastAttendances.map((a) => ({
      game_id: a.game_id,
      player_id: a.player_id,
      status: a.status as "attending" | "absent" | "undecided",
    })),
    playerList.map((p) => p.id)
  );

  const result = generateLineup({
    players: playerList,
    attendances:
      (attendances as {
        game_id: string;
        player_id: string;
        status: "attending" | "absent" | "undecided";
      }[]) ?? [],
    attendanceRates: rates,
    battingMode: mode,
  });

  // games の打順モードを保存
  await supabase.from("games").update({ batting_mode: mode }).eq("id", game_id);

  // 既存をクリアして保存
  await supabase.from("lineups").delete().eq("game_id", game_id);
  if (result.rows.length > 0) {
    await supabase.from("lineups").insert(
      result.rows.map((r) => ({
        game_id,
        player_id: r.player_id,
        batting_order: r.batting_order,
        position: r.position,
        innings_played: r.innings_played,
        start_inning: r.start_inning,
        end_inning: r.end_inning,
        second_position: r.second_position,
        second_start_inning: r.second_start_inning,
        third_position: r.third_position,
        third_start_inning: r.third_start_inning,
        pitcher_order: r.pitcher_order,
      }))
    );
  }

  revalidatePath(`/lineup/${game_id}`);
  revalidatePath(`/lineup/${game_id}/share`);
  revalidatePath(`/schedule/${game_id}`);
}

/**
 * オーダーを手動で更新する。クライアント側で並び替え/編集した結果を一括で受ける。
 */
export async function saveLineup(formData: FormData) {
  const game_id = String(formData.get("game_id") ?? "");
  const payload = String(formData.get("payload") ?? "");
  if (!game_id || !payload) return;

  let rows: SavedLineupRow[] = [];
  try {
    rows = JSON.parse(payload);
  } catch {
    return;
  }

  const supabase = getSupabaseServerClient();
  await supabase.from("lineups").delete().eq("game_id", game_id);
  if (rows.length > 0) {
    await supabase.from("lineups").insert(
      rows.map((r) => ({
        game_id,
        player_id: r.player_id,
        batting_order: r.batting_order,
        position: r.position,
        innings_played: r.innings_played,
        start_inning: r.start_inning,
        end_inning: r.end_inning,
        second_position: r.second_position,
        second_start_inning: r.second_start_inning,
        third_position: r.third_position,
        third_start_inning: r.third_start_inning,
        pitcher_order: r.pitcher_order,
      }))
    );
  }

  revalidatePath(`/lineup/${game_id}`);
  revalidatePath(`/lineup/${game_id}/share`);
  revalidatePath(`/schedule/${game_id}`);
}

export async function clearLineup(formData: FormData) {
  const game_id = String(formData.get("game_id") ?? "");
  if (!game_id) return;
  const supabase = getSupabaseServerClient();
  await supabase.from("lineups").delete().eq("game_id", game_id);
  revalidatePath(`/lineup/${game_id}`);
  revalidatePath(`/lineup/${game_id}/share`);
  revalidatePath(`/schedule/${game_id}`);
}
