// Where the AI key is stored and what happens to it. Shown under the key form.
export function KeyNotice({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-surface-3 p-3 text-sm text-subtle">
      <p className="font-extrabold text-ink">Where your key lives</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Your key is saved only in this browser, on this device. It goes straight from your browser to {label};
          ChessClimb&apos;s servers never see it.
        </li>
        <li>
          If you clear your browsing data, use private mode, or switch device, the key is gone and you&apos;ll need to
          paste it again.
        </li>
        <li>Set a spending limit on your {label} account.</li>
      </ul>
    </div>
  );
}
