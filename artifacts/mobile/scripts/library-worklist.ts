/**
 * Writes the staff worklist of lessons with no premade practice sheet as a CSV.
 *
 *   pnpm --filter @workspace/mobile run library:worklist -- out.csv
 *
 * It cannot see staff uploads (they live in the production database), so check
 * a lesson's chip on /admin/library before filing it. See `services/libraryWorklist.ts`.
 */
import { writeFileSync } from 'node:fs';
import { getSubjectsForGrade, getVisibleGrades } from '@workspace/curriculum';
import { allPremade, loadPremade } from '@workspace/curriculum/premade';
import { getLessonsForUnit, getUnitsForSubjectGrade } from '../services/knowledgeBase.ts';
import { worklistCsv, worklistRows, type WorklistLesson } from '../services/libraryWorklist.ts';

const out = process.argv[2];
if (!out) {
  console.error('usage: library:worklist -- <out.csv>');
  process.exit(1);
}

await loadPremade();
const covered = new Set(allPremade().map(s => s.lessonId).filter((id): id is string => !!id));

const lessons: WorklistLesson[] = [];
for (const g of getVisibleGrades()) {
  for (const s of getSubjectsForGrade(g.id)) {
    for (const u of getUnitsForSubjectGrade(s.id, g.id)) {
      for (const l of getLessonsForUnit(u.id)) {
        lessons.push({
          gradeId: g.id,
          subjectId: s.id,
          gradeName: g.nameAr ?? g.id,
          subjectName: s.nameAr ?? s.id,
          unitName: u.titleAr ?? u.id,
          lessonName: l.titleAr,
          lessonId: l.id,
        });
      }
    }
  }
}

writeFileSync(out, worklistCsv(lessons, covered));
const rows = worklistRows(lessons, covered);
console.log(`${rows.length} lessons with no sheet (${rows.filter(r => r.priority === 1).length} at priority 1) -> ${out}`);
