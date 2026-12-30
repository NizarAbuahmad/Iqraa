/**
 * One tap from "the class missed X" to a warm-up on X, saved and opened on the
 * activity screen. Shared by the results screen's «what the class missed» card
 * and the remedial plan. Built on the objective's own lesson so the offline
 * generator (which picks by topic) actually changes what it serves.
 */
import { useState } from 'react';
import { router } from 'expo-router';
import { buildGapWarmupRequest, lessonPickerParams, lessonPrepPickerIndices } from '@/services/lessonPrep';
import { remoteAIService as aiService } from '@/services/ai/RemoteAIService';
import { saveItem } from '@/services/workspace';
import { ACTIVITY_TYPE_IDS } from '@/constants/activityType';

export function useGapWarmup(lang: 'ar' | 'en', failedText: string): {
  /** The objective whose warm-up is being made, or null. */
  busyId: string | null;
  error: string;
  start: (objectiveId: string) => Promise<void>;
} {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const start = async (objectiveId: string) => {
    const gap = buildGapWarmupRequest(objectiveId, lang);
    if (!gap) return;
    setBusyId(objectiveId); setError('');
    try {
      const out = await aiService.generateActivity(gap.request);
      const { gradeIdx, subjectIdx } = lessonPrepPickerIndices(gap.context);
      const topic = gap.context.topic;
      const saved = await saveItem({
        type: 'activity',
        title: lang === 'ar' ? `تهيئة: ${topic}` : `Warm-up: ${topic}`,
        subject: gap.context.subjectName,
        grade: gap.context.gradeName,
        topic,
        language: lang,
        content: JSON.stringify(out),
        formState: {
          gradeIdx, subjectIdx, topic,
          activityTypeIdx: ACTIVITY_TYPE_IDS.indexOf('group'),
          // The form's shortest length (20 min) — it has no 8-minute option.
          durationIdx: 0,
          objective: '',
        },
      });
      // ponytail: Regenerate on the activity screen rebuilds this as a plain
      // 20-minute group activity — its form has no warm-up slot. Add a `variant=warmup`
      // route param there if teachers turn out to regenerate warm-ups.
      router.push({
        pathname: '/ai-tools/activity',
        params: { savedId: saved.id, topic, ...lessonPickerParams(gap.context.lessonId, lang) },
      });
    } catch {
      setError(failedText);
    } finally {
      setBusyId(null);
    }
  };
  return { busyId, error, start };
}
