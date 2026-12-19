/**
 * «احفظ أسئلة الورقة في بنكي» on a generator result: one press saves every question of the paper on screen that
 * the bank can hold, one at a time, and answers with one toast.
 *
 * It reads the paper and never writes to it, so saving to the bank cannot mark the paper changed or touch its saved
 * copy. One latch covers the whole run (released in `finally`), so a second press while it runs does nothing.
 */
import { useRef, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import type { bankQuestionsFromPaper } from '@/services/questionBankFromPaper';
import { questionBankApi } from '@/services/questionBankApi.default';
import { paperSaveOutcome, savePaperQuestions } from '@/services/questionBankSavePaper';

type Plan = ReturnType<typeof bankQuestionsFromPaper>;

export function useSavePaperToBank(onToast: (message: string) => void) {
  const { t } = useLanguage();
  const latch = useRef(false);
  const [busy, setBusy] = useState(false);

  // The plan and the lesson id are the ones passed at press time: a picker moved or a paper regenerated while the
  // saves run cannot change what is being saved.
  const savePaper = async (lessonId: string | undefined, plan: Plan) => {
    if (latch.current || !lessonId) return;
    latch.current = true;
    setBusy(true);
    try {
      const counts = await savePaperQuestions(plan.questions, question => questionBankApi.saveContent({ lessonId, question }));
      const outcome = paperSaveOutcome(counts, plan.skipped.length);
      if (outcome.kind === 'none') onToast(t('qbSavePaperNone'));
      else if (outcome.kind === 'failed') onToast(t('qbSavePaperFailed'));
      else onToast(t('qbSavePaperDone', outcome.saved, outcome.already, outcome.skipped, outcome.failed));
    } catch {
      onToast(t('qbSavePaperFailed'));
    } finally {
      latch.current = false;
      setBusy(false);
    }
  };

  return { savePaper, busy };
}
