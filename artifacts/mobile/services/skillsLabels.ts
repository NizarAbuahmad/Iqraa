/**
 * What the Skills Corner shows for a skill, a group size and a success level.
 * Pure: no react-native import, so `node --test` can load it.
 */
import type { GroupMode, RoutineAction, SkillFamilyId, SkillId } from '@workspace/curriculum/skills';
import type { TranslationKey } from './i18n.ts';
import { toArabicDigits } from './labFormat.ts';

type IoniconName =
  | 'search-outline'
  | 'help-circle-outline'
  | 'shield-checkmark-outline'
  | 'git-compare-outline'
  | 'color-palette-outline'
  | 'people-outline';

export const SKILL_LABEL: Record<SkillId, TranslationKey> = {
  'check-ai': 'skillCheckAi',
  'ask-well': 'skillAskWell',
  'honest-ai': 'skillHonestAi',
  critical: 'skillCritical',
  creative: 'skillCreative',
  communicate: 'skillCommunicate',
};

export const SKILL_ICON: Record<SkillId, IoniconName> = {
  'check-ai': 'search-outline',
  'ask-well': 'help-circle-outline',
  'honest-ai': 'shield-checkmark-outline',
  critical: 'git-compare-outline',
  creative: 'color-palette-outline',
  communicate: 'people-outline',
};

export const GROUP_LABEL: Record<GroupMode, TranslationKey> = {
  individual: 'skillsGroupIndividual',
  pairs: 'skillsGroupPairs',
  groups: 'skillsGroupGroups',
  class: 'skillsGroupClass',
};

/** What the class does on the board, said on the card: twelve cards that all «think» look the same. */
export const ACTION_LABEL: Record<RoutineAction, TranslationKey> = {
  find: 'skillsActionFind',
  vote: 'skillsActionVote',
  sort: 'skillsActionSort',
  pick: 'skillsActionPick',
  ideas: 'skillsActionIdeas',
};

export const FAMILY_LABEL: Record<SkillFamilyId, { title: TranslationKey; hint: TranslationKey }> = {
  'with-ai': { title: 'skillsFamilyWithAi', hint: 'skillsFamilyWithAiHint' },
  human: { title: 'skillsFamilyHuman', hint: 'skillsFamilyHumanHint' },
};

export const LEVEL_LABEL = ['skillsLevel1', 'skillsLevel2', 'skillsLevel3'] as const satisfies readonly TranslationKey[];

/** Digits in the reader's script. Display only. */
export function localDigits(s: string, lang: 'ar' | 'en'): string {
  return lang === 'ar' ? toArabicDigits(s) : s;
}
