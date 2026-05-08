"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";

function nullIfEmpty(v: FormDataEntryValue | null): string | null {
  if (v === null) return null;
  const s = String(v).trim();
  return s === "" ? null : s;
}

export async function createGame(formData: FormData) {
  const game_date = nullIfEmpty(formData.get("game_date"));
  if (!game_date) throw new Error("試合日は必須です");

  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("games")
    .insert({
      game_date,
      start_time: nullIfEmpty(formData.get("start_time")),
      meet_time: nullIfEmpty(formData.get("meet_time")),
      location: nullIfEmpty(formData.get("location")),
      location_url: nullIfEmpty(formData.get("location_url")),
      opponent_name: nullIfEmpty(formData.get("opponent_name")),
      opponent_id: nullIfEmpty(formData.get("opponent_id")),
      opponent_url: nullIfEmpty(formData.get("opponent_url")),
    })
    .select("id")
    .single();
  if (error) throw new Error(error.message);

  revalidatePath("/schedule");
  redirect(`/schedule/${data.id}`);
}

export async function updateGame(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) throw new Error("id がありません");
  const game_date = nullIfEmpty(formData.get("game_date"));
  if (!game_date) throw new Error("試合日は必須です");

  const supabase = getSupabaseServerClient();
  const { error } = await supabase
    .from("games")
    .update({
      game_date,
      start_time: nullIfEmpty(formData.get("start_time")),
      meet_time: nullIfEmpty(formData.get("meet_time")),
      location: nullIfEmpty(formData.get("location")),
      location_url: nullIfEmpty(formData.get("location_url")),
      opponent_name: nullIfEmpty(formData.get("opponent_name")),
      opponent_id: nullIfEmpty(formData.get("opponent_id")),
      opponent_url: nullIfEmpty(formData.get("opponent_url")),
      status: nullIfEmpty(formData.get("status")) ?? "scheduled",
    })
    .eq("id", id);
  if (error) throw new Error(error.message);

  revalidatePath("/schedule");
  revalidatePath(`/schedule/${id}`);
  redirect(`/schedule/${id}`);
}

export async function deleteGame(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const supabase = getSupabaseServerClient();
  await supabase.from("games").delete().eq("id", id);
  revalidatePath("/schedule");
  redirect("/schedule");
}
