/**
 * AsyncStorage I/O for the post-result feedback pop-up. The keys and the rules
 * live in `feedbackPrompt.ts` (the file `node --test` can load); this only binds
 * them to the device store, in the shape of `tourStorage.ts`.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isPromptOff, setPromptOff } from './feedbackPrompt.ts';

export const isFeedbackPromptOff = (userId: string): Promise<boolean> => isPromptOff(AsyncStorage, userId);

export const setFeedbackPromptOff = (userId: string, off: boolean): Promise<void> =>
  setPromptOff(AsyncStorage, userId, off);
