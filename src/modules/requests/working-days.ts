// EO 292 / RPVARA IRR Sec. 63: deadlines skip Saturdays, Sundays and declared holidays.
// Pure and deterministic so callers can pass a fixed clock and a fixed holiday set.

/** docs/qc-services.json globalRules.incompleteDiscardWorkingDays */
export const COMPLIANCE_WORKING_DAYS = 15;

const DAY_MS = 86_400_000;

/** Holiday keys are UTC calendar days: YYYY-MM-DD. */
export type HolidaySet = ReadonlySet<string>;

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
