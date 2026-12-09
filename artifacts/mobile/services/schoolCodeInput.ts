/**
 * What a teacher types into «رمز المدرسة». The server is the judge
 * (api-server lib/schoolCode.ts); this only spares a round trip for a code typed
 * on an Arabic keyboard, where the digits arrive as ٠–٩ or ۰–۹.
 */
export const SCHOOL_CODE_LENGTH = 8;

const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN = '۰۱۲۳۴۵۶۷۸۹';

export function cleanSchoolCode(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const a = ARABIC_INDIC.indexOf(ch);
    const p = PERSIAN.indexOf(ch);
    if (a >= 0) out += String(a);
    else if (p >= 0) out += String(p);
    else if (ch !== ' ' && ch !== '-' && ch.trim() !== '') out += ch.toUpperCase();
  }
  return out.slice(0, SCHOOL_CODE_LENGTH);
}

export function isCompleteSchoolCode(code: string): boolean {
  return code.length === SCHOOL_CODE_LENGTH;
}
