// EO 292 / RPVARA IRR Sec. 63: deadlines skip Saturdays, Sundays and declared holidays.
// Calendar days are Manila local days (fixed UTC+08:00, no DST), so an instant at
// 23:00 UTC is already the next day in Quezon City. Pure and deterministic: callers
// pass a fixed clock and an explicit calendar.

/** docs/qc-services.json globalRules.incompleteDiscardWorkingDays */
export const COMPLIANCE_WORKING_DAYS = 15;

const DAY_MS = 86_400_000;
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Holiday keys are Manila calendar days: YYYY-MM-DD. */
export type HolidaySet = ReadonlySet<string>;

export interface HolidayCalendar {
  readonly holidays: HolidaySet;
  /**
   * Last Manila date the holiday data covers. Walks past it throw instead of
   * treating undeclared days as working days, which would shorten a deadline.
   */
  readonly coveredThrough: string;
}

/** DI token for the injectable holiday calendar; deployments override it. */
export const HOLIDAY_CALENDAR_TOKEN = 'RPTAS_HOLIDAY_CALENDAR';

/**
 * Philippine regular holidays on fixed dates plus Quezon City Charter Day, 2026-2027.
 * The 2027 entries follow the recurring statutory pattern and must be reconciled with
 * that year's Palace proclamations. Movable observances (Eid'l Fitr, Eid'l Adha) and
 * one-off non-working days arrive through the calendar override.
 */
export const PHILIPPINE_HOLIDAYS: HolidaySet = new Set([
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
  '2027-01-01', // New Year's Day
  '2027-02-25', // EDSA People Power Revolution anniversary
  '2027-03-25', // Maundy Thursday
  '2027-03-26', // Good Friday
  '2027-03-27', // Black Saturday
  '2027-04-09', // Araw ng Kagitingan
  '2027-05-01', // Labor Day
  '2027-06-12', // Independence Day
  '2027-08-21', // Ninoy Aquino Day
  '2027-08-30', // National Heroes Day
  '2027-10-12', // Quezon City Charter Day
  '2027-11-01', // All Saints' Day
  '2027-11-30', // Bonifacio Day
  '2027-12-08', // Feast of the Immaculate Conception
  '2027-12-25', // Christmas Day
  '2027-12-30', // Rizal Day
  '2027-12-31', // Last day of the year
]);

export const PHILIPPINE_HOLIDAY_CALENDAR: HolidayCalendar = {
  holidays: PHILIPPINE_HOLIDAYS,
  coveredThrough: '2027-12-31',
};

export const DEFAULT_HOLIDAY_CALENDAR: HolidayCalendar =
  PHILIPPINE_HOLIDAY_CALENDAR;

export function toManilaDateKey(date: Date): string {
  return new Date(date.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

function manilaWeekday(date: Date): number {
  return new Date(date.getTime() + MANILA_OFFSET_MS).getUTCDay();
}

function assertCovered(calendar: HolidayCalendar, dateKey: string): void {
  if (dateKey > calendar.coveredThrough)
    throw new RangeError(
      `Holiday calendar covers through ${calendar.coveredThrough}; ${dateKey} is not covered`,
    );
}

export function isWorkingDay(
  date: Date,
  calendar: HolidayCalendar = DEFAULT_HOLIDAY_CALENDAR,
): boolean {
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid date');
  const dateKey = toManilaDateKey(date);
  assertCovered(calendar, dateKey);
  const day = manilaWeekday(date);
  if (day === 0 || day === 6) return false;
  return !calendar.holidays.has(dateKey);
}

export function extendToNextWorkingDay(
  date: Date,
  calendar: HolidayCalendar = DEFAULT_HOLIDAY_CALENDAR,
): Date {
  const next = new Date(date.getTime());
  while (!isWorkingDay(next, calendar)) next.setTime(next.getTime() + DAY_MS);
  return next;
}

export function addWorkingDays(
  startDate: Date,
  count: number,
  calendar: HolidayCalendar = DEFAULT_HOLIDAY_CALENDAR,
): Date {
  if (!Number.isInteger(count) || count < 0)
    throw new RangeError('count must be a non-negative integer');
  const cursor = new Date(startDate.getTime());
  let remaining = count;
  while (remaining > 0) {
    cursor.setTime(cursor.getTime() + DAY_MS);
    if (isWorkingDay(cursor, calendar)) remaining -= 1;
  }
  return extendToNextWorkingDay(cursor, calendar);
}

export function complianceDeadline(
  notifiedAt: Date,
  calendar: HolidayCalendar = DEFAULT_HOLIDAY_CALENDAR,
): Date {
  return addWorkingDays(notifiedAt, COMPLIANCE_WORKING_DAYS, calendar);
}

export function hasDeadlineElapsed(deadline: Date, now: Date): boolean {
  return now.getTime() > deadline.getTime();
}
