import type { Game } from "@/lib/types";

type Props = {
  action: (formData: FormData) => void | Promise<void>;
  initial?: Partial<Game>;
  submitLabel: string;
};

export default function GameForm({ action, initial, submitLabel }: Props) {
  const v = (k: keyof Game) => (initial?.[k] as string | null | undefined) ?? "";

  return (
    <form action={action} className="pawapro-panel p-5 space-y-4">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}

      <Field label="試合日 *" required>
        <input
          type="date"
          name="game_date"
          required
          defaultValue={v("game_date")}
          className="input"
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="試合開始">
          <input
            type="time"
            name="start_time"
            defaultValue={v("start_time")?.slice(0, 5)}
            className="input"
          />
        </Field>
        <Field label="集合時間">
          <input
            type="time"
            name="meet_time"
            defaultValue={v("meet_time")?.slice(0, 5)}
            className="input"
          />
        </Field>
      </div>

      <Field label="場所(球場名)">
        <input
          type="text"
          name="location"
          defaultValue={v("location")}
          className="input"
          placeholder="例: 荒川河川敷 第3グラウンド"
        />
      </Field>

      <Field label="場所の地図URL(Google Maps等)">
        <input
          type="url"
          name="location_url"
          defaultValue={v("location_url")}
          className="input"
          placeholder="https://maps.google.com/..."
        />
      </Field>

      <Field label="対戦相手チーム名">
        <input
          type="text"
          name="opponent_name"
          defaultValue={v("opponent_name")}
          className="input"
          placeholder="例: 〇〇ベースボールクラブ"
        />
      </Field>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_2fr]">
        <Field label="相手チームID(ts-league)">
          <input
            type="text"
            name="opponent_id"
            defaultValue={v("opponent_id")}
            className="input"
            placeholder="例: opponent_team_id"
          />
        </Field>
        <Field label="相手チーム成績ページURL">
          <input
            type="url"
            name="opponent_url"
            defaultValue={v("opponent_url")}
            className="input"
            placeholder="https://ts-league.com/team/.../"
          />
        </Field>
      </div>

      {initial?.id && (
        <Field label="ステータス">
          <select
            name="status"
            defaultValue={v("status") || "scheduled"}
            className="input"
          >
            <option value="scheduled">予定</option>
            <option value="done">終了</option>
            <option value="canceled">中止</option>
          </select>
        </Field>
      )}

      <div className="pt-2">
        <button
          type="submit"
          className="bg-[var(--pawapro-navy)] text-white font-extrabold px-6 py-2.5 rounded-lg hover:bg-[var(--pawapro-navy2)]"
        >
          {submitLabel}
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
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-sm font-bold text-zinc-700">
        {label}
        {required && <span className="text-[var(--pawapro-red)]"> *</span>}
      </span>
      {children}
    </label>
  );
}
