import { POSITIONS, expandLegacyPositions } from "@/lib/positions";

/**
 * 9ポジションのチェックボックス。Server Action のformで `name="position"` 複数値で送信される。
 * 大分類(外野手/内野手等)で保存されている既存データも自動的に細分化して初期チェックされる。
 */
export default function PositionPicker({
  defaultPositions = [],
}: {
  defaultPositions?: string[];
}) {
  const initial = new Set(expandLegacyPositions(defaultPositions));

  return (
    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
      {POSITIONS.map((p) => {
        const checked = initial.has(p.code);
        return (
          <label
            key={p.code}
            className={`relative flex flex-col items-center rounded-lg border-2 px-2 py-2 cursor-pointer transition ${
              checked
                ? "bg-[var(--pawapro-navy)] text-white border-[var(--pawapro-navy)]"
                : "bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-50"
            }`}
          >
            <input
              type="checkbox"
              name="position"
              value={p.code}
              defaultChecked={checked}
              className="absolute opacity-0 w-full h-full inset-0 cursor-pointer"
            />
            <span className="font-extrabold text-base">{p.code}</span>
            <span className="text-xs">{p.ja}</span>
          </label>
        );
      })}
    </div>
  );
}
