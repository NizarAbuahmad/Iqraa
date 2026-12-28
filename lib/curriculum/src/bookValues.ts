// bookValues.ts — WRITTEN BY scripts/extract_book_values.py; do not edit by hand.
export interface BookValueLine { value: string; how: string; page: number; source: string }
export const BOOK_VALUES: Readonly<Record<string, readonly BookValueLine[]>> = {};
