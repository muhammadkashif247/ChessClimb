'use client';

import { ROUND_SECONDS, type SideChoice, type VisionMode } from '@/lib/vision';
import { Button, Section, Segmented } from '@/components/ui';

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
    <Section>
      <Segmented label="Mode" options={MODES} value={mode} onChange={(v) => onMode(v as VisionMode)} />
      <Segmented label="Play as" options={SIDES} value={choice} onChange={(v) => onChoice(v as SideChoice)} />
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={hideCoords} onChange={(e) => onHideCoords(e.target.checked)} />
        Hide coordinates
      </label>
      <Button variant="primary" className="w-fit" onClick={onStart}>
        {`Start (${ROUND_SECONDS} seconds)`}
      </Button>
    </Section>
  );
}
