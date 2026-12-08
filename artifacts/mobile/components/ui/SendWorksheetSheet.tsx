/**
 * The worksheet's send sheet: `SendToClassSheet` with the worksheet's wording and
 * its send call. The public props are what they were before the sheet was shared
 * with the quiz, so `worksheet.tsx` and `workspace/view.tsx` are unchanged.
 */
import React from 'react';

import { useLanguage } from '@/context/LanguageContext';
import type { WorksheetOutput } from '@/services/ai/AIService';
import { createEvaluationFromWorksheet } from '@/services/evaluations';
import { worksheetSendPayload } from '@/services/worksheetAssignment';
import { SendToClassSheet } from './SendToClassSheet';

type SheetProps = React.ComponentProps<typeof SendToClassSheet>;

type Props = {
  visible: boolean;
  worksheet: WorksheetOutput;
  /** The KB lesson the sheet was made for; without one there is nothing to file it under. */
  lessonId?: string;
  language: 'ar' | 'en';
  accent: string;
  colors: SheetProps['colors'];
  onClose: () => void;
  onSent: SheetProps['onSent'];
};

export function SendWorksheetSheet({ visible, worksheet, lessonId, language, accent, colors, onClose, onSent }: Props) {
  const { t } = useLanguage();
  return (
    <SendToClassSheet
      visible={visible}
      lessonId={lessonId}
      title={t('sendToClassTitle')}
      noLessonText={t('sendToClassNoLesson')}
      failedText={t('sendToClassFailed')}
      note={worksheet.workedExample ? t('sendToClassWorkedExampleNote') : undefined}
      accent={accent}
      colors={colors}
      send={target => createEvaluationFromWorksheet({ worksheet: worksheetSendPayload(worksheet), objectiveId: target.objectiveId, classGroupId: target.classGroupId, language })}
      onClose={onClose}
      onSent={onSent}
    />
  );
}
