// Pakistan Standard Time helpers (Asia/Karachi, UTC+5, no daylight saving).
// Forms show and accept Pakistan wall-clock time no matter which timezone
// the device is set to, and reports ask the server for Pakistan days as
// plain "YYYY-MM-DD" strings (the server turns them into exact bounds).

const OFFSET_MS = 5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Pakistan wall-clock time of an instant, for <input type="datetime-local">: "YYYY-MM-DDTHH:mm". */
export function toPkInput(value: Date | string | number = new Date()): string {
  const d = value instanceof Date ? value : new Date(value);
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 16);
}

/** A datetime-local value typed in Pakistan time -> exact ISO instant for the server. */
export function pkInputToIso(local: string): string {
  const withSeconds = local.length === 16 ? `${local}:00` : local;
  return new Date(`${withSeconds}+05:00`).toISOString();
}

/** Pakistan calendar date of an instant: "YYYY-MM-DD". */
export function pkDate(value: Date | string | number = new Date()): string {
  const d = value instanceof Date ? value : new Date(value);
  return new Date(d.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** Today's Pakistan date. */
export const pkToday = (): string => pkDate();

function ymdToUtc(ymd: string): number {
  return Date.parse(`${ymd}T00:00:00.000Z`);
}
function utcToYmd(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Shift a "YYYY-MM-DD" date by whole days. */
export function addDaysYmd(ymd: string, days: number): string {
  return utcToYmd(ymdToUtc(ymd) + days * DAY_MS);
}

/** Sunday of the week containing ymd. */
export function weekStartYmd(ymd: string): string {
  return addDaysYmd(ymd, -new Date(ymdToUtc(ymd)).getUTCDay());
}

/** First / last day of the month containing ymd, optionally shifted by whole months. */
export function monthStartYmd(ymd: string, shiftMonths = 0): string {
  const d = new Date(ymdToUtc(ymd));
  return utcToYmd(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + shiftMonths, 1));
}
export function monthEndYmd(ymd: string, shiftMonths = 0): string {
  const d = new Date(ymdToUtc(ymd));
  return utcToYmd(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + shiftMonths + 1, 0));
}

/** Date-only label helper: parse "YYYY-MM-DD" as a calendar date (no timezone shift). */
export function ymdToDate(ymd: string): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
}
