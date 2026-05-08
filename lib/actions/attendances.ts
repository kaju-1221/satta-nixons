"use server";
import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";

type AttendanceStatus = "attending" | "absent" | "undecided";

export async function setAttendance(formData: FormData) {
  const game_id = String(formData.get("game_id") ?? "");
  const player_id = String(formData.get("player_id") ?? "");
  const status = String(formData.get("status") ?? "") as AttendanceStatus;
  if (!game_id || !player_id) return;
  if (!["attending", "absent", "undecided"].includes(status)) return;

  const supabase = getSupabaseServerClient();
  await supabase.from("attendances").upsert(
    {
      game_id,
      player_id,
      status,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "game_id,player_id" }
  );
  revalidatePath(`/schedule/${game_id}`);
}
