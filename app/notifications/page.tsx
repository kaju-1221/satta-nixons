import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/actions/notifications";

export const dynamic = "force-dynamic";

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
};

export default async function NotificationsPage() {
  const supabase = getSupabaseServerClient();
  let items: NotificationRow[] = [];
  try {
    const { data } = await supabase
      .from("notifications")
      .select("id, type, title, body, link_url, is_read, created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    items = (data as NotificationRow[]) ?? [];
  } catch {
    items = [];
  }

  const unread = items.filter((n) => !n.is_read);
  const read = items.filter((n) => n.is_read);

  return (
    <main className="max-w-3xl mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-5">
        <h1 className="font-display text-3xl text-[var(--pawapro-navy)]">
          通知
        </h1>
        {unread.length > 0 && (
          <form action={markAllNotificationsRead}>
            <button
              type="submit"
              className="text-sm font-bold text-[var(--pawapro-navy)] underline underline-offset-2 hover:opacity-70"
            >
              すべて既読にする
            </button>
          </form>
        )}
      </div>

      {items.length === 0 ? (
        <div className="pawapro-panel p-6 text-center text-base text-zinc-500">
          通知はまだありません。
        </div>
      ) : (
        <div className="space-y-6">
          {/* 未読 */}
          <section>
            <h2 className="text-sm font-bold text-[var(--pawapro-navy)] mb-2">
              未読{unread.length > 0 ? ` (${unread.length})` : ""}
            </h2>
            {unread.length === 0 ? (
              <p className="text-sm text-zinc-400 px-1">未読の通知はありません。</p>
            ) : (
              <ul className="space-y-3">
                {unread.map((n) => (
                  <NotificationItem key={n.id} n={n} unread />
                ))}
              </ul>
            )}
          </section>

          {/* 既読 */}
          {read.length > 0 && (
            <section>
              <h2 className="text-sm font-bold text-zinc-400 mb-2">
                既読 ({read.length})
              </h2>
              <ul className="space-y-3">
                {read.map((n) => (
                  <NotificationItem key={n.id} n={n} unread={false} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </main>
  );
}

function NotificationItem({
  n,
  unread,
}: {
  n: NotificationRow;
  unread: boolean;
}) {
  return (
    <li className={`pawapro-panel p-5 ${unread ? "" : "opacity-60"}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {unread && (
            <span className="inline-block w-2 h-2 rounded-full bg-[var(--pawapro-red)] mr-2 align-middle" />
          )}
          {n.link_url ? (
            <a
              href={n.link_url}
              className="font-bold text-base text-[var(--pawapro-navy)] hover:underline"
            >
              {n.title}
            </a>
          ) : (
            <span className="font-bold text-base text-[var(--pawapro-navy)]">
              {n.title}
            </span>
          )}
          {n.body && (
            <p className="text-sm text-zinc-700 mt-2 whitespace-pre-line">
              {n.body}
            </p>
          )}
          <p className="text-xs text-zinc-400 mt-2">
            {new Date(n.created_at).toLocaleString("ja-JP")}
          </p>
        </div>
        {unread && (
          <form action={markNotificationRead} className="shrink-0">
            <input type="hidden" name="id" value={n.id} />
            <button
              type="submit"
              className="text-xs font-bold text-[var(--pawapro-navy)] border border-[var(--pawapro-navy)] rounded-full px-3 py-1 hover:bg-[var(--pawapro-navy)] hover:text-white whitespace-nowrap"
            >
              既読にする
            </button>
          </form>
        )}
      </div>
    </li>
  );
}
