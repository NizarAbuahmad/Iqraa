/** The real admin client, bound to `apiFetch` (kept apart because `apiClient` loads react-native at module scope). */
import { apiFetch } from './apiClient.ts';
import { makeQuestionBankAdminApi } from './questionBankAdmin.ts';

export const questionBankAdminApi = makeQuestionBankAdminApi({ apiFetch });
