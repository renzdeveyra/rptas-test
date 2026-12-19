import {
  DEFAULT_HOLIDAY_CALENDAR,
  extendToNextWorkingDay,
  type HolidayCalendar,
  toManilaDateKey,
} from '../requests/working-days.js';

interface TransferFiling {
  submittedAt: Date;
  tctIssuedAt: Date | null;
  rdReleasedAt: Date | null;
  rdReleaseReference: string | null;
}

type TransferLateness =
  | { outcome: 'UNDECIDABLE' }
  | {
      outcome: 'TIMELY' | 'LATE';
      clockSource: 'rdReleasedAt' | 'tctIssuedAt';
      clockStart: string;
      originalDueDate: string;
      effectiveDueDate: string;
    };

export function deriveTransferLateness(
  input: TransferFiling,
  calendar: HolidayCalendar = DEFAULT_HOLIDAY_CALENDAR,
): TransferLateness {
  const clockSource =
    input.rdReleasedAt && input.rdReleaseReference?.trim()
      ? 'rdReleasedAt'
      : 'tctIssuedAt';
  const start = input[clockSource];
  if (!start) return { outcome: 'UNDECIDABLE' };

  // Prisma represents DATE at UTC midnight. Count from day zero in UTC;
  // only the filing instant needs conversion to its Manila calendar day.
  const due = new Date(start);
  due.setUTCDate(due.getUTCDate() + 60);
  const effectiveDueDate = toManilaDateKey(
    extendToNextWorkingDay(due, calendar),
  );
  return {
    clockSource,
    clockStart: start.toISOString().slice(0, 10),
    originalDueDate: due.toISOString().slice(0, 10),
    effectiveDueDate,
    outcome:
      toManilaDateKey(input.submittedAt) > effectiveDueDate ? 'LATE' : 'TIMELY',
  };
}
