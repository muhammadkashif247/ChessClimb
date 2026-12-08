'use client';

// A row of toggle buttons; the chosen one is pressed.
export function ChoiceGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`btn ${value === o.value ? 'border-accent bg-accent-soft text-accent' : ''}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
