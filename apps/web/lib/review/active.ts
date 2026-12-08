// Live reviews running in this tab. The background analysis runner leaves the engine alone while any is running.
let active = 0;

// Marks a review as running. The returned function marks it finished.
export function beginReview(): () => void {
  active += 1;
  return () => {
    active -= 1;
  };
}

export function reviewActive(): boolean {
  return active > 0;
}
