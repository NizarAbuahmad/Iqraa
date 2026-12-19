/**
 * Saving a generated paper's questions to the teacher's bank: the whole paper («احفظ أسئلة الورقة في بنكي»), or one
 * question («احفظ في بنكي» on its card). Both answer with one toast, and both go through ONE latch (released in
 * `finally`), so a press while another save runs does nothing and the two actions can never overlap.
 *
 * It reads the paper and never writes to it, so saving to the bank cannot mark the paper changed or touch its saved
 * copy. A question that is saved is remembered here by lesson + position + text: pressing again says it is already
 * there without posting, and editing the text changes the key, so an edited question is a new one.
 */
import { useRef, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import type { BankSaveQuestion, PaperSkipReason, bankQuestionsFromPaper } from '@/services/questionBankFromPaper';
import { questionBankApi } from '@/services/questionBankApi.default';
import { paperSaveOutcome, savePaperQuestions } from '@/services/questionBankSavePaper';

type Plan = ReturnType<typeof bankQuestionsFromPaper>;

export function useSavePaperToBank(onToast: (message: string) => void) {
  const { t } = useLanguage();
  const latch = useRef(false);
  const [busy, setBusy] = useState(false);
  const [savedKeys, setSavedKeys] = useState<ReadonlySet<string>>(new Set());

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

  /** `key` is the question's position + text; `converted` is what the converter made of it, or why it could not. */
  const saveOne = async (lessonId: string | undefined, key: string, converted: BankSaveQuestion | PaperSkipReason) => {
    if (latch.current || !lessonId) return;
    if (typeof converted === 'string') { onToast(t('qbSaveOneCannot')); return; }
    const full = `${lessonId}\u0000${key}`;
    if (savedKeys.has(full)) { onToast(t('qbSaveOneAlready')); return; }
    latch.current = true;
    setBusy(true);
    try {
      const { created } = await questionBankApi.saveContent({ lessonId, question: converted });
      setSavedKeys(prev => new Set(prev).add(full));
      onToast(t(created ? 'qbSaveOneDone' : 'qbSaveOneAlready'));
    } catch {
      onToast(t('qbSaveOneFailed'));
    } finally {
      latch.current = false;
      setBusy(false);
    }
  };

  const isSaved = (lessonId: string | undefined, key: string) => !!lessonId && savedKeys.has(`${lessonId}\u0000${key}`);

  return { savePaper, saveOne, isSaved, busy };
}
