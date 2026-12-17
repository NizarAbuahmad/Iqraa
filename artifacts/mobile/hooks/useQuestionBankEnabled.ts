/**
 * Whether to show the question bank: the server has it switched on AND the
 * signed-in user is a teacher. A parent or student never sees it, whatever the
 * server says, and an unreachable server hides it (`fetchFeatures` fails closed).
 */
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { useQuestionBankFeatureStatus } from '@/services/features';

export function useQuestionBankEnabled(): boolean {
  return useQuestionBankStatus().enabled;
}

/** `loading` is true until the features answer (and until the signed-in user is known): show nothing yet, not «not available». */
export function useQuestionBankStatus(): { enabled: boolean; loading: boolean; failed: boolean; retry: () => void } {
  const { user, isLoading: authLoading } = useAuth();
  const { on, loading, failed, retry } = useQuestionBankFeatureStatus();
  return { enabled: on && isTeacherRole(user?.role), loading: loading || authLoading, failed, retry };
}
