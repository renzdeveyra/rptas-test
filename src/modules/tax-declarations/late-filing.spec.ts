import { describe, expect, it } from 'vitest';
import { deriveTransferLateness } from './late-filing.js';

const calendar = { holidays: new Set<string>(), coveredThrough: '2026-12-31' };
const filing = {
  tctIssuedAt: new Date('2026-01-05'),
  rdReleasedAt: null,
  rdReleaseReference: null,
  submittedAt: new Date('2026-03-06T16:00:00.000Z'),
};

describe('transfer filing deadline in Manila', () => {
  it.each([
    ['day 59', '2026-03-05T04:00:00Z', 'TIMELY'],
    ['day 60', '2026-03-06T04:00:00Z', 'TIMELY'],
    ['last millisecond of day 60', '2026-03-06T15:59:59.999Z', 'TIMELY'],
    ['midnight on day 61', '2026-03-06T16:00:00.000Z', 'LATE'],
    ['after day 61', '2026-03-08T04:00:00Z', 'LATE'],
  ])('%s is %s → %s', (_, instant, outcome) => {
    const input = { ...filing, submittedAt: new Date(instant) };
    expect(deriveTransferLateness(input, calendar)).toEqual({
      clockSource: 'tctIssuedAt',
      clockStart: '2026-01-05',
      originalDueDate: '2026-03-06',
      effectiveDueDate: '2026-03-06',
      outcome,
    });
  });

  it.each([
    ['Saturday', '2026-01-06', '2026-03-07', [], '2026-03-09'],
    ['Sunday', '2026-01-07', '2026-03-08', [], '2026-03-09'],
    [
      'Monday holiday',
      '2026-01-08',
      '2026-03-09',
      ['2026-03-09'],
      '2026-03-10',
    ],
    [
      'weekend and Monday holiday',
      '2026-01-06',
      '2026-03-07',
      ['2026-03-09'],
      '2026-03-10',
    ],
  ] as const)(
    'extends past %s and includes the whole next working day',
    (_, issued, originalDueDate, holidays, effectiveDueDate) => {
      const days = { ...calendar, holidays: new Set(holidays) };
      const input = {
        ...filing,
        tctIssuedAt: new Date(issued),
        submittedAt: new Date(`${effectiveDueDate}T15:59:59.999Z`),
      };
      expect(deriveTransferLateness(input, days)).toMatchObject({
        originalDueDate,
        effectiveDueDate,
        outcome: 'TIMELY',
      });
      const submittedAt = new Date(`${effectiveDueDate}T16:00:00Z`);
      expect(
        deriveTransferLateness({ ...input, submittedAt }, days).outcome,
      ).toBe('LATE');
    },
  );

  it.each(['2026-03-06', '2026-03-08'])(
    'refuses an uncovered deadline or extension beyond %s',
    (coveredThrough) => {
      const input = { ...filing, tctIssuedAt: new Date('2026-01-06') };
      expect(() =>
        deriveTransferLateness(input, { ...calendar, coveredThrough }),
      ).toThrow(RangeError);
    },
  );
});

describe('Registry of Deeds evidence', () => {
  const rdReleasedAt = new Date('2026-01-09');
  const rdReleaseReference = ' EPEB 123 ';

  it.each([filing.tctIssuedAt, null])(
    'uses evidenced release with issuance %s',
    (tctIssuedAt) => {
      const input = {
        ...filing,
        tctIssuedAt,
        rdReleasedAt,
        rdReleaseReference,
      };
      expect(deriveTransferLateness(input, calendar)).toEqual({
        clockSource: 'rdReleasedAt',
        clockStart: '2026-01-09',
        originalDueDate: '2026-03-10',
        effectiveDueDate: '2026-03-10',
        outcome: 'TIMELY',
      });
    },
  );

  it.each([
    { rdReleasedAt, rdReleaseReference: null },
    { rdReleasedAt, rdReleaseReference: '' },
    { rdReleasedAt, rdReleaseReference: ' \t ' },
    { rdReleasedAt: null, rdReleaseReference },
    { rdReleasedAt: null, rdReleaseReference: null },
  ])('falls back to issuance or remains undecidable for %j', (evidence) => {
    const input = { ...filing, ...evidence };
    expect(deriveTransferLateness(input, calendar)).toMatchObject({
      clockSource: 'tctIssuedAt',
      clockStart: '2026-01-05',
      outcome: 'LATE',
    });
    expect(
      deriveTransferLateness({ ...input, tctIssuedAt: null }, calendar),
    ).toEqual({ outcome: 'UNDECIDABLE' });
  });
});

it.each([
  ['2026-03-06T15:59:59.999Z', 'TIMELY'],
  ['2026-03-06T16:00:00.000Z', 'LATE'],
])(
  'keeps the original filing at %s %s after resubmission',
  (instant, outcome) => {
    const input = { ...filing, submittedAt: new Date(instant) };
    const initial = deriveTransferLateness(input, calendar);
    expect(initial.outcome).toBe(outcome);
    const resubmitted = {
      ...input,
      documentsCompletedAt: new Date('2026-10-12T08:00:00Z'),
    };
    expect(deriveTransferLateness(resubmitted, calendar)).toEqual(initial);
  },
);

it('ignores the deed date even when it would make a late filing timely', () => {
  const input = { ...filing, deedDate: new Date('2026-02-01') };
  expect(deriveTransferLateness(input, calendar).outcome).toBe('LATE');
});

it('does not mutate stored dates or the supplied calendar', () => {
  const input = {
    ...filing,
    rdReleasedAt: new Date('2026-01-06'),
    rdReleaseReference: 'EPEB 123',
  };
  const days = { ...calendar, holidays: new Set(['2026-03-09']) };
  const before = structuredClone({ input, days });
  deriveTransferLateness(input, days);
  expect({ input, days }).toEqual(before);
});
