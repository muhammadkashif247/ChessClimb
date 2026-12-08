'use client';

import { useEffect, useRef } from 'react';
import { ProgressBar } from '@/components/ProgressBar';
import { AnalyserControls } from '@/components/analyser/AnalyserControls';
import { AnalyserCurrent } from '@/components/analyser/AnalyserCurrent';
import { analysisText, downloadText, formatEta, formatSpeed, pausedText, summaryLine } from '@/components/analyser/format';
import { useThrottled } from '@/components/analyser/useThrottled';
import { useAnalysisProgress } from '@/lib/runner/analysis';
import { useSyncProgress } from '@/lib/runner/sync';

export const ANALYSER_EXPLAINER =
  'Analysis runs on your device with Stockfish, so ChessClimb stays free. Keep this tab open; closing it pauses the analysis, and it continues next time you open ChessClimb. Nothing is lost.';

// The analyser dialog. The parent mounts it when open and unmounts it on close.
export function AnalyserPanel({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const sync = useSyncProgress();
  const analysis = useAnalysisProgress();
  const announced = useThrottled(summaryLine(sync, analysis), 5000);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const handleClose = () => onCloseRef.current();
    dialog.addEventListener('close', handleClose);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    return () => {
      dialog.removeEventListener('close', handleClose);
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      opener?.focus();
    };
  }, []);

  const dismiss = () => {
    const dialog = dialogRef.current;
    if (dialog && typeof dialog.close === 'function') dialog.close();
    else onCloseRef.current();
  };

  const deepTotal = analysis.deepTotal ?? 0;
  const deepPercent = deepTotal > 0 ? (analysis.deepDone / deepTotal) * 100 : 0;
  const speed = formatSpeed(analysis.positionsPerSecond);
  const eta = formatEta(analysis.etaSeconds);
  const pauseNote = pausedText(analysis.paused);
  const engines = analysis.maxWorkers ? `${analysis.workers} of ${analysis.maxWorkers}` : null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="analyser-title"
      className="m-auto w-[min(92vw,30rem)] rounded-[var(--radius-lg)] border-2 border-line bg-surface p-5 text-ink backdrop:bg-ink/40"
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="analyser-title" className="text-h2">
          Your analyser
        </h2>
        <button type="button" className="btn shrink-0" onClick={dismiss}>
          Close
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-5">
        <section className="flex flex-col gap-1" aria-label="Download">
          <h3 className="text-sm font-extrabold uppercase tracking-[.06em] text-faint">Download</h3>
          <p>{downloadText(sync.state)}</p>
        </section>

        <section className="flex flex-col gap-2" aria-label="Analysis">
          <h3 className="text-sm font-extrabold uppercase tracking-[.06em] text-faint">Analysis</h3>
          <p>{analysisText(analysis)}</p>
          {deepTotal > 0 && <ProgressBar percent={deepPercent} label="Games analysed" />}
          {pauseNote && <p className="text-sm text-warn">{pauseNote}</p>}
          <AnalyserCurrent current={analysis.current} />
          <p className="tabular-nums">
            {speed ? `Speed: ${speed}` : 'Measuring speed…'}
            {eta ? ` · Time left: ${eta}` : null}
          </p>
          {engines && (
            <div>
              <p className="tabular-nums">Engines: {engines}</p>
              <ul className="list-disc pl-5 text-sm text-subtle">
                {(analysis.reasons ?? []).map((reason) => (
                  <li key={reason}>{reason}</li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <AnalyserControls paused={analysis.paused} />
        <p className="text-sm text-subtle">{ANALYSER_EXPLAINER}</p>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announced}
      </p>
    </dialog>
  );
}
