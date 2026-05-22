import { getSupabaseServerClient } from "@/lib/supabase/server";
import RefreshRecruitmentsButton from "@/components/RefreshRecruitmentsButton";

export const dynamic = "force-dynamic";

type Recruitment = {
  id: string;
  game_date: string;
  opponent_name: string | null;
  location: string | null;
  source_url: string | null;
  raw_html: string | null;
  detected_at: string;
};

export default async function RecruitmentsPage() {
  const supabase = getSupabaseServerClient();
  const today = new Date().toISOString().slice(0, 10);
  const [{ data }, { data: latest }] = await Promise.all([
    supabase
      .from("recruitments")
      .select("*")
      .gte("game_date", today)
      .order("game_date", { ascending: true }),
    supabase
      .from("recruitments")
      .select("detected_at")
      .order("detected_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const items = (data as Recruitment[] | null) ?? [];
  const lastDetectedAt = (latest as { detected_at: string } | null)
    ?.detected_at;

  const saturday = items.filter((r) => isSaturday(r.game_date));
  const others = items.filter((r) => !isSaturday(r.game_date));

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-8">
      <header className="space-y-3">
        <div>
          <h1 className="bignum text-3xl mb-1">現在募集中の試合</h1>
          <p className="text-base text-zinc-700">
            スカイツリーグの「対戦募集掲載済み」から日次で取得しています。
          </p>
        </div>
        <div className="pawapro-panel p-3 space-y-2">
          <RefreshRecruitmentsButton />
          {lastDetectedAt && (
            <p className="text-xs text-zinc-500">
              最終取得: {formatDateTime(lastDetectedAt)}
            </p>
          )}
        </div>
      </header>

      <section>
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          🔥 土曜開催 ({saturday.length})
        </h2>
        {saturday.length === 0 ? (
          <Empty>現在、土曜開催の募集はありません。</Empty>
        ) : (
          <ul className="space-y-2">
            {saturday.map((r) => (
              <RecruitmentCard key={r.id} r={r} highlight />
            ))}
          </ul>
        )}
      </section>

      {others.length > 0 && (
        <section>
          <h2 className="text-lg font-extrabold text-zinc-700 mb-3">
            その他の曜日 ({others.length})
          </h2>
          <ul className="space-y-2">
            {others.map((r) => (
              <RecruitmentCard key={r.id} r={r} />
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function isSaturday(iso: string): boolean {
  const d = new Date(iso);
  return d.getDay() === 6;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ja-JP", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function RecruitmentCard({
  r,
  highlight = false,
}: {
  r: Recruitment;
  highlight?: boolean;
}) {
  const d = new Date(r.game_date);
  const w = "日月火水木金土"[d.getDay()];
  const raw = r.raw_html ? safeJsonParse(r.raw_html) : null;
  return (
    <li
      className={`pawapro-panel p-4 ${highlight ? "ring-4 ring-[var(--pawapro-gold)]" : ""}`}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="bignum text-2xl">
          {d.getMonth() + 1}/{d.getDate()} ({w})
          {raw?.start_time && (
            <span className="ml-2 text-base font-bold text-zinc-600">
              {raw.start_time}〜
            </span>
          )}
        </p>
        {raw?.status && (
          <span className="text-xs px-2 py-0.5 rounded bg-zinc-200 text-zinc-700 font-bold">
            {raw.status}
          </span>
        )}
      </div>
      <p className="text-base font-bold text-zinc-900 mt-1">
        ⚾ {r.opponent_name ?? "?"}
      </p>
      {r.location && (
        <p className="text-sm text-zinc-600 mt-0.5">
          📍 {raw?.ward ?? ""} {r.location}
        </p>
      )}
      {raw?.detail && (
        <p className="text-sm text-zinc-700 mt-2 whitespace-pre-line border-t border-zinc-200 pt-2">
          {raw.detail.slice(0, 200)}
        </p>
      )}
    </li>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="pawapro-panel p-6 text-center text-base text-zinc-500">
      {children}
    </div>
  );
}

function safeJsonParse(s: string): {
  start_time?: string;
  status?: string;
  ward?: string;
  detail?: string;
} | null {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
