/**
 * Which grade a Skills Corner example is for, read from the lesson it is tied to
 * (example → lesson → unit → book), so no grade is typed by hand beside it.
 * Pure: no react-native import, so `node --test` can load it.
 */
import { GRADES, SUBJECTS } from '@workspace/curriculum';
import type { SkillExample } from '@workspace/curriculum/skills';
import { getBookForLesson, getLessonById } from './knowledgeBase.ts';

type Tied = Pick<SkillExample, 'lessonId' | 'subjectId'>;
type Lang = 'ar' | 'en';

function gradeIdOf(example: Tied): string | undefined {
  const lesson = getLessonById(example.lessonId);
  return lesson ? getBookForLesson(lesson)?.gradeId : undefined;
}

function gradeName(id: string, lang: Lang): string {
  const g = GRADES.find(x => x.id === id);
  return g ? (lang === 'ar' ? g.nameAr : g.name) : id;
}

function subjectName(id: string, lang: Lang): string {
  const s = SUBJECTS.find(x => x.id === id);
  return s ? (lang === 'ar' ? s.nameAr : s.name) : id;
}

/** «الرياضيات · الصف العاشر»; empty for a lesson that cannot be found. */
export function examplePlace(example: Tied, lang: Lang): string {
  const grade = gradeIdOf(example);
  return grade ? `${subjectName(example.subjectId, lang)} · ${gradeName(grade, lang)}` : '';
}

/** What a routine's examples cover: «الصف العاشر · الرياضيات والكيمياء», one such part per grade. */
export function coverageLine(examples: readonly Tied[], lang: Lang): string {
  const byGrade = new Map<string, Set<string>>();
  for (const e of examples) {
    const grade = gradeIdOf(e);
    if (!grade) continue;
    byGrade.set(grade, (byGrade.get(grade) ?? new Set()).add(e.subjectId));
  }
  const rank = (id: string) => GRADES.findIndex(g => g.id === id);
  return [...byGrade]
    .sort(([a], [b]) => rank(a) - rank(b))
    .map(([grade, subjects]) => {
      const names = [...subjects].map(s => subjectName(s, lang)).join(lang === 'ar' ? ' و' : ' and ');
      return `${gradeName(grade, lang)} · ${names}`;
    })
    .join(lang === 'ar' ? '؛ ' : '; ');
}
