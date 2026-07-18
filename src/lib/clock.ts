/**
 * Injectable clock for testable time-based behavior. Every schedule, cutoff,
 * "today", expiry, and late/on-time decision routes through this single seam.
 * In tests, override `nowFn` to control time deterministically.
 */

let _nowFn: () => number = () => Date.now();

export function now(): number {
  return _nowFn();
}

export function setNowFn(fn: () => number): void {
  _nowFn = fn;
}

export function resetClock(): void {
  _nowFn = () => Date.now();
}

export function isQuietHours(
  settings: { quietHoursStart?: number; quietHoursEnd?: number },
  userTimezone: string,
  nowFn?: () => number,
): boolean {
  if (settings.quietHoursStart == null || settings.quietHoursEnd == null) return false;
  const ts = nowFn ? nowFn() : now();
  const date = new Date(ts);
  let hour: number;
  try {
    hour = parseInt(
      date.toLocaleString("en-US", {
        hour: "numeric",
        hour12: false,
        timeZone: userTimezone,
      }),
      10,
    );
  } catch {
    hour = date.getUTCHours();
  }
  const start = settings.quietHoursStart;
  const end = settings.quietHoursEnd;
  if (start <= end) {
    return hour >= start && hour < end;
  }
  return hour >= start || hour < end;
}

export function getUserLocalDate(
  userTimezone: string,
  nowFn?: () => number,
): string {
  const ts = nowFn ? nowFn() : now();
  return new Date(ts).toLocaleDateString("en-US", {
    timeZone: userTimezone,
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
