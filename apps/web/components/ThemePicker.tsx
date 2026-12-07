import { PUZZLE_THEMES } from '@/lib/training-labels';

type Props = {
  value: string;
  disabled: boolean;
  onChange: (theme: string) => void;
};

// "My weaknesses" (empty value) is the default: the server picks themes from the user's weak spots.
export function ThemePicker({ value, disabled, onChange }: Props) {
  return (
    <label className="flex flex-col gap-1 font-semibold">
      Theme
      <select
        className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 font-normal text-ink"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
      >
        <option value="">My weaknesses</option>
        {PUZZLE_THEMES.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
    </label>
  );
}
