import React from 'react';
import { Text } from 'react-native';
import { audioSlug, type RulePick } from '@workspace/curriculum/arabic';
import { useColors } from '@/hooks/useColors';
import { TYPE } from '@/constants/theme';
import type { Stars } from '@/services/music/taps';
import { ARABIC_AUDIO_BASE_URL, ARABIC_AUDIO_REVIEWED, allClipsAudible } from '@/services/arabic/audioGate';
import { ChoiceFrame } from './ChoiceFrame';

/**
 * One rule question: the question, the lesson's one-line reminder below it (ChoiceFrame's stage), two or three big choices. A speaker on the
 * prompt's word only where that clip is approved; a speaker on each choice only when EVERY choice has an approved clip,
 * so a missing clip can never mark the answer.
 */
export function RuleView({ activity, onDone }: { activity: RulePick; onDone: (stars: Stars) => void }) {
  const colors = useColors();
  const choiceSlugs = activity.sayChoices ? activity.choices.map(audioSlug) : undefined;
  const showChoiceSpeakers = choiceSlugs !== undefined && allClipsAudible(choiceSlugs, ARABIC_AUDIO_REVIEWED, ARABIC_AUDIO_BASE_URL);
  return (
    <ChoiceFrame
      prompt={activity.prompt}
      stage={
        <Text style={{ color: colors.mutedForeground, fontSize: TYPE.caption, textAlign: 'center', writingDirection: 'rtl' }}>
          {activity.reminder}
        </Text>
      }
      choices={activity.choices}
      glyphs
      answer={activity.answer}
      onDone={onDone}
      promptSlug={activity.say ? audioSlug(activity.say) : undefined}
      choiceSlugs={showChoiceSpeakers ? choiceSlugs : undefined}
    />
  );
}
