import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  allTrackedDone,
  ammanToday,
  applyDone,
  dueBadge,
  dueDatePresets,
  formatDueDate,
  homeworkDraftError,
  homeworkChatTarget,
  isHomeworkChatLine,
  isValidYmd,
  maskYmd,
  normalizeChildHomework,
  normalizeFamilyHomework,
  normalizeResources,
  resourceBody,
  resourceKey,
  isAttachableMaterial,
  clampedDone,
  gameScoreText,
  normalizeGameResults,
  normalizeTeacherGameResults,
  resultForGame,
  showsSubmissionLink,
  showsChildProjectLink,
  parentMayTick,
  hasDoneStatus,
  childProjectHref,
  homeworkSections,
  normalizeTeacherHomework,
  normalizeTeacherList,
  splitHomework,
  untrackedMode,
  projectSubmittedText,
  deleteConfirmKey,
  requiresSubmissionPatch,
  feedbackSwitchStart,
  instantFeedbackPatch,
  isSwitchLockedError,
  type FamilyHomework,
} from '../homework.ts';

const hw = (over: Partial<FamilyHomework> = {}): FamilyHomework => ({
  id: 'h1',
  title: 'حل التمارين',
  instructions: '',
  dueDate: '2026-10-15',
  className: 'العاشر أ',
  teacherName: 'أ. سامي',
  done: false,
  state: 'open',
  examTitle: null,
  resources: [],
  canTrack: true,
  gameResults: [],
  requiresSubmission: false,
  submission: 'none',
  ...over,
});

// ─── ammanToday ──────────────────────────────────────────────────────────────

test('ammanToday rolls over at 21:00 UTC (midnight in Amman, UTC+3)', () => {
  assert.equal(ammanToday(new Date('2026-10-14T21:00:00Z')), '2026-10-15');
});

test('ammanToday is still the previous day one second earlier', () => {
  assert.equal(ammanToday(new Date('2026-10-14T20:59:59Z')), '2026-10-14');
});

// ─── addDays ─────────────────────────────────────────────────────────────────

test('addDays crosses a month boundary', () => {
  assert.equal(addDays('2026-10-30', 3), '2026-11-02');
  assert.equal(addDays('2026-11-02', -3), '2026-10-30');
});

test('addDays crosses a leap day', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2028-02-28', 2), '2028-03-01');
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
});

// ─── dueBadge ────────────────────────────────────────────────────────────────

test('dueBadge: a past due date is overdue with a negative distance', () => {
  assert.deepEqual(dueBadge('2026-10-12', '2026-10-15'), { kind: 'overdue', days: -3 });
});

test('dueBadge: due today', () => {
  assert.deepEqual(dueBadge('2026-10-15', '2026-10-15'), { kind: 'today', days: 0 });
});

test('dueBadge: due tomorrow', () => {
  assert.deepEqual(dueBadge('2026-10-16', '2026-10-15'), { kind: 'tomorrow', days: 1 });
});

test('dueBadge: further out is later, with the distance', () => {
  assert.deepEqual(dueBadge('2026-10-22', '2026-10-15'), { kind: 'later', days: 7 });
});

test('dueBadge counts across a month boundary', () => {
  assert.deepEqual(dueBadge('2026-11-02', '2026-10-30'), { kind: 'later', days: 3 });
});

// ─── dueDatePresets ──────────────────────────────────────────────────────────

test('dueDatePresets are +1, +2, +3 and +7 days, starting tomorrow', () => {
  assert.deepEqual(dueDatePresets('2026-10-15'), [
    { days: 1, date: '2026-10-16' },
    { days: 2, date: '2026-10-17' },
    { days: 3, date: '2026-10-18' },
    { days: 7, date: '2026-10-22' },
  ]);
});

// ─── isValidYmd ──────────────────────────────────────────────────────────────

test('isValidYmd accepts a real date, including a leap day', () => {
  assert.equal(isValidYmd('2026-10-14'), true);
  assert.equal(isValidYmd('2028-02-29'), true);
});

test('isValidYmd rejects a date that does not exist', () => {
  assert.equal(isValidYmd('2026-02-30'), false);
  assert.equal(isValidYmd('2027-02-29'), false);
});

test('isValidYmd rejects unpadded and empty input', () => {
  assert.equal(isValidYmd('2026-1-1'), false);
  assert.equal(isValidYmd(''), false);
});

// ─── normalizeFamilyHomework ─────────────────────────────────────────────────

const rawItem = {
  id: 'h1',
  title: 'حل التمارين',
  instructions: 'ص ٤٠',
  dueDate: '2026-10-15',
  dueAt: '2026-10-15T20:59:59.999Z',
  className: 'العاشر أ',
  teacherName: 'أ. سامي',
  done: true,
  doneAt: '2026-10-14T10:00:00Z',
  state: 'done',
  exam: null,
};

test('normalizeFamilyHomework keeps a well-formed row', () => {
  assert.deepEqual(normalizeFamilyHomework([rawItem]), [
    {
      id: 'h1',
      title: 'حل التمارين',
      instructions: 'ص ٤٠',
      dueDate: '2026-10-15',
      className: 'العاشر أ',
      teacherName: 'أ. سامي',
      done: true,
      state: 'done',
      examTitle: null,
      resources: [],
      canTrack: true,
      gameResults: [],
      requiresSubmission: false,
      submission: 'none',
    },
  ]);
});

test('normalizeFamilyHomework reads an item canTrack: false as false', () => {
  assert.equal(normalizeFamilyHomework([{ ...rawItem, canTrack: false }])[0]!.canTrack, false);
  assert.equal(normalizeFamilyHomework([{ ...rawItem, canTrack: true }])[0]!.canTrack, true);
});

test('normalizeFamilyHomework defaults an item canTrack to true when absent or not a boolean', () => {
  // An older server never sent it; hiding state for every item would be the worse failure.
  assert.equal(normalizeFamilyHomework([rawItem])[0]!.canTrack, true);
  assert.equal(normalizeFamilyHomework([{ ...rawItem, canTrack: 'no' }])[0]!.canTrack, true);
  assert.equal(normalizeFamilyHomework([{ ...rawItem, canTrack: null }])[0]!.canTrack, true);
});

test('normalizeChildHomework carries each item its own canTrack, independent of the child flag', () => {
  const [c] = normalizeChildHomework([
    {
      key: 'k', displayName: 'سارة', canTrack: true,
      homework: [{ ...rawItem, id: 'a', canTrack: true }, { ...rawItem, id: 'b', canTrack: false }],
    },
  ]);
  assert.deepEqual(c!.homework.map(h => [h.id, h.canTrack]), [['a', true], ['b', false]]);
  assert.equal(c!.canTrack, true);
});

test('normalizeFamilyHomework drops a row without an id, title or dueDate', () => {
  const out = normalizeFamilyHomework([
    { ...rawItem, id: undefined },
    { ...rawItem, title: undefined },
    { ...rawItem, dueDate: undefined },
    rawItem,
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0]!.id, 'h1');
});

test('normalizeFamilyHomework drops a non-object row without throwing', () => {
  assert.deepEqual(normalizeFamilyHomework([null, 7, 'x', rawItem]).length, 1);
});

test('normalizeFamilyHomework coerces missing optional strings to empty', () => {
  const [row] = normalizeFamilyHomework([
    { id: 'h2', title: 'واجب', dueDate: '2026-10-15', done: false, state: 'open' },
  ]);
  assert.equal(row!.instructions, '');
  assert.equal(row!.className, '');
  assert.equal(row!.teacherName, '');
});

test('normalizeFamilyHomework treats an unknown state as open', () => {
  const [row] = normalizeFamilyHomework([{ ...rawItem, done: false, state: 'archived' }]);
  assert.equal(row!.state, 'open');
  assert.equal(row!.done, false);
});

test('normalizeFamilyHomework maps exam.title to examTitle', () => {
  const [row] = normalizeFamilyHomework([{ ...rawItem, exam: { title: 'اختبار الوحدة الأولى' } }]);
  assert.equal(row!.examTitle, 'اختبار الوحدة الأولى');
});

test('normalizeFamilyHomework reads exam null or missing as no exam', () => {
  const { exam: _exam, ...withoutExam } = rawItem;
  assert.equal(normalizeFamilyHomework([{ ...rawItem, exam: null }])[0]!.examTitle, null);
  assert.equal(normalizeFamilyHomework([withoutExam])[0]!.examTitle, null);
  assert.equal(normalizeFamilyHomework([{ ...rawItem, exam: { title: 5 } }])[0]!.examTitle, null);
});

test('normalizeFamilyHomework returns [] for null and non-arrays', () => {
  assert.deepEqual(normalizeFamilyHomework(null), []);
  assert.deepEqual(normalizeFamilyHomework(undefined), []);
  assert.deepEqual(normalizeFamilyHomework({ homework: [rawItem] }), []);
  assert.deepEqual(normalizeFamilyHomework('x'), []);
});

// ─── normalizeTeacherHomework ────────────────────────────────────────────────

const rawTeacher = {
  id: 't1',
  classGroupId: 'c1',
  title: 'واجب',
  instructions: '',
  dueDate: '2026-10-15',
  dueAt: '2026-10-15T20:59:59.999Z',
  evaluationId: 'e1',
  examTitle: 'اختبار',
  doneCount: 3,
  studentCount: 20,
};

test('normalizeTeacherHomework keeps a well-formed row and ignores extra fields', () => {
  assert.deepEqual(normalizeTeacherHomework([rawTeacher]), [
    {
      id: 't1',
      title: 'واجب',
      instructions: '',
      dueDate: '2026-10-15',
      evaluationId: 'e1',
      examTitle: 'اختبار',
      resources: [],
      doneCount: 3,
      studentCount: 20,
      trackableCount: 20,
      requiresSubmission: false,
      submittedCount: 0,
      requiresSubmissionLocked: false,
    },
  ]);
});

test('normalizeTeacherHomework keeps the project fields the server sends', () => {
  const [row] = normalizeTeacherHomework([
    { ...rawTeacher, requiresSubmission: true, submittedCount: 4, requiresSubmissionLocked: true },
  ]);
  assert.equal(row!.requiresSubmission, true);
  assert.equal(row!.submittedCount, 4);
  assert.equal(row!.requiresSubmissionLocked, true);
});

test('normalizeTeacherHomework reads a bad submittedCount as 0 and only a literal true as a flag', () => {
  const [row] = normalizeTeacherHomework([
    { ...rawTeacher, requiresSubmission: 'true', submittedCount: -2, requiresSubmissionLocked: 1 },
  ]);
  assert.equal(row!.requiresSubmission, false);
  assert.equal(row!.submittedCount, 0);
  assert.equal(row!.requiresSubmissionLocked, false);
});

test('normalizeTeacherHomework defaults missing counts to 0 and exam fields to null', () => {
  const [row] = normalizeTeacherHomework([{ id: 't2', title: 'واجب', dueDate: '2026-10-15' }]);
  assert.equal(row!.doneCount, 0);
  assert.equal(row!.studentCount, 0);
  assert.equal(row!.evaluationId, null);
  assert.equal(row!.examTitle, null);
  assert.equal(row!.instructions, '');
  assert.equal(row!.trackableCount, 0);
});

test('normalizeTeacherHomework trackableCount defaults to studentCount when the server omits it', () => {
  // An older server must not make every student look untrackable.
  const [row] = normalizeTeacherHomework([{ ...rawTeacher, studentCount: 7 }]);
  assert.equal(row!.trackableCount, 7);
});

test('normalizeTeacherHomework keeps a served trackableCount, including 0', () => {
  assert.equal(normalizeTeacherHomework([{ ...rawTeacher, trackableCount: 12 }])[0]!.trackableCount, 12);
  assert.equal(normalizeTeacherHomework([{ ...rawTeacher, trackableCount: 0 }])[0]!.trackableCount, 0);
});

test('normalizeTeacherHomework never lets trackableCount exceed studentCount', () => {
  assert.equal(normalizeTeacherHomework([{ ...rawTeacher, trackableCount: 99 }])[0]!.trackableCount, 20);
});

test('normalizeTeacherHomework drops malformed rows and tolerates non-arrays', () => {
  assert.equal(normalizeTeacherHomework([{ ...rawTeacher, id: 5 }, rawTeacher]).length, 1);
  assert.deepEqual(normalizeTeacherHomework(null), []);
  assert.deepEqual(normalizeTeacherHomework({}), []);
});

// ─── splitHomework ───────────────────────────────────────────────────────────

test('splitHomework puts overdue first, then by due date ascending', () => {
  const { todo } = splitHomework([
    hw({ id: 'later', dueDate: '2026-10-20' }),
    hw({ id: 'late-recent', dueDate: '2026-10-14', state: 'overdue' }),
    hw({ id: 'soon', dueDate: '2026-10-16' }),
    hw({ id: 'late-old', dueDate: '2026-10-10', state: 'overdue' }),
  ]);
  assert.deepEqual(
    todo.map(h => h.id),
    ['late-old', 'late-recent', 'soon', 'later'],
  );
});

test('splitHomework ranks overdue by what is SHOWN: an untracked item the server marks overdue sorts by date like an open one', () => {
  const { todo } = splitHomework([
    hw({ id: 'open-soon', dueDate: '2026-10-14' }),
    hw({ id: 'untracked-late', dueDate: '2026-10-20', state: 'overdue', canTrack: false }),
    hw({ id: 'tracked-late', dueDate: '2026-10-25', state: 'overdue' }),
  ]);
  assert.deepEqual(
    todo.map(h => h.id),
    ['tracked-late', 'open-soon', 'untracked-late'],
  );
});

test('splitHomework moves done items to done, whatever their date', () => {
  const { todo, done } = splitHomework([
    hw({ id: 'a', done: true, state: 'done' }),
    hw({ id: 'b' }),
  ]);
  assert.deepEqual(todo.map(h => h.id), ['b']);
  assert.deepEqual(done.map(h => h.id), ['a']);
});

test('splitHomework does not mutate its input', () => {
  const input = [hw({ id: 'z', dueDate: '2026-10-20' }), hw({ id: 'a', dueDate: '2026-10-16' })];
  splitHomework(input);
  assert.deepEqual(input.map(h => h.id), ['z', 'a']);
});

// ─── applyDone ───────────────────────────────────────────────────────────────

test('applyDone(true) marks the item done and sets its state', () => {
  const out = applyDone([hw({ id: 'a' }), hw({ id: 'b' })], 'a', true);
  assert.equal(out[0]!.done, true);
  assert.equal(out[0]!.state, 'done');
  assert.equal(out[1]!.done, false);
  assert.equal(out[1]!.state, 'open');
});

test('applyDone(false) reopens a future item as open', () => {
  const future = addDays(ammanToday(), 3);
  const out = applyDone([hw({ id: 'a', dueDate: future, done: true, state: 'done' })], 'a', false);
  assert.equal(out[0]!.done, false);
  assert.equal(out[0]!.state, 'open');
});

test('applyDone(false) reopens a late item as overdue', () => {
  const past = addDays(ammanToday(), -2);
  const out = applyDone([hw({ id: 'a', dueDate: past, done: true, state: 'done' })], 'a', false);
  assert.equal(out[0]!.done, false);
  assert.equal(out[0]!.state, 'overdue');
});

test('applyDone(false) on an item due today is open, not overdue', () => {
  const out = applyDone([hw({ id: 'a', dueDate: ammanToday(), done: true, state: 'done' })], 'a', false);
  assert.equal(out[0]!.state, 'open');
});

test('applyDone leaves the list alone for an unknown id and does not mutate', () => {
  const input = [hw({ id: 'a' })];
  const out = applyDone(input, 'nope', true);
  assert.deepEqual(out, input);
  assert.equal(input[0]!.done, false);
});

// ─── homeworkDraftError ──────────────────────────────────────────────────────

test('homeworkDraftError: a blank or whitespace title is a title error', () => {
  assert.equal(homeworkDraftError({ title: '', dueDate: '2026-10-15' }), 'title');
  assert.equal(homeworkDraftError({ title: '   ', dueDate: '2026-10-15' }), 'title');
});

test('homeworkDraftError: an invalid date is a dueDate error', () => {
  assert.equal(homeworkDraftError({ title: 'واجب', dueDate: '2026-02-30' }), 'dueDate');
  assert.equal(homeworkDraftError({ title: 'واجب', dueDate: '' }), 'dueDate');
});

test('homeworkDraftError: a good draft is null', () => {
  assert.equal(homeworkDraftError({ title: 'واجب', dueDate: '2026-10-15' }), null);
});

// ─── normalizeChildHomework ──────────────────────────────────────────────────

const rawChild = { key: 'k1', displayName: 'سارة', canTrack: true, homework: [rawItem] };

test('normalizeChildHomework keeps key, name, canTrack and the normalised homework', () => {
  const [c] = normalizeChildHomework([rawChild]);
  assert.equal(c!.key, 'k1');
  assert.equal(c!.displayName, 'سارة');
  assert.equal(c!.canTrack, true);
  assert.equal(c!.homework.length, 1);
  assert.equal(c!.homework[0]!.id, 'h1');
});

test('normalizeChildHomework reads canTrack: false as false', () => {
  assert.equal(normalizeChildHomework([{ ...rawChild, canTrack: false }])[0]!.canTrack, false);
});

test('normalizeChildHomework defaults canTrack to true when the field is absent', () => {
  // An older server that never sent canTrack must not hide state.
  const { canTrack: _c, ...legacy } = rawChild;
  assert.equal(normalizeChildHomework([legacy])[0]!.canTrack, true);
  assert.equal(normalizeChildHomework([{ ...rawChild, canTrack: 'no' }])[0]!.canTrack, true);
});

test('normalizeChildHomework drops an entry without a string key and tolerates non-arrays', () => {
  assert.equal(normalizeChildHomework([{ ...rawChild, key: 5 }, null, rawChild]).length, 1);
  assert.deepEqual(normalizeChildHomework(undefined), []);
  assert.deepEqual(normalizeChildHomework({}), []);
});

test('normalizeChildHomework coerces a missing name to empty and a missing list to []', () => {
  const [c] = normalizeChildHomework([{ key: 'k2' }]);
  assert.equal(c!.displayName, '');
  assert.deepEqual(c!.homework, []);
  assert.equal(c!.canTrack, true);
});

// ─── normalizeTeacherList ────────────────────────────────────────────────────

test('normalizeTeacherList reads both top-level counts and the rows', () => {
  const out = normalizeTeacherList({ studentCount: 2, trackableCount: 1, homework: [{ ...rawTeacher, studentCount: 2, trackableCount: 1 }] });
  assert.equal(out.studentCount, 2);
  assert.equal(out.trackableCount, 1);
  assert.equal(out.homework.length, 1);
});

test('normalizeTeacherList defaults trackableCount to studentCount when absent', () => {
  assert.equal(normalizeTeacherList({ studentCount: 9, homework: [] }).trackableCount, 9);
});

test('normalizeTeacherList survives garbage', () => {
  assert.deepEqual(normalizeTeacherList(null), { studentCount: 0, trackableCount: 0, homework: [] });
});

// ─── formatDueDate ───────────────────────────────────────────────────────────

test('formatDueDate is day-month-year, isolated left-to-right', () => {
  // U+2066 LRI … U+2069 PDI, so Arabic and English render the same digits order.
  assert.equal(formatDueDate('2026-10-15'), '\u206615-10-2026\u2069');
  assert.equal(formatDueDate('2027-01-05'), '\u206605-01-2027\u2069');
});

test('formatDueDate leaves an unparseable string untouched', () => {
  assert.equal(formatDueDate('soon'), 'soon');
  assert.equal(formatDueDate('2026-02-30'), '2026-02-30');
});

test('clampedDone never exceeds the trackable denominator, so a kept completion cannot read «5 of 4»', () => {
  assert.equal(clampedDone(5, 4), 4);
  assert.equal(clampedDone(3, 4), 3);
  assert.equal(clampedDone(0, 4), 0);
  assert.equal(clampedDone(2, 0), 0);
  assert.equal(clampedDone(-1, 4), 0);
});

const fam = (id: string, over: Partial<FamilyHomework> = {}) => hw({ id, title: id, ...over });

test('homeworkSections: all trackable keeps the todo / done groups', () => {
  const out = homeworkSections([fam('a'), fam('b', { done: true, state: 'done' })]);
  assert.deepEqual(out.sections.map(s => s.key), ['todo', 'done']);
  assert.equal(out.anyUntracked, false);
});

test('homeworkSections: a mix keeps the groups and says some rows are untracked', () => {
  const out = homeworkSections([fam('a'), fam('b', { canTrack: false })]);
  assert.deepEqual(out.sections.map(s => s.key), ['todo']);
  assert.equal(out.anyUntracked, true);
});

test('homeworkSections: when every item is untracked the list is flat, soonest due first, no groups', () => {
  const out = homeworkSections([
    fam('late', { canTrack: false, dueDate: '2026-10-20' }),
    fam('soon', { canTrack: false, dueDate: '2026-10-13' }),
    fam('kept', { canTrack: false, dueDate: '2026-10-16', done: true, state: 'done' }),
  ]);
  assert.deepEqual(out.sections.map(s => s.key), ['all']);
  assert.deepEqual(out.sections[0]!.items.map(h => h.id), ['soon', 'kept', 'late']);
  assert.equal(out.anyUntracked, true);
});

test('homeworkSections: no items gives no sections and no explanation', () => {
  assert.deepEqual(homeworkSections([]), { sections: [], anyUntracked: false });
});

test('untrackedMode: none when every visible item can be ticked (or there are none)', () => {
  assert.equal(untrackedMode([]), 'none');
  assert.equal(untrackedMode([fam('a'), fam('b', { done: true, state: 'done' })]), 'none');
});

test('untrackedMode: some when only part of the list is untracked (the mixed-class case)', () => {
  assert.equal(untrackedMode([fam('a'), fam('b', { canTrack: false })]), 'some');
});

test('untrackedMode: all when every visible item is untracked', () => {
  assert.equal(untrackedMode([fam('a', { canTrack: false }), fam('b', { canTrack: false })]), 'all');
});

test('normalizeResources keeps well-formed items and drops the rest', () => {
  const sheet = { kind: 'library', source: 'premade-sheet', nativeId: 's1', title: 'ورقة', mediaKind: 'worksheet', url: null, thumbnailUrl: null };
  assert.deepEqual(normalizeResources([sheet, { source: 'x' }, null, 'y']), [sheet]);
  assert.deepEqual(normalizeResources(undefined), []);
  assert.deepEqual(normalizeFamilyHomework([{ ...rawItem, resources: [sheet] }])[0]!.resources, [sheet]);
});

test('resourceBody resends what the server needs and leaves empty links out', () => {
  assert.deepEqual(
    resourceBody({ kind: 'library', source: 'book-qr', nativeId: 'n', title: 't', mediaKind: 'page', url: 'http://a.b/c', thumbnailUrl: null }),
    { kind: 'library', source: 'book-qr', nativeId: 'n', title: 't', mediaKind: 'page', url: 'http://a.b/c' },
  );
});

test('a saved-material attachment round-trips: normalized, keyed, and resent as its id only', () => {
  const mat = { kind: 'material', materialId: '0b6c1f2e-3a4d-4e5f-8a9b-0c1d2e3f4a5b', title: 'اختبار', type: 'quiz' } as const;
  assert.deepEqual(normalizeResources([mat, { kind: 'material', title: 'no id' }]), [mat]);
  assert.equal(resourceKey(mat), `material:${mat.materialId}`);
  assert.deepEqual(resourceBody(mat), { kind: 'material', materialId: mat.materialId });
});

test('isAttachableMaterial: only server-saved, non-board materials', () => {
  const id = '0b6c1f2e-3a4d-4e5f-8a9b-0c1d2e3f4a5b';
  assert.equal(isAttachableMaterial({ id, type: 'worksheet' }), true);
  assert.equal(isAttachableMaterial({ id, type: 'board' }), false);
  assert.equal(isAttachableMaterial({ id: 'ws_1729000000000_abc123', type: 'quiz' }), false, 'an offline save');
});

test('maskYmd lays digits out as YYYY-MM-DD and adds a dash only once a digit follows it', () => {
  assert.equal(maskYmd(''), '');
  assert.equal(maskYmd('2026'), '2026');
  assert.equal(maskYmd('20261'), '2026-1');
  assert.equal(maskYmd('202610'), '2026-10');
  assert.equal(maskYmd('2026101'), '2026-10-1');
  assert.equal(maskYmd('20261019'), '2026-10-19');
  // Backspace over the dash: «2026-» becomes «2026», not «2026-» again.
  assert.equal(maskYmd('2026-'), '2026');
});

test('maskYmd accepts pasted separators, Arabic-Indic digits and extra digits', () => {
  assert.equal(maskYmd('2026/10/19'), '2026-10-19');
  assert.equal(maskYmd('٢٠٢٦-١٠-١٩'), '2026-10-19');
  assert.equal(maskYmd('۲۰۲۶۱۰۱۹'), '2026-10-19');
  assert.equal(maskYmd('202610199999'), '2026-10-19');
  assert.ok(isValidYmd(maskYmd('20261019')));
});

test('isHomeworkChatLine matches the shared-homework chat line only', () => {
  assert.equal(isHomeworkChatLine('📚 واجب جديد: تاريخ الوطن\nموعد التسليم: 19-10-2026'), true);
  assert.equal(isHomeworkChatLine('واجب جديد'), false);
  assert.equal(isHomeworkChatLine('مرحبا'), false);
});

test('homeworkChatTarget: where a tap on a shared-homework line goes, for the teacher and for a student', () => {
  const line = '📚 واجب جديد: تاريخ الوطن\nموعد التسليم: 19-10-2026';
  // The teacher's own line (the one in their screenshot) opens the class's homework tab.
  assert.equal(homeworkChatTarget({ body: line, isOwn: true, classGroupId: 'c1' }), '/classes/c1?tab=homework');
  // A student's opens «المدرسة», where the homework and its attachments are.
  assert.equal(homeworkChatTarget({ body: line, isOwn: false, classGroupId: 'c1' }), '/school');
  // A teacher's line in a thread with no class has nowhere to go.
  assert.equal(homeworkChatTarget({ body: line, isOwn: true, classGroupId: null }), null);
  // An ordinary message is not a link.
  assert.equal(homeworkChatTarget({ body: 'مرحبا', isOwn: false, classGroupId: 'c1' }), null);
});

test('allTrackedDone: every item that can be ticked is done', () => {
  const item = (id: string, done: boolean, canTrack = true) => ({
    id, title: id, instructions: '', dueDate: '2026-10-22', className: '', teacherName: '',
    done, state: done ? 'done' as const : 'open' as const, examTitle: null, resources: [], canTrack, gameResults: [],
    requiresSubmission: false, submission: 'none' as const,
  });
  assert.equal(allTrackedDone([item('a', true), item('b', true)]), true);
  assert.equal(allTrackedDone([item('a', true), item('b', false)]), false);
  // An item nobody can tick does not hold the celebration back, and does not count as done either.
  assert.equal(allTrackedDone([item('a', true), item('b', false, false)]), true);
  // Nothing trackable is not "all done".
  assert.equal(allTrackedDone([item('b', false, false)]), false);
  assert.equal(allTrackedDone([]), false);
});

// ─── lesson games as homework ────────────────────────────────────────────────

test('a game attachment round-trips: normalized, keyed per lesson and game, resent whole', () => {
  const g = { kind: 'game', lessonId: 'lesson-math-10-1-1', game: 'scramble', title: 'الدرس الأول' } as const;
  assert.deepEqual(normalizeResources([g]), [g]);
  assert.equal(resourceKey(g), 'game:lesson-math-10-1-1:scramble');
  assert.notEqual(resourceKey(g), resourceKey({ ...g, game: 'memory' }));
  assert.deepEqual(resourceBody(g), g);
});

test('normalizeResources drops a game with no lesson, title or known game', () => {
  const ok = { kind: 'game', lessonId: 'l1', game: 'spot', title: 'ت' };
  assert.equal(normalizeResources([ok, { ...ok, lessonId: '' }, { ...ok, title: '' }, { ...ok, game: 'chess' }, { kind: 'game' }]).length, 1);
});

test('gameResults: absent reads as none, junk rows are dropped, attempts floor at 1', () => {
  assert.deepEqual(normalizeFamilyHomework([rawItem])[0]!.gameResults, []);
  const rows = [
    { lessonId: 'l1', game: 'memory', score: 6, total: 6, attempts: 2 },
    { lessonId: 'l1', game: 'spot', score: 7, total: 6, attempts: 1 }, // score above total
    { lessonId: 'l1', game: 'scramble', score: 3, total: 0, attempts: 1 }, // no total
    { lessonId: 'l1', game: 'chess', score: 1, total: 2, attempts: 1 },
    { game: 'memory', score: 2, total: 6, attempts: 1 }, // no lesson
    { lessonId: 'l1', game: 'spot', score: 4, total: 6 }, // attempts absent
    null,
  ];
  assert.deepEqual(normalizeGameResults(rows), [
    { lessonId: 'l1', game: 'memory', score: 6, total: 6, attempts: 2 },
    { lessonId: 'l1', game: 'spot', score: 4, total: 6, attempts: 1 },
  ]);
  assert.deepEqual(normalizeFamilyHomework([{ ...rawItem, gameResults: rows }])[0]!.gameResults.length, 2);
  assert.deepEqual(normalizeGameResults('x'), []);
});

test('resultForGame matches lesson AND game: two memory games of different lessons keep their own results', () => {
  const rs = normalizeGameResults([
    { lessonId: 'l1', game: 'memory', score: 6, total: 6, attempts: 1 },
    { lessonId: 'l2', game: 'memory', score: 5, total: 5, attempts: 2 },
    { lessonId: 'l1', game: 'spot', score: 4, total: 6, attempts: 1 },
  ]);
  assert.equal(resultForGame(rs, 'l1', 'memory')?.total, 6);
  assert.equal(resultForGame(rs, 'l2', 'memory')?.attempts, 2);
  assert.equal(resultForGame(rs, 'l1', 'spot')?.score, 4);
  assert.equal(resultForGame(rs, 'l2', 'spot'), null);
  assert.equal(resultForGame(rs, 'l3', 'memory'), null);
});

test('normalizeTeacherGameResults needs a student id and keeps the name', () => {
  const row = { studentId: 's1', displayName: 'سلمى', lessonId: 'l1', game: 'scramble', score: 5, total: 6, attempts: 3, playedAt: '2026-10-22T10:00:00Z' };
  assert.deepEqual(normalizeTeacherGameResults([row, { ...row, studentId: '' }, { ...row, score: -1 }, { ...row, lessonId: '' }]), [row]);
  assert.deepEqual(normalizeTeacherGameResults(undefined), []);
});

test('gameScoreText: Arabic-Indic digits in the Arabic UI, latin in English', () => {
  assert.equal(gameScoreText(7, 8, true), '٧ من ٨');
  assert.equal(gameScoreText(10, 12, true), '١٠ من ١٢');
  assert.equal(gameScoreText(7, 8, false), '7 of 8');
});

// ─── project submission fields ───────────────────────────────────────────────

test('normalizeFamilyHomework reads an old-server payload (neither field) as no submission', () => {
  const [row] = normalizeFamilyHomework([rawItem]);
  assert.equal(row!.requiresSubmission, false);
  assert.equal(row!.submission, 'none');
});

test('normalizeFamilyHomework keeps requiresSubmission and a late submission', () => {
  const [row] = normalizeFamilyHomework([{ ...rawItem, requiresSubmission: true, submission: 'late' }]);
  assert.equal(row!.requiresSubmission, true);
  assert.equal(row!.submission, 'late');
});

test('normalizeFamilyHomework reads an unknown submission state as none', () => {
  assert.equal(normalizeFamilyHomework([{ ...rawItem, requiresSubmission: true, submission: 'draft' }])[0]!.submission, 'none');
});

test('normalizeFamilyHomework reads a non-boolean requiresSubmission as false', () => {
  assert.equal(normalizeFamilyHomework([{ ...rawItem, requiresSubmission: 'yes' }])[0]!.requiresSubmission, false);
  assert.equal(normalizeFamilyHomework([{ ...rawItem, requiresSubmission: 1 }])[0]!.requiresSubmission, false);
});

test('showsSubmissionLink is true only when a submission is required and the item can be tracked', () => {
  assert.equal(showsSubmissionLink({ requiresSubmission: true, canTrack: true }), true);
  assert.equal(showsSubmissionLink({ requiresSubmission: true, canTrack: false }), false);
  assert.equal(showsSubmissionLink({ requiresSubmission: false, canTrack: true }), false);
  assert.equal(showsSubmissionLink({ requiresSubmission: false, canTrack: false }), false);
});

test('a parent sees «اعرض المشروع» only for a tracked project the child has handed in', () => {
  const on = { requiresSubmission: true, canTrack: true };
  assert.equal(showsChildProjectLink({ ...on, submission: 'submitted' }), true);
  assert.equal(showsChildProjectLink({ ...on, submission: 'late' }), true);
  // Before a hand-in the parent's read has nothing (it never carries a draft): no door to an empty screen.
  assert.equal(showsChildProjectLink({ ...on, submission: 'none' }), false);
  assert.equal(showsChildProjectLink({ requiresSubmission: true, canTrack: false, submission: 'submitted' }), false);
  assert.equal(showsChildProjectLink({ requiresSubmission: false, canTrack: true, submission: 'submitted' }), false);
});

test('the parent project link stays under /homework-project and round-trips its params', () => {
  const href = childProjectHref('h 1', 'k/2', 'مشروع الخلية & الأنسجة');
  assert.ok(href.startsWith('/homework-project/child/h%201?'), href);
  // No `+` for a space: a route's params do not read it back as one.
  assert.doesNotMatch(href, /\+/);
  const q = new URL(href, 'https://x.test').searchParams;
  assert.equal(q.get('child'), 'k/2');
  assert.equal(q.get('title'), 'مشروع الخلية & الأنسجة');
});

test('a parent may tick only an untracked, non-project item; a student-tracked one is the student\'s', () => {
  assert.equal(parentMayTick({ canTrack: false, requiresSubmission: false }), true);
  assert.equal(parentMayTick({ canTrack: true, requiresSubmission: false }), false, 'the child ticks their own');
  assert.equal(parentMayTick({ canTrack: false, requiresSubmission: true }), false, 'a project is handed in, never ticked');
});

test('a done status exists for a tracked item, or for a parent on an item they tick', () => {
  assert.equal(hasDoneStatus({ canTrack: true, requiresSubmission: false }, false), true);
  assert.equal(hasDoneStatus({ canTrack: false, requiresSubmission: false }, true), true);
  assert.equal(hasDoneStatus({ canTrack: false, requiresSubmission: false }, false), false);
  assert.equal(hasDoneStatus({ canTrack: false, requiresSubmission: true }, true), false, 'nobody can tick an untracked project');
});

test('for a parent, untracked items are grouped into to-do and done (they tick them), not one flat list', () => {
  const items = [
    hw({ id: 'a', canTrack: false, dueDate: '2026-11-25' }),
    hw({ id: 'b', canTrack: false, done: true, state: 'done', dueDate: '2026-11-21' }),
  ];
  assert.deepEqual(homeworkSections(items, true).sections.map(s => s.key), ['todo', 'done']);
  // Nobody else can tick them, so with no parent the list stays flat.
  assert.deepEqual(homeworkSections(items, false).sections.map(s => s.key), ['all']);
  // An untracked project is ticked by nobody, parent included.
  const projects = [hw({ id: 'p', canTrack: false, requiresSubmission: true })];
  assert.deepEqual(homeworkSections(projects, true).sections.map(s => s.key), ['all']);
});

test('an untracked submission item is never ranked as overdue', () => {
  // The existing rule (canTrack false => no «متأخّر» claim) must still hold when a project is required.
  const untracked = hw({ id: 'u', requiresSubmission: true, canTrack: false, state: 'overdue', dueDate: '2026-10-25' });
  const tracked = hw({ id: 't', requiresSubmission: true, canTrack: true, state: 'open', dueDate: '2026-10-20' });
  const { todo } = splitHomework([tracked, untracked]);
  assert.deepEqual(todo.map(h => h.id), ['t', 'u']); // by date, not pulled to the front as late
  const late = hw({ id: 'l', requiresSubmission: true, canTrack: true, state: 'overdue', dueDate: '2026-10-18' });
  assert.equal(splitHomework([tracked, untracked, late]).todo[0]!.id, 'l');
});

test('projectSubmittedText clamps the handed-in count into [0, trackable]', () => {
  assert.deepEqual(projectSubmittedText({ submittedCount: 3, trackableCount: 10 }), { submitted: 3, of: 10 });
  // A submission is kept after a roster link is removed, so the numerator can outrun the denominator.
  assert.deepEqual(projectSubmittedText({ submittedCount: 5, trackableCount: 4 }), { submitted: 4, of: 4 });
  assert.deepEqual(projectSubmittedText({ submittedCount: -2, trackableCount: 4 }), { submitted: 0, of: 4 });
  assert.deepEqual(projectSubmittedText({ submittedCount: 2, trackableCount: 0 }), { submitted: 0, of: 0 });
});

test('deleteConfirmKey warns about the photos only for a project homework', () => {
  assert.equal(deleteConfirmKey({ requiresSubmission: true }), 'hwDeleteConfirmProject');
  assert.equal(deleteConfirmKey({ requiresSubmission: false }), 'hwDeleteConfirm');
});

test('requiresSubmissionPatch sends the switch on an edit only when it differs from the stored value', () => {
  assert.deepEqual(requiresSubmissionPatch(false, true), { requiresSubmission: true });
  assert.deepEqual(requiresSubmissionPatch(true, false), { requiresSubmission: false });
  // A locked homework saved unchanged must never carry a flag (the server would 409 a different value).
  assert.deepEqual(requiresSubmissionPatch(true, true), {});
  assert.deepEqual(requiresSubmissionPatch(false, false), {});
});

test('isSwitchLockedError recognises the 409 submission_locked refusal and nothing else', () => {
  assert.equal(isSwitchLockedError(Object.assign(new Error('x'), { status: 409, code: 'submission_locked' })), true);
  assert.equal(isSwitchLockedError(Object.assign(new Error('x'), { status: 409, code: 'other' })), false);
  assert.equal(isSwitchLockedError(Object.assign(new Error('x'), { status: 400, code: 'submission_locked' })), false);
  assert.equal(isSwitchLockedError(new Error('x')), false);
  assert.equal(isSwitchLockedError(null), false);
  assert.equal(isSwitchLockedError('submission_locked'), false);
});

test('the homework form starts the instant-feedback switch ON for a new exam, and as the exam has it otherwise', () => {
  // New homework, or a newly picked exam: ON (homework is practice).
  assert.equal(feedbackSwitchStart(null, 'e1', []), true);
  assert.equal(feedbackSwitchStart('e1', 'e2', [{ id: 'e2', instantFeedback: false }]), true);
  // The exam the homework already links: whatever that exam has now.
  assert.equal(feedbackSwitchStart('e1', 'e1', [{ id: 'e1', instantFeedback: false }]), false);
  assert.equal(feedbackSwitchStart('e1', 'e1', [{ id: 'e1', instantFeedback: true }]), true);
  // Linked exam not in the list (archived, closed): unknown, so the switch starts off and sends nothing unless moved.
  assert.equal(feedbackSwitchStart('e1', 'e1', []), false);
});

test('a homework save sends the instant-feedback switch only when it means something', () => {
  // Create: always, when an exam is linked.
  assert.deepEqual(instantFeedbackPatch(null, { evaluationId: 'e1', instantFeedback: true }), { instantFeedback: true });
  assert.deepEqual(instantFeedbackPatch(null, { evaluationId: 'e1', instantFeedback: false }), { instantFeedback: false });
  assert.deepEqual(instantFeedbackPatch(null, { evaluationId: null, instantFeedback: true }), {});
  // Edit, a different exam: always (the server would default it ON otherwise).
  assert.deepEqual(instantFeedbackPatch({ evaluationId: 'e1', instantFeedback: false }, { evaluationId: 'e2', instantFeedback: false }), { instantFeedback: false });
  // Edit, same exam: only when the switch moved, or a save would overwrite what the exam screen set since.
  assert.deepEqual(instantFeedbackPatch({ evaluationId: 'e1', instantFeedback: false }, { evaluationId: 'e1', instantFeedback: false }), {});
  assert.deepEqual(instantFeedbackPatch({ evaluationId: 'e1', instantFeedback: false }, { evaluationId: 'e1', instantFeedback: true }), { instantFeedback: true });
  // Edit, exam detached: nothing.
  assert.deepEqual(instantFeedbackPatch({ evaluationId: 'e1', instantFeedback: true }, { evaluationId: null, instantFeedback: true }), {});
});
