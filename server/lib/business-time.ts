// The business runs on Pakistan Standard Time (Asia/Karachi, UTC+5, no
// daylight saving). Timestamps are stored as UTC instants; every "day",
// "week", "month" and "year" in reports must be a Pakistan one, not UTC
// (otherwise "today" would run 5 AM to 5 AM and a 2 AM sale would count
// toward the previous day).
import { sql, type SQL, type AnyColumn } from "drizzle-orm";

export const BUSINESS_TZ = "Asia/Karachi";
const OFFSET_MS = 5 * 60 * 60 * 1000; // PKT = UTC+5 all year
const DAY_MS = 24 * 60 * 60 * 1000;
const BARE_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Start (00:00 PKT) of the Pakistan calendar day "YYYY-MM-DD". */
export function pkDayStartOf(ymd: string): Date {
  return new Date(Date.parse(`${ymd}T00:00:00.000Z`) - OFFSET_MS);
}

/** Last millisecond (23:59:59.999 PKT) of the Pakistan day "YYYY-MM-DD". */
export function pkDayEndOf(ymd: string): Date {
  return new Date(pkDayStartOf(ymd).getTime() + DAY_MS - 1);
}

/**
 * Range bounds sent by the client. A bare "YYYY-MM-DD" means that whole
 * Pakistan day (inclusive); anything else is an exact instant and is used
 * as is, so older clients that send ISO instants behave exactly as before.
 */
export function rangeStart(value: string): Date {
  return BARE_DATE.test(value) ? pkDayStartOf(value) : new Date(value);
}
export function rangeEnd(value: string): Date {
  return BARE_DATE.test(value) ? pkDayEndOf(value) : new Date(value);
}

/** The Pakistan wall-clock date of an instant, as "YYYY-MM-DD". */
export function pkYmd(at: Date = new Date()): string {
  return new Date(at.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** Start of the Pakistan day containing `at`. */
export function pkDayStart(at: Date = new Date()): Date {
  return pkDayStartOf(pkYmd(at));
}

/** Start of the Pakistan week (Sunday 00:00 PKT) containing `at`. */
export function pkWeekStart(at: Date = new Date()): Date {
  const dayStart = pkDayStart(at);
  const weekday = new Date(dayStart.getTime() + OFFSET_MS).getUTCDay(); // 0 = Sunday
  return new Date(dayStart.getTime() - weekday * DAY_MS);
}

/** Start of the Pakistan month containing `at`. */
export function pkMonthStart(at: Date = new Date()): Date {
  return pkDayStartOf(`${pkYmd(at).slice(0, 7)}-01`);
}

/** First and last instant of a Pakistan calendar year. */
export function pkYearStart(year: number): Date {
  return pkDayStartOf(`${year}-01-01`);
}
export function pkYearEnd(year: number): Date {
  return new Date(pkYearStart(year + 1).getTime() - 1);
}

/** First instant of the Pakistan month "YYYY-MM" and of the month after it. */
export function pkMonthBounds(month: string): { start: Date; end: Date } {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start: pkDayStartOf(`${month}-01`), end: pkDayStartOf(`${next}-01`) };
}

/**
 * SQL for a stored UTC timestamp column as Pakistan wall-clock time, for
 * grouping by day / month / year (e.g. to_char(pkLocal(col), 'YYYY-MM-DD')).
 */
export function pkLocal(column: AnyColumn | SQL): SQL {
  return sql`((${column}) AT TIME ZONE 'UTC' AT TIME ZONE ${sql.raw(`'${BUSINESS_TZ}'`)})`;
}
