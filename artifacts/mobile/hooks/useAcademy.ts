/**
 * The React side of «أكاديمية إقرأ»: this account's finished lessons (shared by the
 * Academy list, a lesson page and the Today card, so ticking one updates all three),
 * and the lesson «جرّبها الآن» opens a tool on.
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { academyProgress, type AcademyActiveLesson, type AcademyDone, type AcademyProgress } from '@/services/academy';
import { getAcademyDone, isAcademyCardOff, markAcademyDone, setAcademyCardOff } from '@/services/academyStorage';
import {
  currentScheduledLesson,
  lessonShown,
  loadLessonPick,
  subscribeLessonPick,
  subscribeScheduledLesson,
  type HomeLessonPick,
  type ScheduledLesson,
} from '@/services/lessonContext';
import { defaultLessonIdFor } from '@/services/lessonCopilot';
import { resolveLessonPrepContext } from '@/services/lessonPrep';
import { todayISO } from '@/services/planEntries';

// One copy of the done set per signed-in account, so every mounted surface agrees.
type Snapshot = { userId: string | null; done: AcademyDone | null };
let snapshot: Snapshot = { userId: null, done: null };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(fn => fn());
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const getSnapshot = () => snapshot;

function setSnapshot(next: Snapshot) {
  snapshot = next;
  emit();
}

export type UseAcademy = {
  /** `null` until the device store has been read. */
  progress: AcademyProgress | null;
  isDone: (lessonId: string) => boolean;
  /** Marks a lesson done. True when this finished the whole course (the crossing, once). */
  markDone: (lessonId: string) => Promise<boolean>;
};

export function useAcademy(): UseAcademy {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!userId) return;
    if (snapshot.userId === userId && snapshot.done !== null) return;
    setSnapshot({ userId, done: null });
    let alive = true;
    void getAcademyDone(userId).then(done => {
      if (alive && snapshot.userId === userId) setSnapshot({ userId, done });
    });
    return () => { alive = false; };
  }, [userId]);

  const done = snap.userId === userId ? snap.done : null;
  const progress = useMemo(() => (done === null ? null : academyProgress(done)), [done]);

  const isDone = useCallback((lessonId: string) => done === 'all' || (done?.has(lessonId) ?? false), [done]);

  const markDone = useCallback(async (lessonId: string): Promise<boolean> => {
    if (!userId) return false;
    const before = snapshot.userId === userId ? snapshot.done : null;
    // A store that could not be read is already "finished": nothing to tick, nothing to celebrate.
    if (before === 'all' || before?.has(lessonId)) return false;
    const wasComplete = before ? academyProgress(before).complete : false;
    const next = await markAcademyDone(userId, lessonId, before ?? new Set());
    setSnapshot({ userId, done: next });
    return before !== null && !wasComplete && academyProgress(next).complete;
  }, [userId]);

  return { progress, isDone, markDone };
}

/** Whether the teacher closed the Today card. `null` while reading; a broken store reads as closed. */
export function useAcademyCardOff(): { off: boolean | null; close: () => void } {
  const { user } = useAuth();
  const userId = user?.id;
  const [off, setOff] = useState<boolean | null>(null);
  useEffect(() => {
    setOff(null);
    if (!userId) return;
    let alive = true;
    void isAcademyCardOff(userId).then(v => { if (alive) setOff(v); });
    return () => { alive = false; };
  }, [userId]);
  const close = useCallback(() => {
    setOff(true);
    if (userId) void setAcademyCardOff(userId);
  }, [userId]);
  return { off, close };
}

/**
 * The lesson «جرّبها الآن» opens a tool on: the one the lesson bar names (a pick made
 * today, else the timetable's, else an older pick), or the chat's default. The same
 * rule as `app/(tabs)/_layout.tsx`, so a tool opened from the Academy is on the lesson
 * the teacher sees on every other surface.
 */
export function useAcademyActiveLesson(): AcademyActiveLesson {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const [pick, setPick] = useState<HomeLessonPick | null>(null);
  const [scheduled, setScheduled] = useState<ScheduledLesson | null>(currentScheduledLesson());
  useEffect(() => {
    void loadLessonPick().then(setPick);
    return subscribeLessonPick(setPick);
  }, [user?.id]);
  useEffect(() => {
    setScheduled(currentScheduledLesson());
    return subscribeScheduledLesson(setScheduled);
  }, [user?.id]);

  return useMemo(() => {
    const shown = lessonShown(pick, scheduled, todayISO());
    if (shown?.topic?.trim()) {
      return { topic: shown.topic.trim(), lessonId: shown.lessonId ?? null, gradeId: shown.gradeId, subjectId: shown.subjectId };
    }
    const fallback = resolveLessonPrepContext(defaultLessonIdFor(user?.teachingAssignments), lang as 'ar' | 'en');
    return fallback
      ? { topic: fallback.topic, lessonId: fallback.lessonId, gradeId: fallback.gradeId, subjectId: fallback.subjectId }
      : null;
  }, [pick, scheduled, user?.teachingAssignments, lang]);
}
