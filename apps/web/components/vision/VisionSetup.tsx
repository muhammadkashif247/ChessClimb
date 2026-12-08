'use client';

import { ROUND_SECONDS, type SideChoice, type VisionMode } from '@/lib/vision';
import { ChoiceGroup } from './ChoiceGroup';

const MODES: { value: VisionMode; label: string }[] = [
  { value: 'find', label: 'Find the square' },
  { value: 'name', label: 'Name the square' },
];

const SIDES: { value: SideChoice; label: string }[] = [
  { value: 'white', label: 'White' },
  { value: 'black', label: 'Black' },
  { value: 'random', label: 'Random' },
];

type Props = {
  mode: VisionMode;
  onMode: (mode: VisionMode) => void;
  choice: SideChoice;
  onChoice: (choice: SideChoice) => void;
  hideCoords: boolean;
  onHideCoords: (hide: boolean) => void;
  onStart: () => void;
};

export function VisionSetup({ mode, onMode, choice, onChoice, hideCoords, onHideCoords, onStart }: Props) {
  return (
    <section aria-labelledby="vision-setup" className="card flex flex-col gap-4">
      <h2 id="vision-setup" className="sr-only">
        Set up the round
      </h2>
      <ChoiceGroup label="Mode" options={MODES} value={mode} onChange={onMode} />
      <ChoiceGroup label="Play as" options={SIDES} value={choice} onChange={onChoice} />
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={hideCoords} onChange={(e) => onHideCoords(e.target.checked)} />
        Hide coordinates
      </label>
      <button type="button" className="btn btn-primary w-fit" onClick={onStart}>
        Start ({ROUND_SECONDS} seconds)
      </button>
    </section>
  );
}
