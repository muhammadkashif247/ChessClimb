//! Lichess puzzle CSV (stdin) -> `puzzles` table, using COPY.
//! Usage: curl -sL https://database.lichess.org/lichess_db_puzzle.csv.zst | zstd -dc | DATABASE_URL=... import_puzzles
//! Env: DATABASE_URL (required), IMPORT_MIN_PLAYS (default 300; the E2E seed uses 0),
//! IMPORT_PER_BAND (default 5000 puzzles per 100-point rating band; 20 bands, so ~100k rows, ~30 MB on Neon),
//! IMPORT_MAX (hard ceiling on total rows, default 300000).
//! Keeps 400 <= Rating <= 2400, Popularity >= 80, NbPlays >= IMPORT_MIN_PLAYS. Bands are 400-499, ..., 2300-2400
//! (2400 belongs to the last band). Stops reading stdin once every band is full or IMPORT_MAX is reached.
//! Rows land in a temp table first, then `insert ... on conflict do nothing`, so re-running is safe.
use anyhow::{Context, Result};
use sqlx::{Connection, PgConnection};
use tokio::io::{AsyncBufRead, AsyncBufReadExt, BufReader};

const MIN_RATING: i32 = 400;
const MAX_RATING: i32 = 2400;
const BANDS: usize = 20;
const MIN_POPULARITY: i32 = 80;
const DEFAULT_PER_BAND: u64 = 5_000;
const DEFAULT_MAX_ROWS: u64 = 300_000;
const FLUSH_BYTES: usize = 1 << 20;

#[derive(Default, Debug)]
struct Summary {
    read: u64,
    accepted: u64,
    inserted: u64,
}

// Band index for a rating already known to be in MIN_RATING..=MAX_RATING (2400 maps to the last band).
fn band_of(rating: i32) -> usize {
    (((rating - MIN_RATING) / 100) as usize).min(BANDS - 1)
}

struct Columns {
    id: usize,
    fen: usize,
    moves: usize,
    rating: usize,
    popularity: usize,
    nb_plays: usize,
    themes: usize,
}

impl Columns {
    fn from_header(header: &str) -> Result<Self> {
        let names: Vec<&str> = header.trim().split(',').collect();
        let at = |want: &str| {
            names
                .iter()
                .position(|n| *n == want)
                .with_context(|| format!("CSV header has no {want} column"))
        };
        Ok(Self {
            id: at("PuzzleId")?,
            fen: at("FEN")?,
            moves: at("Moves")?,
            rating: at("Rating")?,
            popularity: at("Popularity")?,
            nb_plays: at("NbPlays")?,
            themes: at("Themes")?,
        })
    }
}

// Escapes one field for COPY's default text format.
fn escape(field: &str) -> String {
    let mut out = String::with_capacity(field.len());
    for c in field.chars() {
        match c {
            '\\' => out.push_str("\\\\"),
            '\t' => out.push_str("\\t"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            c => out.push(c),
        }
    }
    out
}

// (band, COPY text row) for a kept CSV line, or None when the filters drop it.
fn to_copy_row(line: &str, cols: &Columns, min_plays: i32) -> Option<(usize, String)> {
    let fields: Vec<&str> = line.split(',').collect();
    let get = |i: usize| fields.get(i).copied();
    let rating: i32 = get(cols.rating)?.parse().ok()?;
    let popularity: i32 = get(cols.popularity)?.parse().ok()?;
    let plays: i32 = get(cols.nb_plays)?.parse().ok()?;
    if !(MIN_RATING..=MAX_RATING).contains(&rating) || popularity < MIN_POPULARITY || plays < min_plays {
        return None;
    }
    let row = format!(
        "{}\t{}\t{}\t{}\t{}\t{}\n",
        escape(get(cols.id)?),
        escape(get(cols.fen)?),
        escape(get(cols.moves)?),
        rating,
        escape(get(cols.themes)?),
        popularity,
    );
    Some((band_of(rating), row))
}

async fn run<R: AsyncBufRead + Unpin>(
    conn: &mut PgConnection,
    reader: R,
    min_plays: i32,
    max_rows: u64,
    per_band: u64,
) -> Result<Summary> {
    let mut lines = reader.lines();
    let header = lines.next_line().await?.context("empty input: expected a CSV header")?;
    let cols = Columns::from_header(&header)?;
    let mut summary = Summary::default();

    let mut tx = conn.begin().await?;
    sqlx::query(
        "create temp table puzzles_stage (id text, fen text, moves text, rating int, themes text, popularity int) \
         on commit drop",
    )
    .execute(&mut *tx)
    .await?;
    let mut copy = tx
        .copy_in_raw("COPY puzzles_stage (id, fen, moves, rating, themes, popularity) FROM STDIN")
        .await?;

    let mut buf: Vec<u8> = Vec::with_capacity(FLUSH_BYTES);
    let mut band_counts = [0u64; BANDS];
    let mut full_bands = 0;
    while let Some(line) = lines.next_line().await? {
        summary.read += 1;
        if summary.accepted >= max_rows || full_bands == BANDS {
            break;
        }
        let Some((band, row)) = to_copy_row(&line, &cols, min_plays) else { continue };
        if band_counts[band] >= per_band {
            continue;
        }
        band_counts[band] += 1;
        if band_counts[band] == per_band {
            full_bands += 1;
        }
        buf.extend_from_slice(row.as_bytes());
        summary.accepted += 1;
        if buf.len() >= FLUSH_BYTES {
            copy.send(std::mem::take(&mut buf)).await?;
        }
    }
    copy.send(buf).await?;
    copy.finish().await?;

    let res = sqlx::query(
        "insert into puzzles (id, source, fen, moves, has_setup, rating, themes, popularity) \
         select id, 'lichess', fen, string_to_array(moves, ' '), true, rating, string_to_array(themes, ' '), popularity \
         from puzzles_stage on conflict (id) do nothing",
    )
    .execute(&mut *tx)
    .await?;
    summary.inserted = res.rows_affected();
    tx.commit().await?;
    Ok(summary)
}

#[tokio::main]
async fn main() -> Result<()> {
    let url = std::env::var("DATABASE_URL").context("DATABASE_URL is not set")?;
    let min_plays: i32 = match std::env::var("IMPORT_MIN_PLAYS") {
        Ok(v) => v.parse().context("IMPORT_MIN_PLAYS must be an integer")?,
        Err(_) => 300,
    };
    let max_rows: u64 = match std::env::var("IMPORT_MAX") {
        Ok(v) => v.parse().context("IMPORT_MAX must be a whole number")?,
        Err(_) => DEFAULT_MAX_ROWS,
    };
    let per_band: u64 = match std::env::var("IMPORT_PER_BAND") {
        Ok(v) => v.parse().context("IMPORT_PER_BAND must be a whole number")?,
        Err(_) => DEFAULT_PER_BAND,
    };
    let mut conn = PgConnection::connect(&url).await.context("connecting to DATABASE_URL")?;
    let s = run(&mut conn, BufReader::new(tokio::io::stdin()), min_plays, max_rows, per_band).await?;
    eprintln!(
        "import_puzzles: read {} rows, kept {}, inserted {} new (duplicates skipped: {})",
        s.read,
        s.accepted,
        s.inserted,
        s.accepted - s.inserted,
    );
    Ok(())
}
