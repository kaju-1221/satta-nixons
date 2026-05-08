import Link from "next/link";
import { notFound } from "next/navigation";
import GameForm from "@/components/GameForm";
import { updateGame } from "@/lib/actions/games";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import type { Game } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function EditGamePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = getSupabaseServerClient();
  const { data } = await supabase
    .from("games")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (!data) notFound();
  const g = data as Game;

  return (
    <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
      <Link
        href={`/schedule/${id}`}
        className="text-sm text-[var(--pawapro-navy)] underline font-bold"
      >
        ← 試合詳細に戻る
      </Link>
      <h1 className="bignum text-3xl">試合を編集</h1>
      <GameForm action={updateGame} initial={g} submitLabel="更新する" />
    </main>
  );
}
