import Link from "next/link";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import MonthCalendar from "@/components/MonthCalendar";
import type { Game } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SchedulePage() {
  const supabase = getSupabaseServerClient();
  const { data } = await supabase
    .from("games")
    .select("*")
    .order("game_date", { ascending: true });
  const games = (data as Game[] | null) ?? [];

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = games.filter((g) => g.game_date >= today);
  const past = games.filter((g) => g.game_date < today).reverse();

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-8">
      <header className="flex items-center justify-between gap-3 flex-wrap">
        <h1 className="bignum text-3xl">日程</h1>
        <Link
          href="/schedule/new"
          className="bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-4 py-2 rounded-lg shadow hover:brightness-95"
        >
          ＋ 試合を登録
        </Link>
      </header>

      {/* 月カレンダー */}
      <section>
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          月カレンダー
        </h2>
        <MonthCalendar
          games={games.map((g) => ({
            id: g.id,
            game_date: g.game_date,
            opponent_name: g.opponent_name,
          }))}
        />
      </section>

      {/* 今後の試合 */}
      <section>
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          今後の試合 ({upcoming.length})
        </h2>
        {upcoming.length === 0 ? (
          <Empty>登録されている試合はありません。</Empty>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((g) => (
              <GameRow key={g.id} game={g} />
            ))}
          </ul>
        )}
      </section>

      {/* 過去の試合 */}
      {past.length > 0 && (
        <section>
          <h2 className="text-lg font-extrabold text-zinc-700 mb-3">
            過去の試合 ({past.length})
          </h2>
          <ul className="space-y-2">
            {past.slice(0, 10).map((g) => (
              <GameRow key={g.id} game={g} />
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}

function GameRow({ game }: { game: Game }) {
  const date = new Date(game.game_date);
  const w = "日月火水木金土"[date.getDay()];
  return (
    <li>
      <Link
        href={`/schedule/${game.id}`}
        className="pawapro-panel p-4 flex items-center justify-between gap-3 hover:bg-zinc-50"
      >
        <div>
          <p className="bignum text-xl">
            {date.getMonth() + 1}/{date.getDate()} ({w})
          </p>
          <p className="text-base font-bold text-zinc-900 mt-1">
            vs {game.opponent_name ?? "未定"}
          </p>
          {game.location && (
            <p className="text-sm text-zinc-600">{game.location}</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          {game.start_time && (
            <span className="text-sm px-2 py-0.5 rounded bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold">
              {game.start_time.slice(0, 5)}
            </span>
          )}
          {game.status === "done" && game.our_score !== null && game.opp_score !== null && (
            <span className="text-base font-extrabold text-[var(--pawapro-navy)]">
              {game.our_score} - {game.opp_score}
            </span>
          )}
        </div>
      </Link>
    </li>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="pawapro-panel p-6 text-center text-zinc-700 font-semibold">
      {children}
    </div>
  );
}
