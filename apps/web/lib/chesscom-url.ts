// Only chess.com's own https pages become links. A stored or API-supplied URL that points anywhere else
// is shown as plain text.
const CHESSCOM_PREFIX = 'https://www.chess.com/';

export function isChessComUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && url.startsWith(CHESSCOM_PREFIX);
}
