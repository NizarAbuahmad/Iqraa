/**
 * How an activity's type reads to a teacher.
 *
 * `ActivityOutput.activityType` is stored as the id the form sent — `group`,
 * `hands-on` — and both the Activity screen's result view and the workspace
 * viewer printed it raw, so an otherwise fully Arabic activity had the word
 * "group" in its meta row. The generator forms already had the translations;
 * nothing carried them back to the output.
 */
import type { TranslationKey } from '@/services/i18n';

// APPEND only: positions are persisted in formState and route URLs
// (`activityTypeIdx`), so inserting would reopen saved links on another type.
export const ACTIVITY_TYPE_IDS = [
  'individual', 'group', 'discussion', 'hands-on', 'game',
  'debate', 'role-play', 'presentation', 'peer-teaching', 'think-pair-share',
  'press-conference', 'gallery-walk', 'fishbowl', 'numbered-heads', 'reciprocal', 'jigsaw', 'inside-outside', 'solution-chain', 'say-it-back',
] as const;

export type ActivityTypeId = typeof ACTIVITY_TYPE_IDS[number];

export const ACTIVITY_TYPE_LABEL_KEY: Record<ActivityTypeId, TranslationKey> = {
  individual: 'activityTypeIndividual',
  group: 'activityTypeGroup',
  discussion: 'activityTypeDiscussion',
  'hands-on': 'activityTypeHandsOn',
  game: 'activityTypeGame',
  debate: 'activityTypeDebate',
  'role-play': 'activityTypeRolePlay',
  presentation: 'activityTypePresentation',
  'peer-teaching': 'activityTypePeerTeaching',
  'think-pair-share': 'activityTypeThinkPairShare',
  'press-conference': 'activityTypePressConference',
  'gallery-walk': 'activityTypeGalleryWalk',
  fishbowl: 'activityTypeFishbowl',
  'numbered-heads': 'activityTypeNumberedHeads',
  reciprocal: 'activityTypeReciprocal',
  jigsaw: 'activityTypeJigsaw',
  'inside-outside': 'activityTypeInsideOutside',
  'solution-chain': 'activityTypeSolutionChain',
  'say-it-back': 'activityTypeSayItBack',
};

/**
 * Types the generator can produce that the picker deliberately does not offer.
 *
 * `warmup` is the lesson flow's opening retrieval step — a real activity type
 * with its own blueprint, but not something a teacher picks on the Activity
 * screen. Kept out of `ACTIVITY_TYPE_IDS` (which drives the picker, and whose
 * positions are persisted in formState and route URLs) and labelled here, so a
 * saved warm-up viewed in the workspace does not show the latin word "warmup"
 * in an otherwise Arabic meta row.
 */
const EXTRA_TYPE_LABEL_KEY: Record<string, TranslationKey> = {
  warmup: 'activityTypeWarmup',
};

/**
 * The label for a stored activity type.
 *
 * Falls back to the raw value rather than to a placeholder: with live AI the
 * generator can return a type the form never offered, and showing what it
 * actually said beats showing "—" or, worse, silently calling it a group
 * activity. Empty input gives an empty string, so callers can skip the row.
 */
export function activityTypeLabel(
  activityType: string | null | undefined,
  t: (key: TranslationKey, ...args: any[]) => string,
): string {
  const raw = (activityType ?? '').trim();
  if (!raw) return '';
  const key = ACTIVITY_TYPE_LABEL_KEY[raw as ActivityTypeId] ?? EXTRA_TYPE_LABEL_KEY[raw];
  return key ? t(key) : raw;
}
