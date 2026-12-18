// EO 292 / RPVARA IRR Sec. 63: deadlines skip Saturdays, Sundays and declared holidays.
// Pure and deterministic so callers can pass a fixed clock and a fixed holiday set.

/** docs/qc-services.json globalRules.incompleteDiscardWorkingDays */
export const COMPLIANCE_WORKING_DAYS = 15;

const DAY_MS = 86_400_000;

/** Holiday keys are UTC calendar days: YYYY-MM-DD. */
export type HolidaySet = ReadonlySet<string>;

/** DI token for the injectable holiday calendar; tests and deployments override it. */
export const HOLIDAY_CALENDAR_TOKEN = 'RPTAS_HOLIDAY_CALENDAR';

/**
 * Baseline calendar: Philippine regular holidays on fixed dates plus Quezon City
 * Charter Day. Movable observances (Eid'l Fitr, Eid'l Adha) and one-off
 * proclamations arrive through the calendar override.
 */
export const PHILIPPINE_HOLIDAYS_2026: HolidaySet = new Set([
  '2026-01-01', // New Year's Day
  '2026-02-25', // EDSA People Power Revolution anniversary
  '2026-04-02', // Maundy Thursday
  '2026-04-03', // Good Friday
  '2026-04-09', // Araw ng Kagitingan
  '2026-05-01', // Labor Day
  '2026-06-12', // Independence Day
  '2026-08-21', // Ninoy Aquino Day
  '2026-08-31', // National Heroes Day
  '2026-10-12', // Quezon City Charter Day
  '2026-11-01', // All Saints' Day
  '2026-11-30', // Bonifacio Day
  '2026-12-08', // Feast of the Immaculate Conception
  '2026-12-25', // Christmas Day
  '2026-12-30', // Rizal Day
  '2026-12-31', // Last day of the year
]);

export const DEFAULT_HOLIDAY_CALENDAR: HolidaySet = PHILIPPINE_HOLIDAYS_2026;

export function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function isWorkingDay(date: Date, holidays?: HolidaySet): boolean {
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid date');
  const day = date.getUTCDay();
  if (day === 0 || day === 6) return false;
  return !holidays?.has(toDateKey(date));
}

export function extendToNextWorkingDay(
  date: Date,
  holidays?: HolidaySet,
): Date {
  const next = new Date(date.getTime());
  while (!isWorkingDay(next, holidays)) next.setTime(next.getTime() + DAY_MS);
  return next;
}

export function addWorkingDays(
  startDate: Date,
  count: number,
  holidays?: HolidaySet,
): Date {
  if (!Number.isInteger(count) || count < 0)
    throw new RangeError('count must be a non-negative integer');
  const cursor = new Date(startDate.getTime());
  let remaining = count;
  while (remaining > 0) {
    cursor.setTime(cursor.getTime() + DAY_MS);
    if (isWorkingDay(cursor, holidays)) remaining -= 1;
  }
  return extendToNextWorkingDay(cursor, holidays);
}

export function complianceDeadline(
  notifiedAt: Date,
  holidays?: HolidaySet,
): Date {
  return addWorkingDays(notifiedAt, COMPLIANCE_WORKING_DAYS, holidays);
}

export function hasDeadlineElapsed(deadline: Date, now: Date): boolean {
  return now.getTime() > deadline.getTime();
}
