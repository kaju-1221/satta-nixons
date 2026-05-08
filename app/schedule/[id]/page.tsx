import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import AttendanceSection from "@/components/AttendanceSection";
import CopyButton from "@/components/CopyButton";
import { generateAnnounceText, generateStatsRequestText } from "@/lib/announce";
import { deleteGame } from "@/lib/actions/games";
import type { Game, Player } from "@/lib/types";
import { publicEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function GameDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = getSupabaseServerClient();

  const [{ data: game }, { data: players }, { data: attendances }] =
    await Promise.all([
      supabase.from("games").select("*").eq("id", id).maybeSingle(),
      supabase.from("players").select("id, name").order("name"),
      supabase.from("attendances").select("*").eq("game_id", id),
    ]);

  if (!game) notFound();
  const g = game as Game;

  const playerList = (players as Player[] | null) ?? [];
  const attList = (attendances as { game_id: string; player_id: string; status: "attending" | "absent" | "undecided" }[] | null) ?? [];

  const counts = {
    attending: attList.filter((a) => a.status === "attending").length,
    absent: attList.filter((a) => a.status === "absent").length,
    undecided: attList.filter((a) => a.status === "undecided").length,
  };

  const announceText = generateAnnounceText({
    game: g,
    siteUrl: publicEnv.siteUrl,
    attendingCount: counts.attending,
    absentCount: counts.absent,
    undecidedCount: counts.undecided,
  });
  const statsRequestText = generateStatsRequestText({
    game: g,
    siteUrl: publicEnv.siteUrl,
  });

  const dateLabel = formatDate(g.game_date);

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-8">
      <Link
        href="/schedule"
        className="text-sm text-[var(--pawapro-navy)] underline font-bold"
      >
        ← 日程一覧に戻る
      </Link>

      {/* 試合情報 */}
      <section className="pawapro-panel p-6">
        <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
          <p className="bignum text-4xl">{dateLabel}</p>
          {g.start_time && (
            <span className="text-base px-3 py-1.5 rounded-lg bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold">
              {g.start_time.slice(0, 5)}
            </span>
          )}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-base">
          <dt className="text-zinc-600 font-bold">対戦相手</dt>
          <dd className="font-extrabold text-zinc-900">
            {g.opponent_url ? (
              <a
                href={g.opponent_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--pawapro-navy)] underline"
              >
                {g.opponent_name ?? "未定"}
              </a>
            ) : (
              (g.opponent_name ?? "未定")
            )}
          </dd>
          <dt className="text-zinc-600 font-bold">集合時間</dt>
          <dd className="font-extrabold text-lg text-[var(--pawapro-navy)]">
            {g.meet_time?.slice(0, 5) ?? "—"}
          </dd>
          <dt className="text-zinc-600 font-bold">場所</dt>
          <dd className="font-extrabold text-zinc-900">
            {g.location_url ? (
              <a
                href={g.location_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--pawapro-navy)] underline"
              >
                {g.location ?? "—"}
              </a>
            ) : (
              (g.location ?? "—")
            )}
          </dd>
        </dl>

        <div className="flex items-center gap-2 mt-4 flex-wrap">
          <Link
            href={`/lineup/${g.id}`}
            className="bg-[var(--pawapro-navy)] text-white text-sm font-extrabold px-4 py-1.5 rounded hover:bg-[var(--pawapro-navy2)]"
          >
            ⚾ オーダー作成
          </Link>
          <Link
            href={`/stats/input/${g.id}`}
            className="bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] text-sm font-extrabold px-4 py-1.5 rounded hover:brightness-95"
          >
            📝 成績入力
          </Link>
          <Link
            href={`/schedule/${g.id}/edit`}
            className="text-sm px-3 py-1.5 rounded border-2 border-zinc-300 hover:bg-zinc-100 font-bold"
          >
            編集
          </Link>
          <form action={deleteGame}>
            <input type="hidden" name="id" value={g.id} />
            <button
              type="submit"
              className="text-sm px-3 py-1.5 rounded border-2 border-red-300 text-red-700 hover:bg-red-50 font-bold"
            >
              削除
            </button>
          </form>
        </div>
      </section>

      {/* 出欠 */}
      <section>
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          出欠
        </h2>
        <AttendanceSection
          gameId={g.id}
          players={playerList}
          attendances={attList.map((a) => ({
            game_id: a.game_id,
            player_id: a.player_id,
            status: a.status,
          }))}
        />
      </section>

      {/* 告知文(出欠登録用) */}
      <section>
        <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
          <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">
            LINE貼り付け用 告知文(出欠依頼)
          </h2>
          <CopyButton text={announceText} label="告知文をコピー" />
        </div>
        <pre className="pawapro-panel p-4 whitespace-pre-wrap text-base text-zinc-900 leading-relaxed font-sans">
          {announceText}
        </pre>
      </section>

      {/* 告知文(成績入力依頼) */}
      <section>
        <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
          <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)]">
            LINE貼り付け用 告知文(成績入力依頼)
          </h2>
          <CopyButton text={statsRequestText} label="告知文をコピー" />
        </div>
        <pre className="pawapro-panel p-4 whitespace-pre-wrap text-base text-zinc-900 leading-relaxed font-sans">
          {statsRequestText}
        </pre>
      </section>
    </main>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getMonth() + 1}/${d.getDate()} (${"日月火水木金土"[d.getDay()]})`;
}
