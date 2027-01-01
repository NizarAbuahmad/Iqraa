/**
 * What this guards: a day's agenda combines two independent sources — the
 * recurring weekly timetable (keyed by weekday) and each plan's own dated
 * entries (keyed by exact date) — and the month grid is date arithmetic
 * across weekday/month/year boundaries, exactly where off-by-ones hide.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildDayAgenda,
  dayHasAgenda,
  dayRows,
  defaultDay,
  endTime,
  formatNextPeriod,
  isHappeningNow,
  isInMonth,
  monthGridDates,
  nextPeriodLesson,
  schoolsOf,
  timetableSetupStep,
  setupNudgeKeys,
  visibleWeekdays,
} from '../scheduleCalendar.ts';

// 2026-09-20 is a Sunday (day 0); 2026-09-22 is a Tuesday (day 2).
const PERIODS = [
  { periodNumber: 1, startTime: '08:00', durationMinutes: 45 },
  { periodNumber: 2, startTime: '08:45', durationMinutes: 45 },
];
const SLOTS = [
  { dayOfWeek: 0, periodNumber: 1, classGroupId: 'c1' },
  { dayOfWeek: 0, periodNumber: 2, classGroupId: null }, // empty slot
  { dayOfWeek: 2, periodNumber: 1, classGroupId: 'c2' },
];
const PLANS = [
  { id: 'p1', title: 'Plan A', entries: [{ lessonId: 'l1', date: '2026-09-20' }] },
  { id: 'p2', title: 'Plan B', entries: [{ lessonId: 'l2', date: '2026-09-20' }, { lessonId: 'l3', date: '2026-09-22' }] },
];

describe('buildDayAgenda', () => {
  it('combines this weekday\'s filled periods with every plan\'s lessons on this date', () => {
    const agenda = buildDayAgenda('2026-09-20', PERIODS, SLOTS, PLANS);
    assert.deepEqual(agenda.periods, [
      { schoolName: '', periodNumber: 1, startTime: '08:00', durationMinutes: 45, classGroupId: 'c1', subjectId: '' },
    ]);
    assert.deepEqual(agenda.lessons, [
      { planId: 'p1', planTitle: 'Plan A', lessonId: 'l1' },
      { planId: 'p2', planTitle: 'Plan B', lessonId: 'l2' },
    ]);
  });

  it('excludes an empty (unassigned) slot even though the day+period matches', () => {
    const agenda = buildDayAgenda('2026-09-20', PERIODS, SLOTS, []);
    assert.equal(agenda.periods.length, 1); // not 2 — period 2's slot has no class
  });

  it('picks up a different weekday\'s own periods', () => {
    const agenda = buildDayAgenda('2026-09-22', PERIODS, SLOTS, PLANS);
    assert.deepEqual(agenda.periods, [
      { schoolName: '', periodNumber: 1, startTime: '08:00', durationMinutes: 45, classGroupId: 'c2', subjectId: '' },
    ]);
    assert.deepEqual(agenda.lessons, [{ planId: 'p2', planTitle: 'Plan B', lessonId: 'l3' }]);
  });

  it('is empty for a date with neither a filled slot nor a lesson', () => {
    const agenda = buildDayAgenda('2026-09-21', PERIODS, SLOTS, PLANS);
    assert.deepEqual(agenda, { periods: [], lessons: [] });
  });

  it('sorts periods by number, not by slot insertion order', () => {
    const outOfOrderSlots = [
      { dayOfWeek: 0, periodNumber: 2, classGroupId: 'c2' },
      { dayOfWeek: 0, periodNumber: 1, classGroupId: 'c1' },
    ];
    const agenda = buildDayAgenda('2026-09-20', PERIODS, outOfOrderSlots, []);
    assert.deepEqual(agenda.periods.map(p => p.periodNumber), [1, 2]);
  });

  it('falls back to an empty startTime when the period itself was deleted', () => {
    const agenda = buildDayAgenda('2026-09-20', [], [{ dayOfWeek: 0, periodNumber: 1, classGroupId: 'c1' }], []);
    assert.deepEqual(agenda.periods, [{ schoolName: '', periodNumber: 1, startTime: '', durationMinutes: 0, classGroupId: 'c1', subjectId: '' }]);
  });

  it('drops a malformed entry from a plan rather than the whole plan (via normalizePlanEntries)', () => {
    const plans = [{ id: 'p1', title: 'Plan A', entries: [{ lessonId: 'l1', date: '2026-09-20' }, { bogus: true }] }];
    const agenda = buildDayAgenda('2026-09-20', [], [], plans);
    assert.deepEqual(agenda.lessons, [{ planId: 'p1', planTitle: 'Plan A', lessonId: 'l1' }]);
  });
});

// A teacher in a morning school and an evening-shift school: both have a
// period 1, at unrelated times.
const TWO_SCHOOL_PERIODS = [
  { schoolName: '', periodNumber: 1, startTime: '08:00', durationMinutes: 45 },
  { schoolName: '', periodNumber: 2, startTime: '08:45', durationMinutes: 45 },
  { schoolName: 'مسائية', periodNumber: 1, startTime: '13:00', durationMinutes: 40 },
];
const TWO_SCHOOL_SLOTS = [
  { schoolName: 'مسائية', dayOfWeek: 0, periodNumber: 1, classGroupId: 'evening', subjectId: '', notes: 'قاعة 3' },
  { schoolName: '', dayOfWeek: 0, periodNumber: 1, classGroupId: 'morning' },
];

describe('buildDayAgenda across schools', () => {
  it('takes each slot\'s time from its own school\'s period, and interleaves by clock', () => {
    const agenda = buildDayAgenda('2026-09-20', TWO_SCHOOL_PERIODS, TWO_SCHOOL_SLOTS, []);
    assert.deepEqual(
      agenda.periods.map(p => [p.schoolName, p.periodNumber, p.startTime, p.classGroupId]),
      [['', 1, '08:00', 'morning'], ['مسائية', 1, '13:00', 'evening']],
    );
  });
});

describe('dayRows', () => {
  it('lists every period of every school, empty ones included, in clock order', () => {
    assert.deepEqual(dayRows(0, TWO_SCHOOL_PERIODS, TWO_SCHOOL_SLOTS), [
      { schoolName: '', periodNumber: 1, startTime: '08:00', durationMinutes: 45, classGroupId: 'morning', subjectId: '', notes: '' },
      { schoolName: '', periodNumber: 2, startTime: '08:45', durationMinutes: 45, classGroupId: null, subjectId: '', notes: '' },
      { schoolName: 'مسائية', periodNumber: 1, startTime: '13:00', durationMinutes: 40, classGroupId: 'evening', subjectId: '', notes: 'قاعة 3' },
    ]);
  });

  it('does not borrow another weekday\'s class', () => {
    assert.ok(dayRows(1, TWO_SCHOOL_PERIODS, TWO_SCHOOL_SLOTS).every(r => r.classGroupId === null));
  });
});

describe('schoolsOf', () => {
  it('puts the unnamed default first and dedupes across periods and slots', () => {
    assert.deepEqual(schoolsOf(TWO_SCHOOL_PERIODS, TWO_SCHOOL_SLOTS), ['', 'مسائية']);
  });

  it('is empty with no periods and no slots', () => {
    assert.deepEqual(schoolsOf([], []), []);
  });
});

describe('visibleWeekdays / defaultDay', () => {
  it('shows Sunday–Thursday, adding a weekend day only once a class sits on it', () => {
    assert.deepEqual(visibleWeekdays([], false), [0, 1, 2, 3, 4]);
    assert.deepEqual(visibleWeekdays([{ dayOfWeek: 6, periodNumber: 1, classGroupId: 'c' }], false), [0, 1, 2, 3, 4, 6]);
    assert.deepEqual(visibleWeekdays([{ dayOfWeek: 6, periodNumber: 1, classGroupId: null }], false), [0, 1, 2, 3, 4]);
    assert.deepEqual(visibleWeekdays([], true), [0, 1, 2, 3, 4, 5, 6]);
  });

  it('opens on today, or the next school day on a weekend', () => {
    assert.equal(defaultDay(2, [0, 1, 2, 3, 4]), 2);
    assert.equal(defaultDay(5, [0, 1, 2, 3, 4]), 0);
    assert.equal(defaultDay(6, [0, 1, 2, 3, 4, 6]), 6);
  });
});

describe('endTime / isHappeningNow', () => {
  it('adds the duration, wrapping past midnight', () => {
    assert.equal(endTime('08:00', 45), '08:45');
    assert.equal(endTime('23:30', 45), '00:15');
    assert.equal(endTime('', 45), '');
  });

  it('is inclusive of the start minute and exclusive of the end minute', () => {
    const at = (h: number, m: number) => new Date(2026, 8, 20, h, m);
    assert.equal(isHappeningNow('08:00', 45, at(8, 0)), true);
    assert.equal(isHappeningNow('08:00', 45, at(8, 44)), true);
    assert.equal(isHappeningNow('08:00', 45, at(8, 45)), false);
    assert.equal(isHappeningNow('08:00', 45, at(7, 59)), false);
    assert.equal(isHappeningNow('', 45, at(8, 10)), false);
  });
});

describe('dayHasAgenda', () => {
  it('is true with either periods or lessons, false with neither', () => {
    assert.equal(dayHasAgenda({ periods: [{ schoolName: '', periodNumber: 1, startTime: '', durationMinutes: 0, classGroupId: 'c' }], lessons: [] }), true);
    assert.equal(dayHasAgenda({ periods: [], lessons: [{ planId: 'p', planTitle: '', lessonId: 'l' }] }), true);
    assert.equal(dayHasAgenda({ periods: [], lessons: [] }), false);
  });
});

describe('monthGridDates', () => {
  it('returns exactly 42 dates', () => {
    assert.equal(monthGridDates(2026, 8).length, 42); // September 2026 (0-based month)
  });

  it('starts on a Sunday and ends on a Saturday', () => {
    const dates = monthGridDates(2026, 8);
    assert.equal(new Date(`${dates[0]}T00:00:00`).getDay(), 0);
    assert.equal(new Date(`${dates.at(-1)}T00:00:00`).getDay(), 6);
  });

  it('includes the 1st and last day of the requested month', () => {
    const dates = monthGridDates(2026, 8); // September has 30 days
    assert.ok(dates.includes('2026-09-01'));
    assert.ok(dates.includes('2026-09-30'));
  });

  it('leads in with the previous month\'s trailing days when the 1st is not a Sunday', () => {
    // 2026-09-01 is a Tuesday, so the grid must lead in with Aug 30 (Sun).
    const dates = monthGridDates(2026, 8);
    assert.equal(dates[0], '2026-08-30');
  });

  it('crosses a year boundary correctly (December -> January)', () => {
    const dates = monthGridDates(2026, 11); // December 2026
    assert.ok(dates.includes('2026-12-01'));
    assert.ok(dates.includes('2026-12-31'));
    // The grid's tail necessarily spills into January 2027.
    assert.ok(dates.some(d => d.startsWith('2027-01')));
  });
});

describe('isInMonth', () => {
  it('is true for a date inside the month, false for lead-in/lead-out days', () => {
    assert.equal(isInMonth('2026-09-15', 2026, 8), true);
    assert.equal(isInMonth('2026-08-30', 2026, 8), false);
    assert.equal(isInMonth('2026-10-01', 2026, 8), false);
  });
});

describe('nextPeriodLesson', () => {
  // Sunday 2026-09-20: period 1 (08:00–08:45) is class c1; Tuesday 09-22 period 1 is c2.
  const plans = [
    { id: 'p1', title: 'A', classGroupId: 'c1', entries: [{ lessonId: 'l1', date: '2026-09-13' }, { lessonId: 'l2', date: '2026-09-20' }, { lessonId: 'l3', date: '2026-09-27' }] },
    { id: 'p2', title: 'B', classGroupId: 'c2', entries: [{ lessonId: 'm1', date: '2026-09-15' }, { lessonId: 'm2', date: '2026-09-29' }] },
  ];
  const at = (iso: string) => new Date(iso);

  it('takes the period in progress, and the plan\'s lesson for that exact date', () => {
    const next = nextPeriodLesson(at('2026-09-20T08:10:00'), PERIODS, SLOTS, plans);
    assert.equal(next?.classGroupId, 'c1');
    assert.equal(next?.date, '2026-09-20');
    assert.equal(next?.happeningNow, true);
    assert.equal(next?.lessonId, 'l2');
  });

  it('skips a period that has ended and looks ahead to the next school day', () => {
    const next = nextPeriodLesson(at('2026-09-20T09:00:00'), PERIODS, SLOTS, plans);
    assert.equal(next?.classGroupId, 'c2');
    assert.equal(next?.date, '2026-09-22');
    assert.equal(next?.happeningNow, false);
  });

  it('with no entry that day, stays on the latest lesson dated before it', () => {
    const next = nextPeriodLesson(at('2026-09-22T07:00:00'), PERIODS, SLOTS, plans);
    assert.equal(next?.lessonId, 'm1');
  });

  it('before the plan starts, uses its first upcoming lesson', () => {
    const early = [{ id: 'p', title: 'A', classGroupId: 'c1', entries: [{ lessonId: 'z', date: '2026-10-04' }] }];
    assert.equal(nextPeriodLesson(at('2026-09-20T07:00:00'), PERIODS, SLOTS, early)?.lessonId, 'z');
  });

  it('reads every plan of a class that takes several subjects, not just the first', () => {
    // A class teacher's section: an Arabic plan and a maths plan on one class.
    // The maths plan has today's lesson; the Arabic one, found first, does not.
    const twoSubjects = [
      { id: 'ar', title: 'عربي', classGroupId: 'c1', entries: [{ lessonId: 'ar1', date: '2026-09-13' }] },
      { id: 'ma', title: 'رياضيات', classGroupId: 'c1', entries: [{ lessonId: 'ma1', date: '2026-09-20' }] },
    ];
    assert.equal(nextPeriodLesson(at('2026-09-20T08:10:00'), PERIODS, SLOTS, twoSubjects)?.lessonId, 'ma1');
  });

  describe('a period that names its subject', () => {
    // c1 on Sunday is a class teacher's section: period 1 is Arabic, period 2 maths.
    const slots = [
      { dayOfWeek: 0, periodNumber: 1, classGroupId: 'c1', subjectId: 'arabic' },
      { dayOfWeek: 0, periodNumber: 2, classGroupId: 'c1', subjectId: 'mathematics' },
    ];
    const twoPlans = [
      { id: 'ar', title: 'عربي', classGroupId: 'c1', subjectId: 'arabic', entries: [{ lessonId: 'ar1', date: '2026-09-20' }] },
      { id: 'ma', title: 'رياضيات', classGroupId: 'c1', subjectId: 'mathematics', entries: [{ lessonId: 'ma1', date: '2026-09-20' }] },
    ];

    it('takes the lesson from that subject\'s plan', () => {
      const first = nextPeriodLesson(at('2026-09-20T08:10:00'), PERIODS, slots, twoPlans);
      assert.equal(first?.subjectId, 'arabic');
      assert.equal(first?.lessonId, 'ar1');
      const second = nextPeriodLesson(at('2026-09-20T08:50:00'), PERIODS, slots, twoPlans);
      assert.equal(second?.subjectId, 'mathematics');
      assert.equal(second?.lessonId, 'ma1');
    });

    it('reads a plan with no subject as the class\'s primary subject', () => {
      const legacy = [{ id: 'old', title: 'قديمة', classGroupId: 'c1', entries: [{ lessonId: 'ar0', date: '2026-09-20' }] }];
      const classes = [{ id: 'c1', subjectId: 'arabic' }];
      assert.equal(nextPeriodLesson(at('2026-09-20T08:10:00'), PERIODS, slots, legacy, classes)?.lessonId, 'ar0');
      // Period 2 is maths, and the legacy plan is Arabic — no lesson, not the wrong one.
      assert.equal(nextPeriodLesson(at('2026-09-20T08:50:00'), PERIODS, slots, legacy, classes)?.lessonId, null);
    });

    it('has no lesson when that subject has no plan, rather than borrowing another\'s', () => {
      const arabicOnly = [twoPlans[0]!];
      assert.equal(nextPeriodLesson(at('2026-09-20T08:50:00'), PERIODS, slots, arabicOnly)?.lessonId, null);
    });
  });

  it('gives the period with no lesson when the class has no plan', () => {
    const next = nextPeriodLesson(at('2026-09-20T07:00:00'), PERIODS, SLOTS, []);
    assert.equal(next?.classGroupId, 'c1');
    assert.equal(next?.lessonId, null);
  });

  it('is null with no timetable at all', () => {
    assert.equal(nextPeriodLesson(at('2026-09-20T07:00:00'), PERIODS, [], plans), null);
  });
});

describe('formatNextPeriod', () => {
  const base = { schoolName: '', periodNumber: 1, startTime: '10:15', durationMinutes: 45, classGroupId: 'c1', lessonId: null };
  const opts = { classLabel: 'العاشر ب', today: '2026-09-20', lang: 'ar' as const, nowLabel: 'الحصة الآن', nextLabel: 'الحصة القادمة' };

  it('says now or next, the class and the time', () => {
    assert.equal(formatNextPeriod({ ...base, date: '2026-09-20', happeningNow: false }, opts), 'الحصة القادمة · العاشر ب · 10:15');
    assert.equal(formatNextPeriod({ ...base, date: '2026-09-20', happeningNow: true }, opts), 'الحصة الآن · العاشر ب · 10:15');
  });

  it('adds the weekday when the period is not today, and drops an unknown class', () => {
    const line = formatNextPeriod({ ...base, date: '2026-09-22', happeningNow: false }, { ...opts, classLabel: null, lang: 'en', nextLabel: 'Next period' });
    assert.equal(line, 'Next period · Tuesday 10:15');
  });
});

describe('timetableSetupStep', () => {
  const next = { schoolName: '', periodNumber: 1, startTime: '08:00', durationMinutes: 45, classGroupId: 'c1', date: '2026-09-20', happeningNow: false };
  /** A plan saved with a title and a class and nothing scheduled in it. */
  const emptyPlanOn = (classGroupId: string, subjectId = '') => ({ id: 'p', title: 'Plan', classGroupId, subjectId, entries: [] });

  it('asks for a timetable when no period has a class in it', () => {
    assert.deepEqual(timetableSetupStep([{ dayOfWeek: 0, periodNumber: 1, classGroupId: null }], null), { step: 'timetable' });
    assert.deepEqual(timetableSetupStep([], null), { step: 'timetable' });
  });

  it('asks for a plan for the next period\'s class when it has no lesson', () => {
    assert.deepEqual(timetableSetupStep(SLOTS, { ...next, lessonId: null }), { step: 'plan', classGroupId: 'c1', subjectId: '' });
  });

  it('asks for that subject\'s plan when the period names one', () => {
    assert.deepEqual(
      timetableSetupStep(SLOTS, { ...next, subjectId: 'arabic', lessonId: null }),
      { step: 'plan', classGroupId: 'c1', subjectId: 'arabic' },
    );
  });

  // A plan saved with a title and a class but no dated lessons is a plan that
  // exists: telling the teacher "there is no plan" after they added one reads as
  // the app ignoring them. The next step is to put lessons in it.
  it('asks for lessons, not a plan, when the class already has an empty plan', () => {
    assert.deepEqual(
      timetableSetupStep(SLOTS, { ...next, lessonId: null }, [emptyPlanOn('c1')]),
      { step: 'schedule', classGroupId: 'c1', subjectId: '' },
    );
  });

  it('asks for lessons in the period\'s own subject plan', () => {
    const plans = [emptyPlanOn('c1', 'arabic')];
    assert.deepEqual(
      timetableSetupStep(SLOTS, { ...next, subjectId: 'arabic', lessonId: null }, plans),
      { step: 'schedule', classGroupId: 'c1', subjectId: 'arabic' },
    );
  });

  // The class has plans, just none for this period's subject. "No plan" would
  // read as the app ignoring the teacher's plan; say whose plan is missing.
  it('says the plans are for another subject when the period names one they do not cover', () => {
    const plans = [emptyPlanOn('c1', 'mathematics')];
    assert.deepEqual(
      timetableSetupStep(SLOTS, { ...next, subjectId: 'arabic', lessonId: null }, plans),
      { step: 'otherSubject', classGroupId: 'c1', subjectId: 'arabic' },
    );
  });

  it('still asks for a plan when the only plan is on another class', () => {
    const plans = [emptyPlanOn('c2')];
    assert.deepEqual(
      timetableSetupStep(SLOTS, { ...next, lessonId: null }, plans),
      { step: 'plan', classGroupId: 'c1', subjectId: '' },
    );
  });

  it('reads a plan with no subject of its own as its class\'s primary subject', () => {
    const classes = [{ id: 'c1', subjectId: 'mathematics' }];
    const plans = [emptyPlanOn('c1')];
    // the plan is the class's maths plan, so an Arabic period has none of its own…
    assert.deepEqual(
      timetableSetupStep(SLOTS, { ...next, subjectId: 'arabic', lessonId: null }, plans, classes),
      { step: 'otherSubject', classGroupId: 'c1', subjectId: 'arabic' },
    );
    // …and a maths period has an empty one.
    assert.deepEqual(
      timetableSetupStep(SLOTS, { ...next, subjectId: 'mathematics', lessonId: null }, plans, classes),
      { step: 'schedule', classGroupId: 'c1', subjectId: 'mathematics' },
    );
  });

  it('asks for nothing once the next period has a lesson', () => {
    assert.equal(timetableSetupStep(SLOTS, { ...next, lessonId: 'l1' }), null);
  });

  it('asks for nothing when classes are timetabled but none meets within a week', () => {
    assert.equal(timetableSetupStep(SLOTS, null), null);
  });
});

describe('setupNudgeKeys', () => {
  it('gives every step its own sentence, and the plan steps one button', () => {
    const steps = ['timetable', 'plan', 'schedule', 'otherSubject'] as const;
    const texts = steps.map(s => setupNudgeKeys(s).text);
    assert.equal(new Set(texts).size, steps.length);
    assert.equal(setupNudgeKeys('otherSubject').cta, setupNudgeKeys('plan').cta);
    assert.equal(setupNudgeKeys('schedule').cta, 'homeSetupScheduleCta');
  });

  it('names strings the dictionary has, in both languages', async () => {
    const { ar } = await import('../locales/ar.ts');
    const { en } = await import('../locales/en.ts');
    for (const s of ['timetable', 'plan', 'schedule', 'otherSubject'] as const) {
      const { text, cta } = setupNudgeKeys(s);
      for (const dict of [ar, en] as Record<string, unknown>[]) {
        assert.ok(text in dict, `${text} missing`);
        assert.ok(cta in dict, `${cta} missing`);
      }
    }
  });
});
