"use client";

import { useState } from "react";

/**
 * 入力欄の右にコピーアイコンを付け、その入力値をクリップボードにコピーできるようにする小コンポーネント
 */
export default function CopyableField({
  name,
  defaultValue = "",
  type = "number",
  step,
  min,
  max,
  className = "",
  ariaLabel,
}: {
  name: string;
  defaultValue?: string | number;
  type?: "number" | "text";
  step?: number;
  min?: number;
  max?: number;
  className?: string;
  ariaLabel?: string;
}) {
  const [val, setVal] = useState(String(defaultValue ?? ""));
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch {
      /* ignore */
    }
  }

  return (
    <span className="inline-flex items-center gap-1">
      <input
        type={type}
        name={name}
        step={step}
        min={min}
        max={max}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        className={`w-14 text-center rounded border-2 border-zinc-300 px-1 py-0.5 text-sm font-bold tabular-nums ${className}`}
        aria-label={ariaLabel}
      />
      <button
        type="button"
        onClick={copy}
        className={`text-[10px] px-1 py-0.5 rounded border ${copied ? "bg-emerald-100 border-emerald-400 text-emerald-700" : "bg-white border-zinc-300 text-zinc-500 hover:bg-zinc-50"}`}
        aria-label="この値をコピー"
        title="コピー"
      >
        {copied ? "済" : "コピー"}
      </button>
    </span>
  );
}
