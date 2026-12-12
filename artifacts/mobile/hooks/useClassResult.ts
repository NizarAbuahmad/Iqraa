/**
 * What the «ماذا فهم الصف؟» card on Create shows, per class.
 *
 * Only the class the card opens on is loaded when Create opens (two requests);
 * another class is loaded when its chip is tapped. Results are re-read on every
 * screen focus, because marking a paper happens on other screens and Create is
 * where the teacher comes back to — the old picture stays up until the new one
 * replaces it, so the card never blinks.
 *
 * The card is only offered once the opening class has something marked
 * (`shown`), and then stays: tapping a chip to a class with no results must
 * not make the card vanish under the teacher's finger.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getClassMastery, getSupportGroups, type ClassGroup } from '@/services/roster';
import { summarizeClass, type ClassResultSummary } from '@/services/classResult';

export type ClassResultEntry = { status: 'loading' } | { status: 'error' } | { status: 'ready'; summary: ClassResultSummary | null };

export function useClassResult(classes: ClassGroup[], openOnId: string | null, enabled: boolean) {
  const [picked, setPicked] = useState<string | null>(null);
  const [entries, setEntries] = useState<Record<string, ClassResultEntry>>({});
  const [shown, setShown] = useState(false);
  const classesRef = useRef(classes);
  classesRef.current = classes;
  // Bumped by every focus, so an answer that comes back after the teacher left
  // (or after a newer read began) is dropped rather than painted over it.
  const generation = useRef(0);

  const selectedId = picked && classes.some(c => c.id === picked) ? picked : openOnId;

  const load = useCallback(async (classId: string, gen: number) => {
    const roster = classesRef.current.find(c => c.id === classId)?.studentCount ?? 0;
    try {
      const mastery = await getClassMastery(classId);
      // The groups are an add-on: without them the map still stands, only the button goes.
      const groups = await getSupportGroups(classId).catch(err => {
        if (__DEV__) console.warn('class result: support groups failed', err);
        return [];
      });
      if (gen !== generation.current) return;
      setEntries(prev => ({ ...prev, [classId]: { status: 'ready', summary: summarizeClass(mastery, groups, roster) } }));
    } catch (err) {
      if (__DEV__) console.warn('class result: mastery failed', err);
      if (gen !== generation.current) return;
      // Keep an older picture over a failed refresh.
      setEntries(prev => (prev[classId]?.status === 'ready' ? prev : { ...prev, [classId]: { status: 'error' } }));
    }
  }, []);

  useFocusEffect(useCallback(() => {
    if (!enabled || !selectedId) return undefined;
    const gen = ++generation.current;
    setEntries(prev => (prev[selectedId] ? prev : { ...prev, [selectedId]: { status: 'loading' } }));
    void load(selectedId, gen);
    return () => { generation.current += 1; };
  }, [enabled, selectedId, load]));

  const openEntry = openOnId ? entries[openOnId] : undefined;
  useEffect(() => {
    if (openEntry?.status === 'ready' && openEntry.summary) setShown(true);
  }, [openEntry]);

  return {
    shown: enabled && shown,
    selectedId,
    select: setPicked,
    entry: selectedId ? entries[selectedId] : undefined,
  };
}
