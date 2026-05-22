import "server-only";
import { env } from "@/lib/env";

const PUSH_ENDPOINT = "https://api.line.me/v2/bot/message/push";

/**
 * LINE Messaging API の Push API を呼び、指定ユーザーにテキストメッセージを送信する。
 * 1回の呼び出しで最大 5 メッセージまで配列で送信可能。
 *
 * 環境変数 LINE_CHANNEL_ACCESS_TOKEN / LINE_USER_ID が未設定の場合は黙ってスキップ
 * (cron 全体を落とさないため)。
 */
export async function sendLineText(text: string | string[]): Promise<void> {
  const token = env.line.accessToken;
  const to = env.line.userId;
  if (!token || !to) {
    console.warn("[line] skipped: LINE_CHANNEL_ACCESS_TOKEN / LINE_USER_ID 未設定");
    return;
  }

  const messages = (Array.isArray(text) ? text : [text])
    .filter((t) => t.trim().length > 0)
    .slice(0, 5) // Push API は 1 リクエストで最大 5 メッセージ
    .map((t) => ({
      type: "text" as const,
      text: t.slice(0, 5000), // テキストは 5000 文字まで
    }));
  if (messages.length === 0) return;

  const res = await fetch(PUSH_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ to, messages }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`LINE Push failed: HTTP ${res.status} ${body}`);
  }
}
