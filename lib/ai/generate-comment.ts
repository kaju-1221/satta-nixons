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

  const prompt = [
    "以下の草野球試合の結果と、5つの質問への回答を元に、リーグ公式サイトに掲載する試合コメント文を作成してください。",
    "",
    `日付: ${input.date}`,
    `対戦相手: ${input.opponent ?? "未定"}`,
    `スコア: ${input.ourScore ?? "?"} - ${input.oppScore ?? "?"} (${win})`,
    "",
    "回答:",
    `Q1. ${QUESTIONS[0]}: ${input.reflection}`,
    `Q2. ${QUESTIONS[1]}: ${input.pitching}`,
    `Q3. ${QUESTIONS[2]}: ${input.batting}`,
    `Q4. ${QUESTIONS[3]}: ${input.keyInning}`,
    `Q5. ${QUESTIONS[4]}: ${input.nextGame}`,
    "",
    "条件:",
    "- チーム名は『Satta Nixons』または『当チーム』",
    "- 短い回答キーワードを元に、各テーマを75文字以上の自然な日本語文章に膨らませる",
    "- 5つの観点を1つの自然な文章として統合する(箇条書きやQ&A形式にしない)",
    "- 段落構成: ①試合振り返り+相手御礼 / ②投打の調子 / ③ポイント / ④次戦意気込み — 全体で500〜800文字",
    "- 相手チームへの御礼を必ず含める",
    "- 草野球らしい爽やかさ、ややフォーマル",
    "- 過剰な絵文字は使わない(0〜2個程度)",
    "- 先頭に【】や『』のラベルは付けない、本文のみ",
  ].join("\n");

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${env.geminiApiKey}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        maxOutputTokens: 1200,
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
