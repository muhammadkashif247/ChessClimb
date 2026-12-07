use std::{process::Stdio, time::Duration};

use anyhow::{bail, Context, Result};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader, Lines},
    process::{Child, ChildStdin, ChildStdout, Command},
};

use super::Eval;

const STARTUP: Duration = Duration::from_secs(10);
const SEARCH_LIMIT: Duration = Duration::from_secs(600);

/// One Stockfish process spoken to over UCI. `busy` stays set if a call is cancelled mid-search, and
/// `dead` is set on any I/O failure: either way the process must not be reused.
pub struct Uci {
    _child: Child,
    stdin: ChildStdin,
    lines: Lines<BufReader<ChildStdout>>,
    busy: bool,
    dead: bool,
    /// Set by `play`, which lowers Skill Level. `analyse` restores full strength once before it searches.
    played: bool,
}

impl Uci {
    /// Starts the engine, waits for `uciok`, then sets Threads and Hash.
    pub async fn spawn(path: &str) -> Result<Self> {
        let mut child = Command::new(path)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()
            .with_context(|| format!("cannot start engine at {path}"))?;
        let stdin = child.stdin.take().context("engine has no stdin")?;
        let stdout = child.stdout.take().context("engine has no stdout")?;
        let mut uci = Self {
            _child: child,
            stdin,
            lines: BufReader::new(stdout).lines(),
            busy: false,
            dead: false,
            played: false,
        };
        uci.send("uci").await?;
        uci.collect(STARTUP, |l| l == "uciok").await?;
        uci.send("setoption name Threads value 1").await?;
        uci.send("setoption name Hash value 64").await?;
        uci.sync().await?;
        Ok(uci)
    }

    pub fn is_reusable(&self) -> bool {
        !self.dead && !self.busy
    }

    /// Clears the engine's per-game state (`ucinewgame`), then waits until it is ready.
    pub async fn new_game(&mut self) -> Result<()> {
        self.send("ucinewgame").await?;
        self.sync().await
    }

    /// Searches `fen` to `depth`. The score is from the side to move's point of view.
    pub async fn analyse(&mut self, fen: &str, depth: u32) -> Result<Eval> {
        self.busy = true;
        if self.played {
            self.send("setoption name Skill Level value 20").await?;
            self.played = false;
        }
        self.send(&format!("position fen {fen}")).await?;
        self.send(&format!("go depth {depth}")).await?;
        let lines = self.collect(SEARCH_LIMIT, is_bestmove).await?;
        self.busy = false;
        parse_analysis(&lines)
    }

    /// Plays one move at Skill Level `skill` (0..=20) within `movetime_ms`. Returns the UCI move.
    pub async fn play(&mut self, fen: &str, skill: u8, movetime_ms: u64) -> Result<String> {
        self.busy = true;
        self.send(&format!("setoption name Skill Level value {}", skill.min(20))).await?;
        self.played = true;
        self.send(&format!("position fen {fen}")).await?;
        self.send(&format!("go movetime {movetime_ms}")).await?;
        let limit = Duration::from_millis(movetime_ms) + STARTUP;
        let lines = self.collect(limit, is_bestmove).await?;
        self.busy = false;
        parse_bestmove(&lines).context("engine gave no move")
    }

    async fn sync(&mut self) -> Result<()> {
        self.send("isready").await?;
        self.collect(STARTUP, |l| l == "readyok").await?;
        Ok(())
    }

    async fn send(&mut self, line: &str) -> Result<()> {
        let written = async {
            self.stdin.write_all(line.as_bytes()).await?;
            self.stdin.write_all(b"\n").await?;
            self.stdin.flush().await
        };
        if let Err(err) = written.await {
            self.dead = true;
            return Err(err.into());
        }
        Ok(())
    }

    /// Reads lines up to and including the first one `stop` accepts. A timeout or closed stdout
    /// marks the process dead.
    async fn collect(&mut self, limit: Duration, stop: fn(&str) -> bool) -> Result<Vec<String>> {
        let read = async {
            let mut out = Vec::new();
            loop {
                let line = self.lines.next_line().await?.context("engine closed its output")?;
                let done = stop(&line);
                out.push(line);
                if done {
                    return Ok(out);
                }
            }
        };
        match tokio::time::timeout(limit, read).await {
            Ok(Ok(lines)) => Ok(lines),
            Ok(Err(err)) => {
                self.dead = true;
                Err(err)
            }
            Err(_) => {
                self.dead = true;
                bail!("engine timed out")
            }
        }
    }
}

fn is_bestmove(line: &str) -> bool {
    line.starts_with("bestmove")
}

/// The move in a `bestmove e2e4 ponder e7e5` line, or None for `(none)`.
fn parse_bestmove(lines: &[String]) -> Option<String> {
    let line = lines.iter().rev().find(|l| l.starts_with("bestmove"))?;
    let mv = line.split_whitespace().nth(1)?;
    (mv != "(none)").then(|| mv.to_string())
}

/// Reads the last scored `info` line before `bestmove`: its score and principal variation.
pub fn parse_analysis(lines: &[String]) -> Result<Eval> {
    let best_uci = parse_bestmove(lines).context("engine gave no move")?;
    let info = lines
        .iter()
        .rev()
        .find(|l| l.starts_with("info ") && l.contains(" score "))
        .context("engine sent no score")?;
    let tokens: Vec<&str> = info.split_whitespace().collect();
    let at = tokens.iter().position(|t| *t == "score").context("no score token")?;
    let value: i32 = tokens
        .get(at + 2)
        .and_then(|v| v.parse().ok())
        .context("score has no value")?;
    let (cp, mate) = match tokens.get(at + 1) {
        Some(&"cp") => (Some(value), None),
        Some(&"mate") => (None, Some(value)),
        _ => bail!("unknown score kind in {info}"),
    };
    let pv_uci = tokens
        .iter()
        .position(|t| *t == "pv")
        .map(|i| tokens[i + 1..].iter().map(|s| s.to_string()).collect())
        .unwrap_or_default();
    Ok(Eval {
        best_uci,
        cp,
        mate,
        pv_uci,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn lines(text: &str) -> Vec<String> {
        text.lines().map(str::to_string).collect()
    }

    #[test]
    fn reads_cp_score_and_pv_from_last_info_line() {
        let out = lines(
            "info depth 1 score cp 5 pv e2e4\ninfo depth 6 seldepth 9 score cp -34 lowerbound nodes 9 pv e2e4 e7e5 g1f3\nbestmove e2e4 ponder e7e5",
        );
        let eval = parse_analysis(&out).unwrap();
        assert_eq!(eval.best_uci, "e2e4");
        assert_eq!(eval.cp, Some(-34));
        assert_eq!(eval.mate, None);
        assert_eq!(eval.pv_uci, vec!["e2e4", "e7e5", "g1f3"]);
    }

    #[test]
    fn reads_mate_scores() {
        let out = lines("info depth 3 score mate -2 pv h1h2\nbestmove h1h2");
        let eval = parse_analysis(&out).unwrap();
        assert_eq!((eval.cp, eval.mate), (None, Some(-2)));
    }

    #[test]
    fn no_move_is_an_error() {
        assert!(parse_analysis(&lines("bestmove (none)")).is_err());
    }
}
