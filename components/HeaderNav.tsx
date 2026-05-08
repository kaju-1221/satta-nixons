"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/schedule", label: "日程" },
  { href: "/players", label: "選手" },
  { href: "/recruitments", label: "募集" },
];

export default function HeaderNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // ページ遷移したら閉じる
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <>
      {/* デスクトップ: 横並び */}
      <div className="hidden sm:flex items-center gap-3 text-base">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="px-2 font-semibold hover:underline"
          >
            {l.label}
          </Link>
        ))}
      </div>

      {/* スマホ: ハンバーガーメニュー */}
      <div className="sm:hidden relative">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-label="メニュー"
          aria-expanded={open}
          className="w-10 h-10 rounded inline-flex items-center justify-center hover:bg-[var(--pawapro-navy2)]"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="w-6 h-6 text-[var(--pawapro-gold)]"
          >
            {open ? (
              <path d="M6 18L18 6M6 6l12 12" />
            ) : (
              <>
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </>
            )}
          </svg>
        </button>

        {open && (
          <>
            {/* 背景クリックで閉じる用のオーバーレイ */}
            <div
              className="fixed inset-0 z-10"
              onClick={() => setOpen(false)}
              aria-hidden
            />
            {/* メニュー本体 */}
            <div className="absolute right-0 top-12 z-20 bg-white border-2 border-[var(--pawapro-gold)] rounded-lg shadow-lg py-1 min-w-[140px]">
              {LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`block px-4 py-2.5 font-bold text-[var(--pawapro-navy)] hover:bg-zinc-100 ${pathname === l.href ? "bg-[var(--pawapro-cream)]" : ""}`}
                >
                  {l.label}
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}
