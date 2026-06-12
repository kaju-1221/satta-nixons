"use server";

import { revalidatePath } from "next/cache";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * 通知の既読管理。
 *
 * このアプリは認証なし運用で、通知は全員宛て(user_id = null)の共有データ。
 * RLS の update ポリシーは本人(user_id = auth.uid())のみ許可しているため、
 * 既読化は service role を使う admin クライアントで RLS をバイパスして行う。
 * → 「既読」はチーム全体で共有される(誰かが既読にすると全員の未読数が減る)。
 */

/** 1件を既読にする。<form action> から呼ばれる。 */
export async function markNotificationRead(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const supabase = getSupabaseAdminClient();
  await supabase.from("notifications").update({ is_read: true }).eq("id", id);
  revalidatePath("/notifications");
  revalidatePath("/", "layout"); // ヘッダーの通知ベルの未読数を更新
}

/** 未読をすべて既読にする。 */
export async function markAllNotificationsRead() {
  const supabase = getSupabaseAdminClient();
  await supabase
    .from("notifications")
    .update({ is_read: true })
    .eq("is_read", false);
  revalidatePath("/notifications");
  revalidatePath("/", "layout");
}
