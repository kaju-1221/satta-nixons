"use client";

import { useState } from "react";

export default function ShareLinkButton({
  url,
  label = "🔗 共有リンクをコピー",
  className = "bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)]",
}: {
  url: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = url;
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
      onClick={copy}
      className={`text-sm font-extrabold px-4 py-2 rounded-lg hover:brightness-95 ${className}`}
      title={url}
    >
      {copied ? "✅ コピーしました" : label}
    </button>
  );
}
