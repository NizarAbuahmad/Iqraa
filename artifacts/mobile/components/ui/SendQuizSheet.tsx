/**
 * The quiz's send sheet: `SendToClassSheet` with the quiz's wording and its send
 * call. A quiz on several lessons has no single objective to file it under, so
 * the caller passes no `lessonId` for one and the sheet says why.
 */
import React from 'react';

import { useLanguage } from '@/context/LanguageContext';
import type { QuizOutput } from '@/services/ai/AIService';
import { createEvaluationFromQuiz } from '@/services/evaluations';
import { quizSendPayload } from '@/services/quizAssignment';
import { SendToClassSheet } from './SendToClassSheet';

type SheetProps = React.ComponentProps<typeof SendToClassSheet>;

type Props = {
  visible: boolean;
  quiz: QuizOutput;
  /** The one KB lesson the quiz was made for; undefined for a wide-scope quiz. */
  lessonId?: string;
  language: 'ar' | 'en';
  accent: string;
  colors: SheetProps['colors'];
  onClose: () => void;
  onSent: SheetProps['onSent'];
};

export function SendQuizSheet({ visible, quiz, lessonId, language, accent, colors, onClose, onSent }: Props) {
  const { t } = useLanguage();
  return (
    <SendToClassSheet
      visible={visible}
      lessonId={lessonId}
      title={t('sendQuizTitle')}
      noLessonText={t('sendQuizNoLesson')}
      failedText={t('sendQuizFailed')}
      accent={accent}
      colors={colors}
      send={target => createEvaluationFromQuiz({ quiz: quizSendPayload(quiz), objectiveId: target.objectiveId, classGroupId: target.classGroupId, language })}
      onClose={onClose}
      onSent={onSent}
    />
  );
}
