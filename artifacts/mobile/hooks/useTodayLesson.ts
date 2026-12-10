/**
 * Today's lesson and everything hung on it: which lesson, the tools' params,
 * Start class, the next period, the setup nudge. Moved out of
 * the desktop workspace (app/(tabs)/index.tsx) on 2026-10-22 so the phone
 * Today (components/today/PhoneToday.tsx) reads the same logic: two layouts
 * over one hook can never name two different lessons.
 *
 * Reloads saved materials, classes and the timetable on mount and on every
 * screen focus (one `useFocusEffect`), and on window focus (web, only while
 * Today is the focused screen): generating a worksheet leaves Today and comes
 * back, and Start class must find the deck that was just made.
 *
 * The lesson-readiness board that used to sit on Create is gone from both
 * layouts (2026-12-09); the chat screen still draws its own.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useLanguage } from '@/context/LanguageContext';
import { useAuth } from '@/context/AuthContext';
import { buildPrepBoard, prepLessonKey, savedDeckFor, type PrepRow } from '@/services/lessonBoard';
import { getAllItems, type SavedMaterial } from '@/services/workspace';
import { listClasses } from '@/services/roster';
import type { ClassGroup } from '@/services/roster';
import { periodClassLabel } from '@/services/classSubjects';
import { classNameFor } from '@/services/materialClass';
import { loadTimetable } from '@/services/schedule';
import { formatNextPeriod, type NextPeriodLesson, type TimetableSetupStep } from '@/services/scheduleCalendar';
import { todayISO } from '@/services/planEntries';
import {
  HomeLessonPick, dismissSetupNudge, loadLessonPick, loadPrepSkips, publishScheduledLesson, showsPeriodLine,
  subscribeLessonPick, timetableWins,
  wasSetupNudgeDismissed,
} from '@/services/lessonContext';
import { getPickerGrades, getPickerSubjects } from '@/services/curriculumData';
import { resolveLessonPrepContext, toolParamsFor } from '@/services/lessonPrep';
import { defaultLessonIdFor } from '@/services/lessonCopilot';
import { buildClassDeck } from '@/services/startClass';
import { startClassFailure } from '@/services/ai/aiProvenance';
import { setPendingClassroomActivity } from '@/services/classroomStore';
import { trackEvent } from '@/services/analytics';

export type TodayLesson = {
  /** '' when there is no lesson. */
  topic: string;
  /** The resolved lesson: today's pick, else the timetable's, else an older pick, else the chat's default. */
  active: { topic: string; lessonId: string | null; gradeId?: string | null; subjectId?: string | null } | null;
  /** «الحصة القادمة · العاشر ب · 10:15», or '' when there is no next period or a lesson picked today replaced its lesson. */
  periodLine: string;
  next: NextPeriodLesson | null;
  setup: TimetableSetupStep | null;
  nudgeDismissed: boolean;
  dismissNudge: () => void;
  classes: ClassGroup[];
  /** The teacher has at least one saved material on this device (the first-run checklist's second step). */
  hasMaterial: boolean;
  /** Materials and classes have both been read once: `hasMaterial` and `classes` can be trusted. */
  listsRead: boolean;
  gradeLabel: string;
  subjectLabel: string;
  /** Params that open a generator on this lesson's own grade and subject. */
  toolParams: Record<string, string>;
  /** Up to three asks for what the lesson is still missing (the chat panel, while the chat is on). */
  suggestions: string[];
  startingClass: boolean;
  startClassError: string;
  /** The message is a state to read (allowance spent, AI off), not a fault: show it as a notice. */
  startClassNote: boolean;
  startClass: () => Promise<void>;
  openLessonPicker: () => void;
  /** Opens the chat with `text` already sent. Does nothing for blank text. */
  ask: (text: string) => void;
};

export function useTodayLesson(source: 'workspace' | 'today_phone'): TodayLesson {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const isAr = lang === 'ar';
  const params = useLocalSearchParams<{ startClass?: string }>();

  const [pick, setPick] = useState<HomeLessonPick | null>(null);
  const [next, setNext] = useState<NextPeriodLesson | null>(null);
  const [setup, setSetup] = useState<TimetableSetupStep | null>(null);
  const [nudgeDismissed, setNudgeDismissed] = useState(true); // until read: never flash it
  const [materials, setMaterials] = useState<SavedMaterial[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  // Both lists have been read at least once (the classes from the server, successfully). The
  // first-run checklist waits for it, or a veteran would see it for a frame before their classes arrive.
  const [materialsRead, setMaterialsRead] = useState(false);
  const [classesRead, setClassesRead] = useState(false);
  const [startingClass, setStartingClass] = useState(false);
  const [startClassError, setStartClassError] = useState('');
  const [startClassNote, setStartClassNote] = useState(false);

  useEffect(() => {
    loadLessonPick().then(setPick);
    return subscribeLessonPick(setPick);
  }, []);

  /*
   * Saved materials: Start class presents a deck the teacher already made, and
   * the chat panel's suggestions ask for what is still missing. Reloaded on
   * focus rather than once on mount: generating a worksheet leaves this screen
   * and comes back, and a read from before it would not know about it.
   */
  const reload = useCallback(() => {
    // getAllItems does not reject (a failed read is the device list); the catch only guards the unexpected.
    getAllItems().then(items => { setMaterials(items); setMaterialsRead(true); }).catch(() => {});
    listClasses().then(list => { setClasses(list); setClassesRead(true); }).catch(() => {});
    loadTimetable().then(tt => {
      setNext(tt?.next ?? null);
      setSetup(tt?.setup ?? null);
    });
    wasSetupNudgeDismissed().then(setNudgeDismissed);
  }, []);
  // Whether this screen is the focused one. The tab stays mounted under other
  // screens, and a browser tab switch fires `window` focus whichever screen is
  // showing: only Today reloads for it.
  const screenFocused = useRef(false);
  // Web: the browser window regaining focus (a tab switch back) is not a
  // navigation event, so it needs its own listener.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onWindowFocus = () => { if (screenFocused.current) reload(); };
    window.addEventListener('focus', onWindowFocus);
    return () => window.removeEventListener('focus', onWindowFocus);
  }, [reload]);
  // The one load on mount AND on every return to the screen, native and web:
  // expo-router's useFocusEffect runs its effect at once when the screen is
  // already focused, so a separate mount `reload()` would load everything twice.
  useFocusEffect(useCallback(() => {
    screenFocused.current = true;
    reload();
    return () => { screenFocused.current = false; };
  }, [reload]));

  /*
    A teacher who has never opened the lesson picker still has a lesson: the
    chat has always seeded one (`seedDefaultLessonMemory`) and shows it on its
    card. Falling back to the same one keeps the two screens saying the same
    thing — a home that said "no lesson picked" while the chat one click away
    showed «تركيب الاقترانات» would read as a bug in whichever was seen second.
  */
  const fallback = useMemo(
    () => resolveLessonPrepContext(defaultLessonIdFor(user?.teachingAssignments), lang as 'ar' | 'en'),
    [lang, user?.teachingAssignments],
  );
  /*
    The lesson the card is about, in order: a lesson the teacher picked by
    hand today; else the one the pacing plan puts in front of the next class
    on the timetable; else an older pick; else the chat's default. A pick from
    last week is where they were, not where they are — the timetable knows
    better — but a pick from this morning is a decision, and it wins.
  */
  const scheduled = useMemo(
    () => (next?.lessonId ? resolveLessonPrepContext(next.lessonId, lang as 'ar' | 'en') : null),
    [next?.lessonId, lang],
  );
  // Told to the lesson bar, the sidebar card and ⌘K, which read the saved pick alone and
  // named another lesson beside this card (`lessonShown` applies the same rule there).
  useEffect(() => {
    publishScheduledLesson(
      scheduled
        ? { topic: scheduled.topic, lessonId: scheduled.lessonId, gradeId: scheduled.gradeId, subjectId: scheduled.subjectId }
        : null,
    );
  }, [scheduled]);
  const fromSchedule = timetableWins(pick, !!scheduled, todayISO());
  const active = fromSchedule && scheduled
    ? { topic: scheduled.topic, lessonId: scheduled.lessonId, gradeId: scheduled.gradeId, subjectId: scheduled.subjectId }
    : pick?.topic?.trim()
      ? { topic: pick.topic.trim(), lessonId: pick.lessonId ?? null, gradeId: pick.gradeId, subjectId: pick.subjectId }
      : fallback
        ? { topic: fallback.topic, lessonId: fallback.lessonId, gradeId: fallback.gradeId, subjectId: fallback.subjectId }
        : null;
  // «الحصة القادمة · العاشر ب · 10:15» — when the card shows that period's lesson, or the class has
  // no lesson yet (`showsPeriodLine`); never beside a lesson picked today that replaced it.
  const periodLine = next && showsPeriodLine(true, !!scheduled, fromSchedule)
    ? formatNextPeriod(next, {
        classLabel: periodClassLabel(classNameFor(classes, next.classGroupId, lang as 'ar' | 'en'), next.subjectId, lang),
        today: todayISO(),
        lang: lang as 'ar' | 'en',
        nowLabel: t('homePeriodNow'),
        nextLabel: t('homePeriodNext'),
      })
    : '';

  const topic = active?.topic ?? '';
  // «غير مطلوب» choices for this lesson (set on the chat screen's board); reloaded whenever the lesson changes.
  const skipKey = prepLessonKey(topic, active?.lessonId);
  const [skips, setSkips] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    loadPrepSkips(skipKey).then(list => { if (live) setSkips(list); });
    return () => { live = false; };
  }, [skipKey]);

  const grade = active?.gradeId ? getPickerGrades().find(g => g.id === active.gradeId) : undefined;
  const subject = active?.subjectId ? getPickerSubjects().find(s => s.id === active.subjectId) : undefined;
  const gradeLabel = grade ? (isAr ? grade.nameAr : grade.name) : '';
  const subjectLabel = subject ? (isAr ? subject.nameAr : subject.name) : '';

  /**
   * Params that open a generator on this lesson's own grade and subject.
   *
   * Never omitted and never hand-rolled: every `/ai-tools/*` screen defaults
   * `subjectIdx` to 0, so a tool opened with a bare topic generates the first
   * subject's material under this lesson's title — the trap CLAUDE.md
   * describes. `lessonPickerParams` computes both indices from the lesson's
   * own book; `scopePickerParams` is the fallback when the pick carries ids
   * but no lesson.
   */
  // The lesson id too: a title does not identify a lesson (Slides reads it). Shared with
  // the Academy's «جرّبها الآن» through `toolParamsFor`.
  const toolParams = useMemo(
    (): Record<string, string> =>
      toolParamsFor(
        active ? { topic, lessonId: active.lessonId, gradeId: active.gradeId, subjectId: active.subjectId } : null,
        lang as 'ar' | 'en',
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `active` is rebuilt every render; its fields are the inputs
    [active?.lessonId, active?.gradeId, active?.subjectId, topic, lang],
  );

  const openLessonPicker = useCallback(() => {
    // `returnTo`: the picker lives in the chat tab, which is not in the phone
    // tab bar — the chat sends the teacher back here once it closes.
    router.push({ pathname: '/iqra', params: { openLessonPicker: String(Date.now()), returnTo: '/' } });
  }, []);

  const handleStartClass = useCallback(async () => {
    if (startingClass || !topic) return;
    setStartingClass(true);
    setStartClassError('');
    setStartClassNote(false);
    try {
      // A «عرض الحصة» the teacher already made for this lesson is the deck
      // they meant to teach from — present it instead of building a new one.
      const saved = savedDeckFor(materials, topic, active?.lessonId);
      if (saved) {
        setPendingClassroomActivity(saved);
        trackEvent('class_started', { source, deck: 'saved' });
        router.push('/ai-tools/classroom/presentation' as never);
        return;
      }
      // The lesson's own subject, not the deck builder's maths default —
      // `isMathContext` reads the subject *name*, so a chemistry lesson
      // announced as "Mathematics" comes back as a deck of algebra questions
      // under the chemistry title.
      const activity = await buildClassDeck({
        topic,
        lang: lang as 'ar' | 'en',
        subjectId: active?.subjectId ?? undefined,
        subjectName: subject?.name,
        gradeId: active?.gradeId ?? undefined,
        lessonId: active?.lessonId ?? null,
      });
      setPendingClassroomActivity(activity);
      trackEvent('class_started', { source, deck: 'built' });
      router.push('/ai-tools/classroom/presentation' as never);
    } catch (e) {
      const failure = startClassFailure(e);
      setStartClassError(t(failure.key));
      setStartClassNote(failure.note);
    } finally {
      setStartingClass(false);
    }
  }, [startingClass, topic, lang, materials, active?.subjectId, active?.gradeId, active?.lessonId, subject?.name, t, source]);

  // ⌘K → «ابدأ الحصة» arrives as a nonce param, so pressing it twice fires
  // twice (a plain flag would have been swallowed the second time).
  useEffect(() => {
    if (!params.startClass) return;
    void handleStartClass();
    // Intentionally keyed on the nonce alone: re-running when handleStartClass
    // is rebuilt would start a class the teacher never asked for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.startClass]);

  const dismissNudge = useCallback(() => {
    setNudgeDismissed(true);
    void dismissSetupNudge();
  }, []);

  const ask = useCallback((raw: string) => {
    const text = raw.trim();
    if (!text) return;
    router.push({
      pathname: '/iqra',
      params: { initialMessage: text, askId: String(Date.now()) },
    });
  }, []);

  // What the lesson is still missing, as asks for the chat panel (hidden while `IQRA_CHAT_ENABLED` is off).
  const suggestions = useMemo(() => {
    const board = buildPrepBoard(materials, topic, active?.lessonId, skips);
    return suggestionsFor(board, topic, isAr);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `active` is rebuilt every render; its lesson id is the input
  }, [materials, topic, active?.lessonId, skips, isAr]);

  return {
    topic,
    active,
    periodLine,
    next,
    setup,
    nudgeDismissed,
    dismissNudge,
    classes,
    hasMaterial: materials.length > 0,
    listsRead: materialsRead && classesRead,
    gradeLabel,
    subjectLabel,
    toolParams,
    suggestions,
    startingClass,
    startClassError,
    startClassNote,
    startClass: handleStartClass,
    openLessonPicker,
    ask,
  };
}

/** Ask the assistant for whatever the lesson is missing, in the board's order. */
function suggestionsFor(board: PrepRow[], topic: string, isAr: boolean): string[] {
  if (!topic) return [];
  const missing = board.filter(r => !r.done && !r.skipped).slice(0, 2);
  const asks = missing.map(row =>
    isAr ? `جهّز ${row.labelAr} عن «${topic}»` : `Prepare a ${row.labelEn.toLowerCase()} for “${topic}”`,
  );
  if (asks.length < 2) {
    asks.push(isAr ? `اشرح لي أصعب فكرة في «${topic}»` : `Explain the hardest idea in “${topic}”`);
  }
  return asks.slice(0, 3);
}
