import { getSupabaseServerClient } from "@/lib/supabase/server";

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

  return (
    <main className="max-w-3xl mx-auto px-4 py-6">
      <h1 className="font-display text-3xl text-[var(--pawapro-navy)] mb-5">
        通知
      </h1>
      {items.length === 0 ? (
        <div className="pawapro-panel p-6 text-center text-base text-zinc-500">
          通知はまだありません。
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((n) => (
            <li
              key={n.id}
              className={`pawapro-panel p-5 ${n.is_read ? "opacity-60" : ""}`}
            >
              <p className="font-bold text-base text-[var(--pawapro-navy)]">
                {n.title}
              </p>
              {n.body && (
                <p className="text-sm text-zinc-700 mt-2">{n.body}</p>
              )}
              <p className="text-xs text-zinc-400 mt-2">
                {new Date(n.created_at).toLocaleString("ja-JP")}
              </p>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
