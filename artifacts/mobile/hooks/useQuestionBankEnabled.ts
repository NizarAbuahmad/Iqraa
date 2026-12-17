/**
 * Whether to show the question bank: the server has it switched on AND the
 * signed-in user is a teacher. A parent or student never sees it, whatever the
 * server says, and an unreachable server hides it (`fetchFeatures` fails closed).
 */
import { isTeacherRole, useAuth } from '@/context/AuthContext';
import { useQuestionBankFeature } from '@/services/features';

export function useQuestionBankEnabled(): boolean {
  const { user } = useAuth();
  const featureOn = useQuestionBankFeature();
  return featureOn && isTeacherRole(user?.role);
}
