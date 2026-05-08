"use client";

import { useState } from "react";

export default function CopyButton({
  text,
  label = "コピー",
  className = "",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function handle() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // フォールバック: textarea を使う方式
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  return (
    <button
      type="button"
      onClick={handle}
      className={`bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-4 py-2 rounded-lg hover:brightness-95 ${className}`}
    >
      {copied ? "✅ コピーしました" : `📋 ${label}`}
    </button>
  );
}
