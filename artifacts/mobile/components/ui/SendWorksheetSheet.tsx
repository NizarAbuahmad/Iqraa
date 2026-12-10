/**
 * The worksheet's send sheet: `SendToClassSheet` with the worksheet's wording and
 * its send call. The public props are what they were before the sheet was shared
 * with the quiz, so `worksheet.tsx` and `workspace/view.tsx` are unchanged.
 */
import React, { useMemo } from 'react';

import { useLanguage } from '@/context/LanguageContext';
import type { WorksheetOutput } from '@/services/ai/AIService';
import { createEvaluationFromWorksheet } from '@/services/evaluations';
import { paperOnlyCount, worksheetSendPayload } from '@/services/worksheetAssignment';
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
  const paperOnly = useMemo(() => paperOnlyCount(worksheet), [worksheet]);
  // Nothing left to send when every question is a drawing.
  const nothingToSend = useMemo(() => worksheetSendPayload(worksheet).sections.length === 0, [worksheet]);
  return (
    <SendToClassSheet
      visible={visible}
      lessonId={lessonId}
      title={t('sendToClassTitle')}
      noLessonText={t('sendToClassNoLesson')}
      failedText={t('sendToClassFailed')}
      notes={[
        worksheet.workedExample ? t('sendToClassWorkedExampleNote') : undefined,
        paperOnly > 0 ? t('sendToClassPaperOnly', paperOnly) : undefined,
      ]}
      disableSend={nothingToSend}
      accent={accent}
      colors={colors}
      send={target => createEvaluationFromWorksheet({ worksheet: worksheetSendPayload(worksheet), objectiveId: target.objectiveId, classGroupId: target.classGroupId, language })}
      onClose={onClose}
      onSent={onSent}
    />
  );
}
