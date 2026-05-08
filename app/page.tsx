import Image from "next/image";
import Link from "next/link";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import ExternalLink from "@/components/ExternalLink";
import RankingTabs from "@/components/RankingTabs";
import type { Game, Player } from "@/lib/types";

export const dynamic = "force-dynamic";

type Standing = {
  rank: number;
  team: string;
  is_ours: boolean;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  league_name: string | null;
  updated_at: string;
};

export default async function Home() {
  const nextGame = await fetchNextGame();
  const top5 = await fetchTopPlayers();
  const standings = await fetchLeagueStandings();

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-10">
      {/* HERO ============================================================== */}
      <section className="pawapro-panel-dark overflow-hidden">
        <div className="grid sm:grid-cols-[auto_1fr] gap-5 p-6 sm:p-8 items-center">
          <Image
            src="/logo.jpg"
            alt="Satta Nixons ロゴ"
            width={150}
            height={150}
            className="rounded-2xl ring-4 ring-[var(--pawapro-gold)] mx-auto shadow-xl"
            priority
          />
          <div className="text-center sm:text-left space-y-3">
            <p className="inline-block bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] text-sm sm:text-base font-extrabold tracking-widest px-3 py-1 rounded">
              ⚾ TOKYO SKYTREE LEAGUE
            </p>
            <h1 className="team-logo-text text-5xl sm:text-7xl leading-[1.05]">
              SATTA
              <br />
              NIXONS
            </h1>
            <p className="text-lg sm:text-xl text-zinc-100 font-bold mt-2">
              サッタ・ニクソンズ
            </p>
          </div>
        </div>
        {/* 集合写真は実比率のまま、外枠の角丸に合わせて表示 */}
        <Image
          src="/team_photo.jpg"
          alt="Satta Nixons 集合写真"
          width={1477}
          height={1108}
          sizes="(max-width: 768px) 100vw, 768px"
          className="w-full h-auto"
          priority
        />
      </section>

      {/* 次回試合 ========================================================= */}
      <section>
        <SectionHeading label="NEXT GAME" subLabel="次回試合" />
        {nextGame ? (
          <NextGameCard game={nextGame} />
        ) : (
          <Empty>次回試合の登録はまだありません。</Empty>
        )}
      </section>

      {/* リーグ順位 ======================================================= */}
      <section>
        <SectionHeading label="LEAGUE STANDINGS" subLabel="リーグ順位" />
        <StandingsTable standings={standings} />
      </section>

      {/* 個人成績ランキング ================================================ */}
      <section>
        <SectionHeading label="TEAM RANKINGS" subLabel="部門別ランキング" />
        <RankingTabs players={top5} />
      </section>
    </main>
  );
}

/* ===== サブコンポーネント ============================================= */

function SectionHeading({
  label,
  subLabel,
}: {
  label: string;
  subLabel: string;
}) {
  return (
    <div className="flex items-center gap-3 mb-4 flex-wrap">
      <span className="scoreboard">{label}</span>
      <span className="text-lg font-extrabold text-[var(--pawapro-navy)]">
        {subLabel}
      </span>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="pawapro-panel p-6 text-center text-base text-zinc-700 font-semibold">
      {children}
    </div>
  );
}

function NextGameCard({ game }: { game: Game }) {
  const dateLabel = formatDate(game.game_date);
  return (
    <Link
      href={`/schedule/${game.id}`}
      className="block pawapro-panel p-6 hover:brightness-95 transition"
    >
      <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
        <p className="bignum text-4xl sm:text-5xl">{dateLabel}</p>
        <span className="text-base sm:text-lg px-3 py-1.5 rounded-lg bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold">
          {game.start_time?.slice(0, 5) ?? "時刻未定"}
        </span>
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-base">
        <dt className="text-zinc-600 font-bold">対戦相手</dt>
        <dd className="font-extrabold text-zinc-900">
          {game.opponent_name ?? "未定"}
          {game.opponent_url && (
            <ExternalLink
              href={game.opponent_url}
              className="ml-2 text-xs text-[var(--pawapro-navy)] underline"
            >
              成績ページ↗
            </ExternalLink>
          )}
        </dd>
        <dt className="text-zinc-600 font-bold">集合時間</dt>
        <dd className="font-extrabold text-lg text-[var(--pawapro-navy)]">
          {game.meet_time?.slice(0, 5) ?? "未定"}
        </dd>
        <dt className="text-zinc-600 font-bold">場所</dt>
        <dd className="font-extrabold text-zinc-900">
          {game.location ?? "未定"}
          {game.location_url && (
            <ExternalLink
              href={game.location_url}
              className="ml-2 text-xs text-[var(--pawapro-navy)] underline"
            >
              地図↗
            </ExternalLink>
          )}
        </dd>
      </dl>
      <p className="mt-4 text-right text-sm font-bold text-[var(--pawapro-navy)]">
        試合詳細へ →
      </p>
    </Link>
  );
}

function StandingsTable({ standings }: { standings: Standing[] }) {
  if (standings.length === 0) {
    return (
      <div className="pawapro-panel p-5">
        <p className="text-base text-zinc-700">
          リーグ順位は <strong>「⚾ 公式サイトから同期」</strong>{" "}
          ボタン(/players ページ)を押すと取得されます。
        </p>
      </div>
    );
  }
  const leagueName = standings[0]?.league_name;
  const updatedAt = standings[0]?.updated_at;
  return (
    <div className="pawapro-panel p-4">
      {leagueName && (
        <p className="text-sm font-bold text-zinc-700 mb-2">{leagueName}</p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[400px]">
          <thead>
            <tr className="border-b-2 border-zinc-300 text-zinc-600">
              <th className="py-1 w-10 text-center">順位</th>
              <th className="py-1 text-left">チーム名</th>
              <th className="py-1 w-10 text-center">勝</th>
              <th className="py-1 w-10 text-center">負</th>
              <th className="py-1 w-10 text-center">分</th>
              <th className="py-1 w-12 text-center">勝点</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((s) => (
              <tr
                key={s.team}
                className={`border-b border-zinc-100 ${s.is_ours ? "bg-amber-50 font-extrabold" : ""}`}
              >
                <td className="py-1 text-center font-display text-lg">
                  {s.rank}
                </td>
                <td className="py-1">{s.team}</td>
                <td className="py-1 text-center tabular-nums">{s.wins}</td>
                <td className="py-1 text-center tabular-nums">{s.losses}</td>
                <td className="py-1 text-center tabular-nums">{s.draws}</td>
                <td className="py-1 text-center tabular-nums">{s.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {updatedAt && (
        <p className="text-xs text-zinc-400 mt-2 text-right">
          最終更新: {new Date(updatedAt).toLocaleString("ja-JP")}
        </p>
      )}
    </div>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()} (${"日月火水木金土"[d.getDay()]})`;
}

/* ===== データ取得 ===================================================== */

async function fetchNextGame(): Promise<Game | null> {
  const supabase = getSupabaseServerClient();
  const today = new Date().toISOString().slice(0, 10);
  try {
    const { data } = await supabase
      .from("games")
      .select("*")
      .gte("game_date", today)
      .eq("status", "scheduled")
      .order("game_date", { ascending: true })
      .limit(1)
      .maybeSingle();
    return (data as Game | null) ?? null;
  } catch {
    return null;
  }
}

async function fetchTopPlayers(): Promise<Player[]> {
  const supabase = getSupabaseServerClient();
  try {
    const { data } = await supabase.from("players").select("*").limit(50);
    return (data as Player[] | null) ?? [];
  } catch {
    return [];
  }
}

async function fetchLeagueStandings(): Promise<Standing[]> {
  const supabase = getSupabaseServerClient();
  try {
    const { data } = await supabase
      .from("league_standings")
      .select("*")
      .order("rank", { ascending: true });
    return (data as Standing[] | null) ?? [];
  } catch {
    return [];
  }
}
