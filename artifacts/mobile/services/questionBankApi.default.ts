/**
 * The real client, bound to `apiFetch`. Kept apart from `questionBankApi.ts` because `apiClient` pulls in
 * react-native and secure storage at module scope, which `node --test` cannot load.
 */
import { apiFetch } from './apiClient.ts';
import { makeQuestionBankApi } from './questionBankApi.ts';

export const questionBankApi = makeQuestionBankApi({ apiFetch });
