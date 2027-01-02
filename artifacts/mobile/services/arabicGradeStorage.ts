import AsyncStorage from '@react-native-async-storage/async-storage';
import { arabicGradeKey, parseGrade, type ArabicGradeChoice } from './arabic/grade.ts';

/** The grade the hub last showed; Grade 1 when nothing (or nothing readable) is stored. */
export async function loadArabicGrade(accountId: string): Promise<ArabicGradeChoice> {
  try {
    return parseGrade(await AsyncStorage.getItem(arabicGradeKey(accountId)));
  } catch {
    return 1;
  }
}

export async function saveArabicGrade(accountId: string, grade: ArabicGradeChoice): Promise<void> {
  try {
    await AsyncStorage.setItem(arabicGradeKey(accountId), String(grade));
  } catch {
    // A grade that cannot be remembered just opens on Grade 1 next time.
  }
}
