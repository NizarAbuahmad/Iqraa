/**
 * Saving a generated paper's questions to the teacher's bank: the whole paper («احفظ أسئلة الورقة في بنكي»), or one
 * question («احفظ في بنكي» on its card). Both answer with one toast, and both go through ONE latch (released in
 * `finally`), so a press while another save runs does nothing and the two actions can never overlap.
 *
 * It reads the paper and never writes to it, so saving to the bank cannot mark the paper changed or touch its saved
 * copy. A question that is saved (one at a time, or as part of the whole paper) is remembered here by lesson + its key
 * (position, text, answer, options): pressing again says it is already there without posting, and editing any of those
 * changes the key, so an edited question is a new one.
 */
import { useRef, useState } from 'react';
import { useLanguage } from '@/context/LanguageContext';
import type { BankSaveQuestion, PaperSkipReason, bankQuestionsFromPaper } from '@/services/questionBankFromPaper';
import { questionBankApi } from '@/services/questionBankApi.default';
import { isPermanentRejection, paperSaveOutcome, savePaperQuestions } from '@/services/questionBankSavePaper';

type Plan = ReturnType<typeof bankQuestionsFromPaper>;

export function useSavePaperToBank(onToast: (message: string) => void) {
  const { t } = useLanguage();
  const latch = useRef(false);
  const [busy, setBusy] = useState(false);
  const [savedKeys, setSavedKeys] = useState<ReadonlySet<string>>(new Set());

  // The plan, the lesson id and the keys are the ones taken at press time: a picker moved or a paper regenerated while
  // the saves run cannot change what is being saved or what is marked saved. `keyOf` maps a question's position on the
  // paper to its saved-state key.
  const savePaper = async (lessonId: string | undefined, plan: Plan, keyOf: (index: number) => string) => {
    if (latch.current || !lessonId) return;
    latch.current = true;
    setBusy(true);
    try {
      const keys = plan.questions.map(q => `${lessonId}\u0000${keyOf(q.index)}`);
      const done: string[] = [];
      const counts = await savePaperQuestions(
        plan.questions,
        question => questionBankApi.saveContent({ lessonId, question }),
        position => { done.push(keys[position]!); },
      );
      if (done.length > 0) setSavedKeys(prev => new Set([...prev, ...done]));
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
    } catch (e) {
      // A refusal the server will give again is not a failure to retry: the question cannot go in the bank.
      onToast(t(isPermanentRejection(e) ? 'qbSaveOneCannot' : 'qbSaveOneFailed'));
    } finally {
      latch.current = false;
      setBusy(false);
    }
  };

  const isSaved = (lessonId: string | undefined, key: string) => !!lessonId && savedKeys.has(`${lessonId}\u0000${key}`);

  return { savePaper, saveOne, isSaved, busy };
}
