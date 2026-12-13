/**
 * «هدف الصف» for the teacher — the top of the class's «الواجبات» tab: the weekly target (a stepper over six
 * values, or «ضع هدفًا للصف» when there is none), this week's bar with «٣٦ من ٤٨» and the target marked on it,
 * and last week's number. Owns its state; the tab only mounts it. The numbers are the server's: nothing here
 * recomputes a percentage.
 *
 * A failed READ draws nothing at all — no card, no banner — so a teacher on a server without the route simply
 * sees the homework list. (The roster-consent gate only refuses WRITES, so the read is not gated: a teacher who
 * has not attested still sees the card, and only the save answers 403 `roster_consent_required`, which shows
 * the generic save-failed line below.) A failed SAVE keeps the last good view and adds one line, never an error
 * over the homework list.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useLanguage } from '@/context/LanguageContext';
import { useSurface } from '@/components/ui/Surface';
import { Button } from '@/components/ui/Button';
import { Stepper } from '@/components/generator/Stepper';
import { GoalTrack, clampPercent } from '@/components/classes/GoalTrack';
import { SPACE, TYPE } from '@/constants/theme';
import { DEFAULT_GOAL, GOAL_TARGETS, goalIndex, goalState, type TeacherGoal } from '@/services/classGoal';
import { getClassGoal, setClassGoal } from '@/services/classGoalApi';

/**
 * `refreshKey` is bumped by the homework tab each time its list is read again (a create, edit, delete, or a
 * return to the class page): what counts as «possible» this week changes with them. A re-read keeps showing the
 * last good goal and, if it fails, keeps it silently.
 */
export function ClassGoalCard({ classId, refreshKey = 0 }: { classId: string; refreshKey?: number }) {
  const colors = useColors();
  const surface = useSurface();
  const { t, isRTL } = useLanguage();
  const align = isRTL ? ('right' as const) : ('left' as const);
  const [goal, setGoal] = useState<TeacherGoal | null>(null);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);
  const savingRef = useRef(false);

  // `refresh` re-reads over the card that is showing: it never blanks it, and a failure keeps it.
  const load = useCallback(async (refresh: boolean) => {
    const mine = ++seq.current;
    try {
      const g = await getClassGoal(classId);
      if (mine === seq.current) setGoal(g);
    } catch {
      // First read: no card — an unreadable goal must never sit over the homework list.
      if (mine === seq.current && !refresh) setGoal(null);
    }
  }, [classId]);

  useEffect(() => {
    setGoal(null);
    setSaveError('');
    setSaving(false);
    savingRef.current = false;
    void load(false);
    return () => {
      seq.current++;
    };
  }, [load]);

  const lastKey = useRef(refreshKey);
  useEffect(() => {
    if (lastKey.current === refreshKey) return;
    lastKey.current = refreshKey;
    // A save in flight answers with the server's fresh view itself; a read started now would only race it.
    if (savingRef.current) return;
    void load(true);
  }, [refreshKey, load]);

  const save = async (percent: number | null) => {
    if (savingRef.current) return;
    savingRef.current = true;
    const mine = ++seq.current;
    setSaving(true);
    try {
      const g = await setClassGoal(classId, percent);
      if (mine === seq.current) {
        setGoal(g);
        setSaveError('');
      }
    } catch {
      if (mine === seq.current) setSaveError(t('classGoalSaveFailed'));
    } finally {
      if (mine === seq.current) {
        savingRef.current = false;
        setSaving(false);
      }
    }
  };

  if (!goal) return null;

  const target = goal.target;
  const w = goal.thisWeek;
  const state = goalState(target, w);
  // `goalIndex` is -1 for "no goal"; the stepper only renders once there is one, but never hand it -1.
  const index = goalIndex(target) < 0 ? goalIndex(DEFAULT_GOAL) : goalIndex(target);

  return (
    <View style={[surface, styles.card]}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground, textAlign: align }]}>
        {t('classGoalTitle')}
      </Text>
      {target === null ? (
        <>
          <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{t('classGoalIntro')}</Text>
          <Button label={t('classGoalSet')} variant="secondary" disabled={saving} onPress={() => void save(DEFAULT_GOAL)} />
        </>
      ) : (
        <>
          {/* The shared Stepper has no disabled prop: while a save is in flight it is dimmed and takes no touches. */}
          <View pointerEvents={saving ? 'none' : 'auto'} aria-disabled={saving} style={{ opacity: saving ? 0.5 : 1 }}>
            <Stepper
              label={t('classGoalTargetLabel')}
              options={GOAL_TARGETS.map(n => t('classGoalTarget', n))}
              index={index}
              onChange={i => void save(GOAL_TARGETS[i] ?? DEFAULT_GOAL)}
              accent={colors.primary}
            />
          </View>
          {state === 'noHomework' || !w ? (
            <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>{t('classGoalNoHomework')}</Text>
          ) : (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${t('classGoalThisWeek', w.done, w.possible)}. ${t('classGoalTargetLabel')}: ${t('classGoalTarget', target)}`}
              accessibilityValue={{ min: 0, max: 100, now: clampPercent(w.percent) }}
              style={{ gap: SPACE.xs }}
            >
              <GoalTrack percent={w.percent} target={target} />
              <Text style={[styles.body, { color: colors.foreground, textAlign: align }]}>
                {t('classGoalThisWeek', w.done, w.possible)}
                {state === 'reached' ? ` · ${t('classGoalReached')}` : ''}
              </Text>
            </View>
          )}
          <Text style={[styles.body, { color: colors.mutedForeground, textAlign: align }]}>
            {t('classGoalLastWeek', goal.lastWeek?.percent == null ? null : Math.round(clampPercent(goal.lastWeek.percent)))}
          </Text>
          <Text style={[styles.note, { color: colors.mutedForeground, textAlign: align }]}>{t('classGoalIntro')}</Text>
          <Button label={t('classGoalOff')} variant="ghost" disabled={saving} onPress={() => void save(null)} />
        </>
      )}
      {saveError ? (
        <Text accessibilityRole="alert" style={[styles.body, { color: colors.destructive, textAlign: align }]}>
          {saveError}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: SPACE.md, gap: SPACE.sm },
  title: { fontFamily: 'ReadexPro_600SemiBold', fontSize: TYPE.body },
  body: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
  note: { fontFamily: 'Almarai_400Regular', fontSize: TYPE.caption },
});
