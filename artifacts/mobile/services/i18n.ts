/**
 * Bilingual strings for Iqra app (Arabic / English).
 * Default language: Arabic (ar).
 * Usage: const { t } = useLanguage(); then t('key')
 */


import { ar } from './locales/ar.ts';
import { en } from './locales/en.ts';
import type { Lang } from './locales/counts.ts';

export {
  type Lang,
  arCountStudents, enCountStudents, countStudents,
  arCountClasses, enCountClasses, countClasses,
  arCountMaterials, countMaterials,
  arCountSeconds, countSeconds,
} from './locales/counts.ts';

const translations = { ar, en } as const;


export type TranslationKey = keyof typeof translations.en;
export type Translations = typeof translations.en;

export function getT(lang: Lang): (key: TranslationKey, ...args: any[]) => string {
  const dict = translations[lang] as any;
  return (key: TranslationKey, ...args: any[]) => {
    const val = dict[key];
    if (typeof val === 'function') return val(...args);
    return val ?? key;
  };
}

export default translations;
