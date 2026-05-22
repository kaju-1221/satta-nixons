"use client";

import { useState, useTransition } from "react";
import {
  refreshRecruitments,
  type RefreshResult,
} from "@/lib/actions/recruitments";

export default function RefreshRecruitmentsButton() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [isError, setIsError] = useState(false);

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setMessage(null);
          setIsError(false);
          startTransition(async () => {
            try {
              const r: RefreshResult = await refreshRecruitments();
              const lineMsg = r.line_error
                ? ` / LINE: ❌ ${r.line_error}`
                : r.line_sent > 0
                  ? ` / LINE 通知 ${r.line_sent} 件送信`
                  : "";
              setMessage(
                `✅ 新規 ${r.inserted} 件追加 (うち土曜 ${r.saturday_new} 件) / 募集中 ${r.active} 件 / 取得 ${r.total} 件${lineMsg}`
              );
            } catch (e) {
              const msg = e instanceof Error ? e.message : String(e);
              setMessage(`❌ ${msg}`);
              setIsError(true);
            }
          });
        }}
        className="bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-5 py-2 rounded-lg shadow hover:brightness-95 disabled:opacity-50"
      >
        {pending ? "取得中..." : "🔄 最新を取得"}
      </button>
      {message && (
        <span
          className={`text-sm font-bold ${
            isError ? "text-red-700" : "text-emerald-700"
          }`}
        >
          {message}
        </span>
      )}
    </div>
  );
}
