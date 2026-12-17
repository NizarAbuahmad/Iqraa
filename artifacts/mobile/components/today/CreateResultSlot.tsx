/**
 * The one slot on Create between the lesson band and the tools grid, with two
 * states (docs/superpowers/specs/2026-12-10-first-run-checklist-design.md):
 *
 * - a class already has a marked paper → «ماذا فهم الصف؟» (`ClassResultCard`);
 * - not yet → the first-run checklist (`FirstRunCard`), until the teacher closes it.
 *
 * It calls `useClassResult` once and gives the answer to the card, so the two
 * states can never disagree about whether a result exists. It shows neither until
 * it knows which one: before the lists and the opening class's result have been
 * read, a teacher with marked papers would see the checklist for a frame.
 *
 * Shared by the phone's Create (PhoneToday) and the desktop workspace.
 */
import React, { useSyncExternalStore } from 'react';
import { router } from 'expo-router';
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { useClassResult } from '@/hooks/useClassResult';
import { useFirstRun } from '@/hooks/useFirstRun';
import { ClassResultCard } from '@/components/today/ClassResultCard';
import { FirstRunCard } from '@/components/today/FirstRunCard';
import { firstRunSteps, shouldShowFirstRun, type FirstRunStepId } from '@/services/firstRun';
import { needsTeacherSetup } from '@/services/routeGating';
import { isTourActive, subscribeTour } from '@/services/tourStore';
import { trackEvent } from '@/services/analytics';
import type { ClassGroup } from '@/services/roster';

export function CreateResultSlot({
  classes, openOnId, hasMaterial, listsRead, toolParams, entranceIndex,
}: {
  classes: ClassGroup[];
  /** The class the result opens on: today's lesson's class, else the first. */
  openOnId: string | null;
  hasMaterial: boolean;
  /** `useTodayLesson().listsRead`: `classes` and `hasMaterial` are real, not the empty starting values. */
  listsRead: boolean;
  /** Opens a generator on today's lesson's own grade and subject. */
  toolParams: Record<string, string>;
  entranceIndex?: number;
}) {
  const { user } = useAuth();
  const touring = useSyncExternalStore(subscribeTour, isTourActive, isTourActive);
  // Today's lesson may name a class that is gone from the list: fall back to the first.
  const openId = openOnId && classes.some(c => c.id === openOnId) ? openOnId : classes[0]?.id ?? null;
  const result = useClassResult(classes, openId, classes.length > 0);

  // Known whether a result exists: no class to have one, or the opening class has been read. A failed
  // read stays unknown, so the checklist does not claim "waiting for answers" beside a results error.
  const resultKnown = listsRead && (classes.length === 0 || result.shown || result.entry?.status === 'ready');
  const first = useFirstRun(resultKnown && !result.shown);

  if (result.shown) return <ClassResultCard classes={classes} result={result} entranceIndex={entranceIndex} />;

  const show = resultKnown && first.ready && shouldShowFirstRun({
    isTeacher: isTeacherRole(user?.role),
    resultShown: result.shown,
    closed: first.closed,
    tourActive: touring,
  });
  if (!show) return null;

  const progress = firstRunSteps({
    hasAssignments: !needsTeacherSetup(user),
    hasMaterial,
    hasClass: classes.length > 0,
    hasPublishedQuiz: first.quizSent,
  });

  const act = (id: FirstRunStepId) => {
    trackEvent('first_run_action', { step: id });
    switch (id) {
      case 'assignments':
        router.push({ pathname: '/setup-subjects', params: { mode: 'edit' } } as never);
        break;
      case 'material':
        router.push({ pathname: '/ai-tools/worksheet', params: toolParams } as never);
        break;
      case 'class':
        router.push('/classes' as never);
        break;
      case 'quiz':
        router.push({ pathname: '/ai-tools/quiz', params: toolParams } as never);
        break;
    }
  };

  return <FirstRunCard progress={progress} onAct={act} onClose={first.close} entranceIndex={entranceIndex} />;
}
