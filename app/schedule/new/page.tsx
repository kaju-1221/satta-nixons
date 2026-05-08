import GameForm from "@/components/GameForm";
import { createGame } from "@/lib/actions/games";
import Link from "next/link";

export default function NewGamePage() {
  return (
    <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
      <Link
        href="/schedule"
        className="text-sm text-[var(--pawapro-navy)] underline font-bold"
      >
        ← 日程一覧に戻る
      </Link>
      <h1 className="bignum text-3xl">試合を登録</h1>
      <GameForm action={createGame} submitLabel="登録する" />
    </main>
  );
}
