"use server";
import { revalidatePath } from "next/cache";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const BUCKET = "player-photos";

/**
 * 選手の顔写真をアップロードする。
 * 既存写真があれば置き換え。
 */
export async function uploadPlayerPhoto(formData: FormData) {
  const player_id = String(formData.get("player_id") ?? "");
  const file = formData.get("photo");
  if (!player_id || !(file instanceof File) || file.size === 0) return;

  const supabase = getSupabaseServerClient();

  // ファイル名は player_id + 拡張子で固定(同じ選手は1枚)
  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${player_id}.${ext}`;

  // 既存ファイル削除(別拡張子の残存対策)
  await supabase.storage
    .from(BUCKET)
    .remove([`${player_id}.jpg`, `${player_id}.jpeg`, `${player_id}.png`, `${player_id}.webp`]);

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { upsert: true, contentType: file.type });
  if (upErr) throw new Error(`アップロード失敗: ${upErr.message}`);

  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
  // キャッシュ回避のため timestamp を付ける
  const url = `${pub.publicUrl}?t=${Date.now()}`;

  await supabase.from("players").update({ photo_url: url }).eq("id", player_id);

  revalidatePath("/players");
  revalidatePath(`/players/${player_id}/edit`);
}

export async function deletePlayerPhoto(formData: FormData) {
  const player_id = String(formData.get("player_id") ?? "");
  if (!player_id) return;
  const supabase = getSupabaseServerClient();
  await supabase.storage
    .from(BUCKET)
    .remove([
      `${player_id}.jpg`,
      `${player_id}.jpeg`,
      `${player_id}.png`,
      `${player_id}.webp`,
    ]);
  await supabase.from("players").update({ photo_url: null }).eq("id", player_id);
  revalidatePath("/players");
  revalidatePath(`/players/${player_id}/edit`);
}
