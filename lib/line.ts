import "server-only";
import { env } from "@/lib/env";

const BROADCAST_ENDPOINT = "https://api.line.me/v2/bot/message/broadcast";
const PUSH_ENDPOINT = "https://api.line.me/v2/bot/message/push";

/** LINE の対戦募集通知に付けるリンク(スカイツリーグのチーム管理画面) */
export const TS_TEAM_MAIN_URL = "https://ts-league.com/team/satta/main.php";

/**
 * LINE Messaging API でテキストメッセージを送信する。
 * 1回の呼び出しで最大 5 メッセージまで配列で送信可能。
 *
 * - 既定はブロードキャスト(公式アカウントを友だち追加した全員へ配信)。
 *   必要なのは LINE_CHANNEL_ACCESS_TOKEN のみ。
 * - LINE_USER_ID を設定した場合のみ、その対象(個人 or グループ)への Push に切り替わる。
 *
 * LINE_CHANNEL_ACCESS_TOKEN が未設定の場合は黙ってスキップ(cron 全体を落とさないため)。
 */
export async function sendLineText(text: string | string[]): Promise<void> {
  const token = env.line.accessToken;
  if (!token) {
    console.warn("[line] skipped: LINE_CHANNEL_ACCESS_TOKEN 未設定");
    return;
  }

  const messages = (Array.isArray(text) ? text : [text])
    .filter((t) => t.trim().length > 0)
    .slice(0, 5) // 1 リクエストで最大 5 メッセージ
    .map((t) => ({
      type: "text" as const,
      text: t.slice(0, 5000), // テキストは 5000 文字まで
    }));
  if (messages.length === 0) return;

  // LINE_USER_ID があれば Push、なければ全員宛てブロードキャスト
  const to = env.line.userId;
  const endpoint = to ? PUSH_ENDPOINT : BROADCAST_ENDPOINT;
  const payload = to ? { to, messages } : { messages };

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    const mode = to ? "Push" : "Broadcast";
    throw new Error(`LINE ${mode} failed: HTTP ${res.status} ${body}`);
  }
}
