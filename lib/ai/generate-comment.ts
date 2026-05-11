import { env } from "@/lib/env";

export type CommentInput = {
  date: string;
  opponent: string | null;
  ourScore: number | null;
  oppScore: number | null;
  /** 5質問の回答 */
  reflection: string;
  pitching: string;
  batting: string;
  keyInning: string;
  nextGame: string;
};

const QUESTIONS = [
  "今回の試合を振り返ってみて(相手チームへの御礼を必ず明記)",
  "投手陣の調子は",
  "打線の調子は",
  "ポイントとなったイニングは",
  "次戦に向けての意気込み",
];

const GEMINI_MODEL = "gemini-2.5-flash";

/**
 * 5質問の回答を統合して、スカイツリーグ管理画面に貼る試合コメントを Google Gemini で生成する。
 */
export async function generateGameComment(input: CommentInput): Promise<string> {
  if (!env.geminiApiKey) {
    throw new Error(
      "GEMINI_API_KEY が未設定です。.env.local で設定してください。"
    );
  }

  const win =
    input.ourScore !== null && input.oppScore !== null
      ? input.ourScore > input.oppScore
        ? "勝利"
        : input.ourScore < input.oppScore
          ? "敗戦"
          : "引き分け"
      : "結果不明";

  const opponentLabel = input.opponent ?? "対戦相手";
  const prompt = [
    "以下の草野球試合の結果と、5つの質問への短い回答を元に、リーグ公式サイトに掲載する試合コメント文を作成してください。",
    "",
    `日付: ${input.date}`,
    `対戦相手: ${input.opponent ?? "未定"}`,
    `スコア: ${input.ourScore ?? "?"} - ${input.oppScore ?? "?"} (${win})`,
    "",
    "回答(キーワード程度):",
    `Q1. ${QUESTIONS[0]}: ${input.reflection}`,
    `Q2. ${QUESTIONS[1]}: ${input.pitching}`,
    `Q3. ${QUESTIONS[2]}: ${input.batting}`,
    `Q4. ${QUESTIONS[3]}: ${input.keyInning}`,
    `Q5. ${QUESTIONS[4]}: ${input.nextGame}`,
    "",
    "重要な条件:",
    `- 5つの質問それぞれに対応する **75文字以上** の段落を順に作成する(1段落 = 1テーマ)`,
    `- Q1(試合の振り返り)の段落は、必ず冒頭に「${opponentLabel}様、本日は対戦いただきありがとうございました。」のような相手チームへの御礼の文言を入れる`,
    "- Q2〜Q5の各段落は、その質問のキーワードから自然に膨らませて75文字以上にする",
    "- チーム名は『Satta Nixons』または『当チーム』",
    "- 草野球らしい爽やかさ、ややフォーマルな日本語",
    "- 過剰な絵文字は使わない(0〜2個程度)",
    "- 段落と段落の間は空行で区切る",
    "- 先頭にラベル(【】や『』、Q1: など)は付けない、本文のみ",
    "- 全体で5段落、合計約400〜700文字",
  ].join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${env.geminiApiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 4096,
        // Gemini 2.5 Flash は思考(thinking)に多くのトークンを使うため、
        // thinkingBudget=0 で無効化して本文生成にトークンを集中
        thinkingConfig: { thinkingBudget: 0 },
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API エラー (HTTP ${res.status}): ${errText}`);
  }

  const json = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    error?: { message?: string };
  };

  if (json.error) {
    throw new Error(`Gemini API エラー: ${json.error.message ?? "unknown"}`);
  }

  const text = json.candidates?.[0]?.content?.parts
    ?.map((p) => p.text ?? "")
    .join("")
    .trim();

  if (!text) {
    throw new Error("Gemini から空のレスポンスが返ってきました");
  }
  return text;
}
