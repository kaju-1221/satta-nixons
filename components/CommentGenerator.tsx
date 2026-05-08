"use client";

import { useState } from "react";
import { saveGameMeta } from "@/lib/actions/stats";

type Props = {
  gameId: string;
  date: string;
  opponent: string | null;
  ourScore: number | null;
  oppScore: number | null;
  initialComment?: string | null;
};

const Q = [
  {
    key: "reflection",
    label: "今回の試合を振り返ってみて?",
    note: "※ 相手チームへの御礼を必ず明記",
  },
  { key: "pitching", label: "投手陣の調子は?" },
  { key: "batting", label: "打線の調子は?" },
  { key: "keyInning", label: "ポイントとなったイニングは?" },
  { key: "nextGame", label: "次戦に向けての意気込みをお聞かせください!" },
] as const;

const MIN_CHARS = 12; // 各回答の最小文字数
const TARGET_OUTPUT_CHARS = 75; // 生成される各セクションの最低文字数

function charLength(s: string): number {
  // 絵文字や合字も1文字としてカウント
  return [...s].length;
}

export default function CommentGenerator({
  gameId,
  date,
  opponent,
  ourScore,
  oppScore,
  initialComment,
}: Props) {
  const [answers, setAnswers] = useState<Record<string, string>>({
    reflection: "",
    pitching: "",
    batting: "",
    keyInning: "",
    nextGame: "",
  });
  const [comment, setComment] = useState(initialComment ?? "");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  const allValid = Q.every((q) => charLength(answers[q.key] ?? "") >= MIN_CHARS);

  async function generate() {
    setError(null);
    if (!allValid) {
      setError(`5つの質問すべてに ${MIN_CHARS} 文字以上で回答してください。`);
      return;
    }
    setGenerating(true);
    try {
      const res = await fetch("/api/comment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          opponent,
          ourScore,
          oppScore,
          ...answers,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error ?? "生成失敗");
      setComment(json.comment);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setGenerating(false);
    }
  }

  async function copyComment() {
    if (!comment) return;
    await navigator.clipboard.writeText(comment);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function persist() {
    const fd = new FormData();
    fd.set("game_id", gameId);
    fd.set("final_comment", comment);
    await saveGameMeta(fd);
    setSavedAt(new Date());
  }

  return (
    <div className="pawapro-panel p-5 space-y-4">
      <h3 className="text-lg font-extrabold text-[var(--pawapro-navy)]">
        📝 試合コメント生成
      </h3>
      <p className="text-sm text-zinc-600">
        5つの質問に各 <b>{MIN_CHARS} 文字以上</b>でキーワード程度を入力すればOK。
        AIが各テーマ <b>{TARGET_OUTPUT_CHARS} 文字以上</b>に膨らませて自然な文章にまとめます。
      </p>

      <div className="space-y-3">
        {Q.map((q) => {
          const len = charLength(answers[q.key] ?? "");
          const ok = len >= MIN_CHARS;
          return (
            <label key={q.key} className="block">
              <span className="text-sm font-bold text-zinc-800">
                {q.label}
                {"note" in q && q.note ? (
                  <span className="text-xs text-[var(--pawapro-red)] ml-1">
                    {q.note}
                  </span>
                ) : null}
              </span>
              <textarea
                value={answers[q.key]}
                onChange={(e) =>
                  setAnswers((p) => ({ ...p, [q.key]: e.target.value }))
                }
                rows={2}
                className={`mt-1 w-full rounded border-2 px-3 py-1.5 text-base ${ok ? "border-zinc-300" : "border-red-300 bg-red-50"}`}
              />
              <span
                className={`text-xs font-bold ${ok ? "text-emerald-700" : "text-red-700"}`}
              >
                {len} / {MIN_CHARS} 文字
                {ok ? " ✓" : ` (あと ${MIN_CHARS - len})`}
              </span>
            </label>
          );
        })}
      </div>

      <button
        type="button"
        onClick={generate}
        disabled={!allValid || generating}
        className="bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-5 py-2 rounded-lg disabled:opacity-50"
      >
        {generating ? "✨ 生成中..." : "✨ AI で試合コメントを生成"}
      </button>

      {error && (
        <p className="text-sm text-red-700 font-bold">⚠️ {error}</p>
      )}

      {comment && (
        <div>
          <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
            <span className="text-sm font-bold text-zinc-700">
              生成コメント (編集可)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={persist}
                className="text-sm bg-emerald-600 text-white font-bold px-3 py-1.5 rounded hover:bg-emerald-700"
              >
                💾 保存
              </button>
              <button
                type="button"
                onClick={copyComment}
                className="text-sm bg-[var(--pawapro-navy)] text-white font-bold px-3 py-1.5 rounded hover:bg-[var(--pawapro-navy2)]"
              >
                {copied ? "✓ コピー済" : "📋 コメントをコピー"}
              </button>
            </div>
          </div>
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={8}
            className="w-full rounded border-2 border-zinc-300 px-3 py-2 text-base leading-relaxed"
          />
          {savedAt && (
            <p className="text-xs text-emerald-700 font-bold mt-1">
              ✅ {savedAt.toLocaleTimeString("ja-JP")} に保存
            </p>
          )}
        </div>
      )}
    </div>
  );
}
