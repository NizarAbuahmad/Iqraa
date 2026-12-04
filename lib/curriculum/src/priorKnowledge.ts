/**
 * A unit's «تعلمت سابقًا» — what the book says a student should already know
 * before the unit starts — keyed by the unit's KB id.
 *
 * ## Why this exists
 *
 * The lesson plan's and the worksheet's prior-knowledge review («مراجعة
 * المعارف السابقة») read this list. The app used to look it up through the two
 * Grade 10 maths catalogs only, so every other book that prints the box —
 * Grade 10 chemistry, maths for grades 4–9, science for grades 7–8 — had the
 * option greyed out as "unavailable" while the data sat in its JSON file.
 *
 * Keyed by UNIT id, not lesson id: the box is printed per unit, and a KB lesson
 * always carries its `unitId`, so no lesson title is ever re-derived (see
 * CLAUDE.md, «A lesson title does not identify a lesson»).
 *
 * `priorKnowledge.test.ts` scans `data/` and fails when a curriculum file whose
 * units carry `prior_knowledge` is missing from `SOURCES` — add the new book
 * here, never in the app.
 */

import { unitKbId } from './curriculumIds.ts';
import { nccdG10MathSem1, nccdSem1UnitKbId } from './catalogs/g10MathSem1.ts';
import { nccdG10MathSem2, nccdUnitKbId } from './catalogs/g10MathSem2.ts';
import { nccdG10ChemSem1, chemSem1UnitKbId } from './catalogs/g10ChemSem1.ts';
import { nccdG10ChemSem2, chemSem2UnitKbId } from './catalogs/g10ChemSem2.ts';
import { nccdG4MathSem1, g4MathSem1UnitKbId } from './catalogs/g4MathSem1.ts';
import { nccdG4MathSem2, g4MathSem2UnitKbId } from './catalogs/g4MathSem2.ts';
import { nccdG5MathSem1, g5MathSem1UnitKbId } from './catalogs/g5MathSem1.ts';
import { nccdG5MathSem2, g5MathSem2UnitKbId } from './catalogs/g5MathSem2.ts';
import { nccdG6MathSem1, g6MathSem1UnitKbId } from './catalogs/g6MathSem1.ts';
import { nccdG6MathSem2, g6MathSem2UnitKbId } from './catalogs/g6MathSem2.ts';
import { nccdG7MathSem1, g7MathSem1UnitKbId } from './catalogs/g7MathSem1.ts';
import { nccdG7MathSem2, g7MathSem2UnitKbId } from './catalogs/g7MathSem2.ts';
import { nccdG7ScienceSem1, g7ScienceSem1UnitKbId } from './catalogs/g7ScienceSem1.ts';
import { nccdG7ScienceSem2, g7ScienceSem2UnitKbId } from './catalogs/g7ScienceSem2.ts';
import { nccdG7DigitalSem1, g7DigitalSem1UnitKbId } from './catalogs/g7DigitalSem1.ts';
import { nccdG8MathSem1, g8MathSem1UnitKbId } from './catalogs/g8MathSem1.ts';
import { nccdG8MathSem2, g8MathSem2UnitKbId } from './catalogs/g8MathSem2.ts';
import { nccdG8ScienceSem1, g8ScienceSem1UnitKbId } from './catalogs/g8ScienceSem1.ts';
import { nccdG8ScienceSem2, g8ScienceSem2UnitKbId } from './catalogs/g8ScienceSem2.ts';
import { nccdG9MathSem1, g9MathSem1UnitKbId } from './catalogs/g9MathSem1.ts';
import { nccdG9MathSem2, g9MathSem2UnitKbId } from './catalogs/g9MathSem2.ts';
import {
  AGRICULTURE_SCOPE,
  COMMERCE_SCOPE,
  HOSPITALITY_SCOPE,
  INDUSTRY_SCOPE,
} from './catalogs/g10EnglishVocational.ts';
import commerceRaw from './data/iqra_curriculum_g10_english_commerce.json' with { type: 'json' };
import agricultureRaw from './data/iqra_curriculum_g10_english_agriculture.json' with { type: 'json' };
import hospitalityRaw from './data/iqra_curriculum_g10_english_hospitality.json' with { type: 'json' };
import industryRaw from './data/iqra_curriculum_g10_english_industry.json' with { type: 'json' };

type UnitWithPrior = { id: string; prior_knowledge?: string[] | null };
type PriorSource = {
  /** The data file's name, so the test can tell which files are covered. */
  file: string;
  units: readonly UnitWithPrior[];
  unitKbId: (jsonUnitId: string) => string;
};

const units = (raw: unknown): readonly UnitWithPrior[] =>
  (raw as { units: UnitWithPrior[] }).units;

export const PRIOR_KNOWLEDGE_SOURCES: readonly PriorSource[] = [
  { file: 'iqra_curriculum_g10_math_sem1.json', units: units(nccdG10MathSem1), unitKbId: nccdSem1UnitKbId },
  { file: 'iqra_curriculum_g10_math_sem2.json', units: units(nccdG10MathSem2), unitKbId: nccdUnitKbId },
  { file: 'iqra_curriculum_g10_chem_sem1.json', units: units(nccdG10ChemSem1), unitKbId: chemSem1UnitKbId },
  { file: 'iqra_curriculum_g10_chem_sem2.json', units: units(nccdG10ChemSem2), unitKbId: chemSem2UnitKbId },
  { file: 'iqra_curriculum_g4_math_sem1.json', units: units(nccdG4MathSem1), unitKbId: g4MathSem1UnitKbId },
  { file: 'iqra_curriculum_g4_math_sem2.json', units: units(nccdG4MathSem2), unitKbId: g4MathSem2UnitKbId },
  { file: 'iqra_curriculum_g5_math_sem1.json', units: units(nccdG5MathSem1), unitKbId: g5MathSem1UnitKbId },
  { file: 'iqra_curriculum_g5_math_sem2.json', units: units(nccdG5MathSem2), unitKbId: g5MathSem2UnitKbId },
  { file: 'iqra_curriculum_g6_math_sem1.json', units: units(nccdG6MathSem1), unitKbId: g6MathSem1UnitKbId },
  { file: 'iqra_curriculum_g6_math_sem2.json', units: units(nccdG6MathSem2), unitKbId: g6MathSem2UnitKbId },
  { file: 'iqra_curriculum_g7_math_sem1.json', units: units(nccdG7MathSem1), unitKbId: g7MathSem1UnitKbId },
  { file: 'iqra_curriculum_g7_math_sem2.json', units: units(nccdG7MathSem2), unitKbId: g7MathSem2UnitKbId },
  { file: 'iqra_curriculum_g7_science_sem1.json', units: units(nccdG7ScienceSem1), unitKbId: g7ScienceSem1UnitKbId },
  { file: 'iqra_curriculum_g7_science_sem2.json', units: units(nccdG7ScienceSem2), unitKbId: g7ScienceSem2UnitKbId },
  { file: 'iqra_curriculum_g7_digital_sem1.json', units: units(nccdG7DigitalSem1), unitKbId: g7DigitalSem1UnitKbId },
  { file: 'iqra_curriculum_g8_math_sem1.json', units: units(nccdG8MathSem1), unitKbId: g8MathSem1UnitKbId },
  { file: 'iqra_curriculum_g8_math_sem2.json', units: units(nccdG8MathSem2), unitKbId: g8MathSem2UnitKbId },
  { file: 'iqra_curriculum_g8_science_sem1.json', units: units(nccdG8ScienceSem1), unitKbId: g8ScienceSem1UnitKbId },
  { file: 'iqra_curriculum_g8_science_sem2.json', units: units(nccdG8ScienceSem2), unitKbId: g8ScienceSem2UnitKbId },
  { file: 'iqra_curriculum_g9_math_sem1.json', units: units(nccdG9MathSem1), unitKbId: g9MathSem1UnitKbId },
  { file: 'iqra_curriculum_g9_math_sem2.json', units: units(nccdG9MathSem2), unitKbId: g9MathSem2UnitKbId },
  { file: 'iqra_curriculum_g10_english_commerce.json', units: units(commerceRaw), unitKbId: id => unitKbId(COMMERCE_SCOPE, id) },
  { file: 'iqra_curriculum_g10_english_agriculture.json', units: units(agricultureRaw), unitKbId: id => unitKbId(AGRICULTURE_SCOPE, id) },
  { file: 'iqra_curriculum_g10_english_hospitality.json', units: units(hospitalityRaw), unitKbId: id => unitKbId(HOSPITALITY_SCOPE, id) },
  { file: 'iqra_curriculum_g10_english_industry.json', units: units(industryRaw), unitKbId: id => unitKbId(INDUSTRY_SCOPE, id) },
];

let index: Map<string, readonly string[]> | null = null;

function buildIndex(): Map<string, readonly string[]> {
  const map = new Map<string, readonly string[]>();
  for (const source of PRIOR_KNOWLEDGE_SOURCES) {
    for (const unit of source.units) {
      const list = (unit.prior_knowledge ?? []).map(s => s.trim()).filter(Boolean);
      if (list.length > 0) map.set(source.unitKbId(unit.id), list);
    }
  }
  return map;
}

/**
 * The unit's prior-knowledge list as the book prints it, or [] when the book
 * prints none. Never fabricated: an empty list means "nothing to review", and
 * the generator screens grey the option out.
 */
export function getPriorKnowledgeForUnit(unitKbIdValue: string | null | undefined): string[] {
  if (!unitKbIdValue) return [];
  index ??= buildIndex();
  return [...(index.get(unitKbIdValue) ?? [])];
}

/**
 * An id for one prior-knowledge concept, used as a readiness-check question's
 * `objectiveId` (`evaluation_questions.objective_id`, free text).
 *
 * The concepts are not curriculum objectives — they come from earlier grades —
 * so tagging a readiness question with one of the lesson's own objectives would
 * report "the class is weak on objective X" before X was taught. A `prior:` id
 * keeps them apart and still lets the class-results code (`aggregateClass`)
 * rank concepts by what the class missed. `resolvePriorObjective` turns it back
 * into the concept's text for display.
 */
export const PRIOR_OBJECTIVE_PREFIX = 'prior:';

export function priorObjectiveId(unitKbIdValue: string, index: number): string {
  return `${PRIOR_OBJECTIVE_PREFIX}${unitKbIdValue}:${index}`;
}

export function isPriorObjectiveId(id: string): boolean {
  return id.startsWith(PRIOR_OBJECTIVE_PREFIX);
}

/** The unit, index and concept text a `prior:` id names, or null if it names none. */
export function resolvePriorObjective(
  id: string,
): { unitId: string; index: number; text: string } | null {
  if (!isPriorObjectiveId(id)) return null;
  const rest = id.slice(PRIOR_OBJECTIVE_PREFIX.length);
  const cut = rest.lastIndexOf(':');
  if (cut <= 0) return null;
  const unitId = rest.slice(0, cut);
  const indexText = rest.slice(cut + 1);
  if (!/^\d+$/.test(indexText)) return null;
  const index = Number(indexText);
  const text = getPriorKnowledgeForUnit(unitId)[index];
  return text ? { unitId, index, text } : null;
}

/** Every unit id that has a list — for tests. */
export function unitsWithPriorKnowledge(): string[] {
  index ??= buildIndex();
  return [...index.keys()];
}
