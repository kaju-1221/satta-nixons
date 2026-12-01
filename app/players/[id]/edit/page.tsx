import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { updatePlayer } from "@/lib/actions/players";
import PositionPicker from "@/components/PositionPicker";
import PlayerPhotoUploader from "@/components/PlayerPhotoUploader";
import type { Player } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PlayerEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = getSupabaseServerClient();
  const { data } = await supabase
    .from("players")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const p = data as Player;
  const stats = (p.stats_json as Record<string, string>) ?? {};

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
      <Link
        href="/players"
        className="text-sm text-[var(--pawapro-navy)] underline font-bold"
      >
        ← 選手一覧に戻る
      </Link>
      <h1 className="bignum text-3xl">選手を編集</h1>

      <section className="pawapro-panel p-5">
        <h2 className="text-lg font-extrabold text-[var(--pawapro-navy)] mb-3">
          顔写真
        </h2>
        <PlayerPhotoUploader playerId={p.id} currentUrl={p.photo_url} />
      </section>

      <form action={updatePlayer} className="pawapro-panel p-5 space-y-4">
        <input type="hidden" name="id" value={p.id} />

        <Field label="名前 *">
          <input
            type="text"
            name="name"
            required
            defaultValue={p.name}
            className="input"
          />
        </Field>

        <div>
          <span className="text-sm font-bold text-zinc-700">
            守備位置(複数選択可)
          </span>
          <div className="mt-1">
            <PositionPicker defaultPositions={p.positions} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="背番号">
            <input
              type="text"
              name="number"
              defaultValue={stats.number ?? ""}
              className="input"
            />
          </Field>
          <Field label="経歴">
            <input
              type="text"
              name="experience"
              defaultValue={stats.experience ?? ""}
              className="input"
              placeholder="例: 高校野球まで"
            />
          </Field>
        </div>

        <Field label="自己紹介文">
          <textarea
            name="profile_text"
            defaultValue={stats.profile_text ?? ""}
            rows={5}
            className="input"
            placeholder="自己紹介・意気込みなど"
          />
        </Field>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="is_pitcher_limited"
            defaultChecked={p.is_pitcher_limited}
            className="w-5 h-5"
          />
          <span className="text-sm font-bold text-zinc-700">
            投手制限(1試合最大3イニング)
          </span>
        </label>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="is_manager"
            defaultChecked={
              (p.stats_json as { is_manager?: boolean } | null)?.is_manager ===
              true
            }
            className="w-5 h-5"
          />
          <span className="text-sm font-bold text-zinc-700">
            マネージャー(出席してもオーダーに入れない)
          </span>
        </label>

        <div className="pt-2">
          <button
            type="submit"
            className="bg-[var(--pawapro-navy)] text-white font-extrabold px-6 py-2.5 rounded-lg hover:bg-[var(--pawapro-navy2)]"
          >
            更新する
          </button>
        </div>

        <style>{`
          .input {
            margin-top: 4px;
            width: 100%;
            border-radius: 8px;
            border: 2px solid #d4d4d8;
            padding: 8px 12px;
            font-size: 1rem;
            background: #fff;
          }
          .input:focus { outline: none; border-color: var(--pawapro-navy); }
        `}</style>
      </form>
    </main>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-bold text-zinc-700">{label}</span>
      {children}
    </label>
  );
}
