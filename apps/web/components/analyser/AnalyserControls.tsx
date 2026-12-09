'use client';

import { useState } from 'react';
import { getLowPower, setLowPower } from '@/lib/engine/low-power';
import type { AnalysisProgress } from '@/lib/runner/analysis';
import { pauseAnalysis, resumeAnalysis, setLowPowerMode } from '@/lib/runner/analysis';
import { Button } from '@/components/ui';

type Props = { paused: AnalysisProgress['paused'] | undefined };

// Pause or resume the analysis, and the "Use less power" switch (one engine, saved on this device).
export function AnalyserControls({ paused }: Props) {
  const [lowPower, setLowPowerState] = useState(getLowPower);
  const userPaused = paused === 'user';

  const toggleLowPower = (on: boolean) => {
    setLowPowerState(on);
    setLowPower(on);
    setLowPowerMode(on);
  };

  return (
    <div className="flex flex-col gap-4">
      <Button className="self-start" onClick={() => (userPaused ? resumeAnalysis() : pauseAnalysis())}>
        {userPaused ? 'Resume' : 'Pause'}
      </Button>
      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="font-semibold">Use less power</span>
        <input
          type="checkbox"
          role="switch"
          className="h-6 w-11 cursor-pointer accent-accent"
          checked={lowPower}
          onChange={(event) => toggleLowPower(event.target.checked)}
        />
      </label>
      <p className="text-sm text-faint">Uses one engine, so your device stays cooler and your battery lasts longer.</p>
    </div>
  );
}
