import Image from "next/image";
import { uploadPlayerPhoto, deletePlayerPhoto } from "@/lib/actions/photo";

type Props = {
  playerId: string;
  currentUrl: string | null;
};

export default function PlayerPhotoUploader({ playerId, currentUrl }: Props) {
  return (
    <div className="space-y-3">
      {currentUrl ? (
        <div className="flex items-center gap-3">
          <div className="relative w-24 h-24 rounded-full overflow-hidden ring-4 ring-[var(--pawapro-gold)]">
            <Image
              src={currentUrl}
              alt="顔写真"
              fill
              sizes="96px"
              className="object-cover"
              unoptimized
            />
          </div>
          <form action={deletePlayerPhoto}>
            <input type="hidden" name="player_id" value={playerId} />
            <button
              type="submit"
              className="text-xs px-3 py-1 rounded border-2 border-red-300 text-red-700 hover:bg-red-50 font-bold"
            >
              🗑 写真を削除
            </button>
          </form>
        </div>
      ) : (
        <div className="w-24 h-24 rounded-full bg-zinc-200 flex items-center justify-center text-zinc-400 text-xs">
          顔写真なし
        </div>
      )}

      <form action={uploadPlayerPhoto} className="space-y-2">
        <input type="hidden" name="player_id" value={playerId} />
        <input
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp"
          required
          className="block text-sm"
        />
        <button
          type="submit"
          className="text-sm bg-[var(--pawapro-navy)] text-white font-bold px-3 py-1.5 rounded hover:bg-[var(--pawapro-navy2)]"
        >
          📷 写真をアップロード
        </button>
        <p className="text-xs text-zinc-500">JPEG / PNG / WebP 対応。1選手1枚。</p>
      </form>
    </div>
  );
}
