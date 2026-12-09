import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Licenses' };

export default function LicensesPage() {
  return (
    <main id="main" className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-6 px-5 py-10">
      <h1 className="text-h1">Licenses</h1>

      <section className="card flex flex-col gap-2">
        <h2 className="text-h2">Stockfish</h2>
        <p>
          The browser engine that analyses your games is Stockfish, free software licensed under the GNU General
          Public License version 3 (GPL-3). You may copy, change and share it under that licence.
        </p>
        <p>
          Stockfish source code:{' '}
          <a className="break-all font-bold text-accent underline" href="https://github.com/official-stockfish/Stockfish">
            github.com/official-stockfish/Stockfish
          </a>
        </p>
        <p>
          ChessClimb runs the lite single-threaded WebAssembly build from the stockfish.js project (npm{' '}
          <code>stockfish</code>, by Nathan Rugg, GPL-3). Its source:{' '}
          <a className="break-all font-bold text-accent underline" href="https://github.com/nmrugg/stockfish.js">
            github.com/nmrugg/stockfish.js
          </a>
        </p>
      </section>

      <section className="card flex flex-col gap-2">
        <h2 className="text-h2">Puzzle data</h2>
        <p>
          Puzzles come from the Lichess puzzle database, which is released under CC0 (no rights reserved). See{' '}
          <a className="break-all font-bold text-accent underline" href="https://database.lichess.org">
            database.lichess.org
          </a>
          .
        </p>
      </section>
    </main>
  );
}
