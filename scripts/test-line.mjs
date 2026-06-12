/**
 * LINE 通知のテスト送信スクリプト。
 *
 * 使い方:
 *   1. .env.local に LINE_CHANNEL_ACCESS_TOKEN=（長期チャネルアクセストークン）を設定
 *   2. 次を実行:
 *        node --env-file=.env.local scripts/test-line.mjs
 *
 *   - LINE_USER_ID 未設定: 友だち全員へブロードキャスト
 *   - LINE_USER_ID 設定時: その対象へ Push（自分だけにテストしたい場合）
 *
 * 任意で第1引数にメッセージを渡せます:
 *   node --env-file=.env.local scripts/test-line.mjs "好きな文面"
 */

const BROADCAST_ENDPOINT = "https://api.line.me/v2/bot/message/broadcast";
const PUSH_ENDPOINT = "https://api.line.me/v2/bot/message/push";

const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
const to = process.env.LINE_USER_ID;

if (!token) {
  console.error(
    "✗ LINE_CHANNEL_ACCESS_TOKEN が未設定です。\n" +
      "  .env.local に設定してから次で実行してください:\n" +
      "    node --env-file=.env.local scripts/test-line.mjs"
  );
  process.exit(1);
}

const text =
  process.argv[2] ??
  `🔔 SattaNixons テスト通知\nLINE連携の動作確認です（このメッセージはテストです）。\n送信時刻: ${new Date().toLocaleString("ja-JP")}`;

const endpoint = to ? PUSH_ENDPOINT : BROADCAST_ENDPOINT;
const mode = to ? "Push（特定対象）" : "Broadcast（友だち全員）";
const payload = to
  ? { to, messages: [{ type: "text", text }] }
  : { messages: [{ type: "text", text }] };

console.log(`送信モード: ${mode}`);
console.log(`本文:\n${text}\n`);

const res = await fetch(endpoint, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(payload),
});

if (res.ok) {
  console.log(`✓ 送信成功 (HTTP ${res.status})`);
  console.log("LINEアプリで届いているか確認してください。");
} else {
  const body = await res.text().catch(() => "");
  console.error(`✗ 送信失敗: HTTP ${res.status}`);
  console.error(body);
  // よくある原因のヒント
  if (res.status === 401) {
    console.error(
      "→ 401: トークンが無効/期限切れの可能性。LINE Developers で長期アクセストークンを再発行してください。"
    );
  } else if (res.status === 403) {
    console.error(
      "→ 403: プランや権限の問題。Messaging APIが有効か、ブロードキャスト権限があるか確認してください。"
    );
  } else if (res.status === 400 && !to) {
    console.error(
      "→ 400: 友だちが0人だとブロードキャストできません。先に公式アカウントを友だち追加してください。"
    );
  }
  process.exit(1);
}
