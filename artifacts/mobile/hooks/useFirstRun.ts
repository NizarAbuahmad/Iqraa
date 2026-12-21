/**
 * What the first-run checklist on Create needs beyond what Create already loads:
 * whether the teacher closed it (device flag), and whether a quiz has gone out
 * (the one extra request, made only while the card could still be shown).
 *
 * `ready` is false until both are known, so the card never paints a step as open
 * for a frame and then flips it. The quiz is re-read on every focus, because
 * publishing one happens on other screens and Create is where the teacher comes
 * back to. A failed read counts as read with the step still open: better to show
 * the way than to hide it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { listEvaluations } from '@/services/evaluations';
import { isFirstRunClosed, setFirstRunClosed } from '@/services/firstRunClosed';
import { hasPublishedQuiz } from '@/services/firstRun';

export function useFirstRun(active: boolean) {
  const { user } = useAuth();
  const userId = user?.id;
  const [closed, setClosed] = useState<boolean | null>(null);
  const [quizSent, setQuizSent] = useState(false);
  const [quizRead, setQuizRead] = useState(false);
  // Bumped on every focus and every blur, so a late answer never paints over a newer read.
  const generation = useRef(0);

  useEffect(() => {
    setClosed(null);
    if (!userId) return undefined;
    let alive = true;
    void isFirstRunClosed(userId).then(v => { if (alive) setClosed(v); });
    return () => { alive = false; };
  }, [userId]);

  const close = useCallback(() => {
    setClosed(true);
    if (userId) void setFirstRunClosed(userId);
  }, [userId]);

  const canShow = active && closed === false;
  useFocusEffect(useCallback(() => {
    if (!canShow) return undefined;
    const gen = ++generation.current;
    listEvaluations()
      .then(list => {
        if (gen !== generation.current) return;
        setQuizSent(hasPublishedQuiz(list));
        setQuizRead(true);
      })
      .catch(err => {
        if (__DEV__) console.warn('first run: evaluations failed', err);
        if (gen === generation.current) setQuizRead(true);
      });
    return () => { generation.current += 1; };
  }, [canShow]));

  return { closed, close, quizSent, ready: closed !== null && quizRead };
}
