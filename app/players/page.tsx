import Link from "next/link";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import {
  createPlayer,
  deletePlayer,
  importFromOfficial,
  togglePitcherLimited,
} from "@/lib/actions/players";
import PositionPicker from "@/components/PositionPicker";
import { expandLegacyPositions } from "@/lib/positions";
import { isManager } from "@/lib/lineup-generator";
import type { Player } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PlayersPage() {
  const supabase = getSupabaseServerClient();
  const { data } = await supabase.from("players").select("*");
  const all = (data as Player[] | null) ?? [];

  // 背番号(number)で昇順ソート、数値変換できないものは末尾
  const players = [...all].sort((a, b) => {
    const an = numberOf(a);
    const bn = numberOf(b);
    if (an === bn) return a.name.localeCompare(b.name, "ja");
    return an - bn;
  });

  function numberOf(p: Player): number {
    const raw = (p.stats_json as Record<string, string>)?.number;
    if (!raw) return 9999;
    const n = Number(raw.replace(/[^\d.-]/g, ""));
    return Number.isFinite(n) ? n : 9999;
  }

  return (
    <main className="max-w-3xl mx-auto px-4 py-6 space-y-8">
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="bignum text-3xl mb-1">選手管理</h1>
          <p className="text-base text-zinc-700">
            公式サイトからの一括登録 + 手動で追加・編集も可能です。
          </p>
        </div>
        <form action={importFromOfficial}>
          <button
            type="submit"
            className="bg-[var(--pawapro-gold)] text-[var(--pawapro-navy)] font-extrabold px-4 py-2 rounded-lg shadow hover:brightness-95"
            title="公式サイトから 写真・背番号・経歴・紹介文・守備エリア・投手制限 を一括取得して反映します(数秒かかります)"
          >
            ⚾ 公式サイトから同期
          </button>
        </form>
      </header>

      {/* 追加フォーム */}
      <section className="pawapro-panel p-5">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          ＋ 選手を追加
        </h2>
        <form action={createPlayer} className="space-y-3">
          <label className="block">
            <span className="text-sm font-bold text-zinc-700">名前 *</span>
            <input
              type="text"
              name="name"
              required
              className="mt-1 w-full rounded-lg border-2 border-zinc-300 px-3 py-2 text-base focus:outline-none focus:border-[var(--pawapro-navy)]"
              placeholder="例: 鈴木 太郎"
            />
          </label>
          <div>
            <span className="text-sm font-bold text-zinc-700">
              守備位置(複数選択可)
            </span>
            <div className="mt-1">
              <PositionPicker />
            </div>
          </div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              name="is_pitcher_limited"
              className="w-5 h-5"
            />
            <span className="text-sm font-bold text-zinc-700">
              投手制限(1試合最大3イニング)
            </span>
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" name="is_manager" className="w-5 h-5" />
            <span className="text-sm font-bold text-zinc-700">
              マネージャー(出席してもオーダーに入れない)
            </span>
          </label>
          <button
            type="submit"
            className="bg-[var(--pawapro-navy)] text-white font-extrabold px-5 py-2.5 rounded-lg hover:bg-[var(--pawapro-navy2)]"
          >
            追加する
          </button>
        </form>
      </section>

      {/* 選手リスト */}
      <section>
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          登録済みの選手 ({players.length}名)
        </h2>
        {players.length === 0 ? (
          <div className="pawapro-panel p-6 text-center text-zinc-700 font-semibold">
            選手がまだ登録されていません。上のフォームから追加してください。
          </div>
        ) : (
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {players.map((p) => {
              const stats = (p.stats_json as Record<string, string>) ?? {};
              const number = stats.number;
              const profileText = stats.profile_text;
              return (
              <li key={p.id} className="pawapro-panel p-4">
                <div className="flex items-center gap-4 mb-3">
                  {p.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.photo_url}
                      alt={p.name}
                      className="w-24 h-24 rounded-full object-cover ring-4 ring-[var(--pawapro-gold)] shadow"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-zinc-200 flex items-center justify-center text-xs text-zinc-400 ring-4 ring-zinc-300">
                      No&nbsp;Photo
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      {number && (
                        <span className="inline-flex items-center justify-center min-w-[36px] h-7 px-2 rounded-full bg-[var(--pawapro-navy)] text-white font-extrabold text-sm tabular-nums">
                          #{number}
                        </span>
                      )}
                      <p className="bignum text-xl">{p.name}</p>
                      {p.is_pitcher_limited && (
                        <span className="text-xs px-2 py-0.5 rounded bg-[var(--pawapro-red)] text-white font-extrabold">
                          投手制限
                        </span>
                      )}
                      {isManager(p) && (
                        <span className="text-xs px-2 py-0.5 rounded bg-zinc-600 text-white font-extrabold">
                          マネージャー
                        </span>
                      )}
                    </div>
                    {stats.experience && (
                      <p className="text-xs text-zinc-500 mt-1">
                        {stats.experience}
                      </p>
                    )}
                  </div>
                </div>
                <p className="text-sm text-zinc-700 mb-2">
                  守備:{" "}
                  <span className="font-bold">
                    {(() => {
                      const expanded = expandLegacyPositions(p.positions);
                      return expanded.length > 0 ? expanded.join(" / ") : "—";
                    })()}
                  </span>
                </p>
                {profileText && (
                  <p className="text-sm text-zinc-600 leading-relaxed mb-3 whitespace-pre-line italic">
                    <span className="text-[var(--pawapro-gold2)] mr-1 font-bold not-italic">
                      “
                    </span>
                    {profileText}
                    <span className="text-[var(--pawapro-gold2)] ml-1 font-bold not-italic">
                      ”
                    </span>
                  </p>
                )}
                <div className="flex items-center gap-2 flex-wrap">
                  <Link
                    href={`/players/${p.id}/edit`}
                    className="text-xs px-3 py-1 rounded bg-[var(--pawapro-navy)] text-white font-bold hover:bg-[var(--pawapro-navy2)]"
                  >
                    ✏️ 編集
                  </Link>
                  <form action={togglePitcherLimited}>
                    <input type="hidden" name="id" value={p.id} />
                    <input
                      type="hidden"
                      name="next"
                      value={p.is_pitcher_limited ? "0" : "1"}
                    />
                    <button
                      type="submit"
                      className="text-xs px-3 py-1 rounded border-2 border-zinc-300 hover:bg-zinc-100 font-semibold"
                    >
                      {p.is_pitcher_limited
                        ? "投手制限を外す"
                        : "投手制限ON"}
                    </button>
                  </form>
                  <form action={deletePlayer}>
                    <input type="hidden" name="id" value={p.id} />
                    <button
                      type="submit"
                      className="text-xs px-3 py-1 rounded border-2 border-red-300 text-red-700 hover:bg-red-50 font-semibold"
                    >
                      削除
                    </button>
                  </form>
                </div>
              </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}
