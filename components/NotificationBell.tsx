import Link from "next/link";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export default async function NotificationBell() {
  const supabase = getSupabaseServerClient();
  let unread = 0;
  try {
    const { count } = await supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("is_read", false);
    unread = count ?? 0;
  } catch {
    unread = 0;
  }

  return (
    <Link
      href="/notifications"
      className="relative inline-flex items-center justify-center w-10 h-10 rounded-full bg-[var(--pawapro-navy2)] hover:bg-[#1f437a]"
      aria-label="通知"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        className="w-6 h-6 text-[var(--pawapro-gold)]"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
        />
      </svg>
      {unread > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[var(--pawapro-red)] text-white text-xs font-bold flex items-center justify-center">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
