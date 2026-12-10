import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { getMyProgress } from '@/services/studentExam';
import { getMyPractice } from '@/services/studentPractice';
import type { MasteryProgress } from '@/services/lessonLock';
import {
  SUBJECTS,
  getBooksForSubjectGrade,
  getLessonById,
  getLessonsForUnit,
  getUnitById,
  getUnitsForBook,
  isCurriculumBookVisible,
} from '@/services/curriculumData';
import { unitNames } from '@/services/contentLanguage';
import {
  leadNode,
  orderSubjectIds,
  pathCounts,
  pathGradeId,
  pathNodes,
  pathStyle,
  pickUnitId,
  showsPathCard,
  type PathCounts,
  type PathNode,
  type PathUnit,
  type PracticeScore,
} from '@/services/studentPath';

export interface PathViewNode extends PathNode {
  title: string;
}

export interface StudentPathView {
  ready: boolean;
  gradeId: string | null;
  style: 'nodes' | 'list' | null;
  subjectIds: string[];
  subjectId: string | null;
  unitId: string | null;
  unitTitle: string;
  nodes: PathViewNode[];
  counts: PathCounts;
  lead: PathViewNode | null;
}

const EMPTY_COUNTS: PathCounts = { done: 0, total: 0 };

const booksOf = (subjectId: string, gradeId: string) =>
  getBooksForSubjectGrade(subjectId, gradeId, 'student').filter(b => isCurriculumBookVisible(b.id));

/**
 * The signed-in student's path: their grade's subjects, the unit to show, and its
 * lessons with a state each. Progress and practice are read together whenever the
 * screen regains focus (a student who passes a quiz and comes back must see the
 * next lesson open); nothing is exposed until both have answered or failed, and a
 * newer load wins over one still in flight. Anyone who is not a Grade 5–10 student
 * is never `ready` and makes no call.
 */
export function useStudentPath(wantedSubjectId?: string | null): StudentPathView {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const eligible = showsPathCard(user);
  const gradeId = pathGradeId(user?.gradeIds);
  const [loaded, setLoaded] = useState<{ progress: MasteryProgress; practice: PracticeScore[] } | null>(null);
  const seq = useRef(0);

  useFocusEffect(
    useCallback(() => {
      if (!eligible) {
        setLoaded(null);
        return;
      }
      const mine = ++seq.current;
      void Promise.all([getMyProgress(), getMyPractice()]).then(([progress, practice]) => {
        if (mine === seq.current) setLoaded({ progress, practice });
      });
      return () => {
        seq.current += 1;
      };
    }, [eligible]),
  );

  const world = useMemo(() => {
    if (!gradeId) return null;
    const candidates = SUBJECTS.filter(s => s.grades.includes(gradeId) && booksOf(s.id, gradeId).length > 0).map(s => s.id);
    const subjectIds = orderSubjectIds(candidates, user?.subjectIds ?? []);
    const units: PathUnit[] = subjectIds.flatMap(subjectId =>
      booksOf(subjectId, gradeId).flatMap(book =>
        getUnitsForBook(book.id).map(u => ({ id: u.id, subjectId, lessonIds: getLessonsForUnit(u.id).map(l => l.id) })),
      ),
    );
    return { subjectIds, units };
  }, [gradeId, user?.subjectIds]);

  const none: StudentPathView = {
    ready: false,
    gradeId,
    style: gradeId ? pathStyle(gradeId) : null,
    subjectIds: world?.subjectIds ?? [],
    subjectId: null,
    unitId: null,
    unitTitle: '',
    nodes: [],
    counts: EMPTY_COUNTS,
    lead: null,
  };
  if (!eligible || !world || !loaded) return none;

  const { progress, practice } = loaded;
  const overall = pickUnitId(world.units, progress);
  const defaultSubject = world.units.find(u => u.id === overall)?.subjectId ?? world.subjectIds[0] ?? null;
  const subjectId = wantedSubjectId && world.subjectIds.includes(wantedSubjectId) ? wantedSubjectId : defaultSubject;
  const unitId = pickUnitId(world.units.filter(u => u.subjectId === subjectId), progress);
  const unit = world.units.find(u => u.id === unitId);
  if (!unit) return { ...none, ready: true, subjectId };

  const nodes: PathViewNode[] = pathNodes(unit.lessonIds, progress, practice).map(n => {
    const lesson = getLessonById(n.lessonId);
    const title = lesson ? (lang === 'ar' ? lesson.titleAr || lesson.title : lesson.title) : n.lessonId;
    return { ...n, title };
  });
  const unitRow = getUnitById(unit.id);
  return {
    ...none,
    ready: true,
    subjectId,
    unitId: unit.id,
    unitTitle: unitRow ? unitNames(unitRow, subjectId ?? undefined, lang).title : '',
    nodes,
    counts: pathCounts(unit.lessonIds, progress),
    lead: leadNode(nodes) as PathViewNode | null,
  };
}
