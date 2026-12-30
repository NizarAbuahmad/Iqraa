import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GUIDE_LABELS, MANAGER_GUIDE, MANAGER_GUIDE_INTRO, MANAGER_GUIDE_TITLE } from '../managerGuide.ts';

const root = join(import.meta.dirname, '..', '..');

describe('the school manager’s guide', () => {
  it('has the five topics the spec asks for, in Arabic and English, each non-empty', () => {
    assert.deepEqual(MANAGER_GUIDE.map(s => s.id), ['code', 'seeing', 'reviewing', 'appraising', 'leaving']);
    for (const s of MANAGER_GUIDE) {
      for (const l of ['ar', 'en'] as const) {
        assert.ok(s.title[l].trim().length > 0, `${s.id} title ${l}`);
        assert.ok(s.body[l].length > 0 && s.body[l].every(p => p.trim().length > 0), `${s.id} body ${l}`);
      }
      assert.equal(s.body.ar.length, s.body.en.length, `${s.id}: both languages say the same number of things`);
    }
    assert.ok(MANAGER_GUIDE_TITLE.ar && MANAGER_GUIDE_TITLE.en && MANAGER_GUIDE_INTRO.ar && MANAGER_GUIDE_INTRO.en);
  });

  // A real string in the screen's code: on a line that is not a comment, the label FILLS a quoted string
  // (or a segment of one: after " · " or before ":"), so «Approve» does not pass on «Approved».
  const printed = (src: string, text: string) => {
    const esc = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:['"\`]|\\s·\\s)${esc}(?:['"\`]|:|\\s·\\s)`);
    return src.split('\n').some(line => {
      const t = line.trim();
      if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) return false;
      return re.test(line);
    });
  };

  it('every button or screen label it names is printed, in Arabic and English, by the screen that owns it', () => {
    const gone = GUIDE_LABELS.filter(({ label, en, file }) => {
      const src = readFileSync(join(root, file), 'utf8');
      return !printed(src, label) || !printed(src, en);
    });
    assert.deepEqual(gone, []);
  });

  it('the Arabic guide quotes every label in «», and the English guide in “”', () => {
    const ar = MANAGER_GUIDE.map(s => s.body.ar.join('\n')).join('\n');
    const en = MANAGER_GUIDE.map(s => s.body.en.join('\n')).join('\n');
    assert.deepEqual(GUIDE_LABELS.filter(({ label }) => !ar.includes(`«${label}»`)), []);
    assert.deepEqual(GUIDE_LABELS.filter(({ en: e }) => !en.includes(`“${e}”`)), []);
  });

  it('uses the brand spelling «إقرأ» and never the retired spelling in guillemets as a name', () => {
    const text = JSON.stringify([MANAGER_GUIDE, MANAGER_GUIDE_TITLE, MANAGER_GUIDE_INTRO]);
    assert.ok(MANAGER_GUIDE_INTRO.ar.includes('«إقرأ»'));
    // Built from code points: CI's brand check fails the retired spelling in guillemets in this directory's source.
    const retired = `«${String.fromCodePoint(0x0627, 0x0642, 0x0631, 0x0623)}»`;
    assert.ok(!text.includes(retired));
    assert.ok(!/\bIqraa?\b/.test(text.replace(/Iqrra/g, '')));
  });

  it('says «طلبة», never «طلاب» (ministry register)', () => {
    const text = JSON.stringify([MANAGER_GUIDE, MANAGER_GUIDE_TITLE, MANAGER_GUIDE_INTRO]);
    assert.ok(!text.includes('طلاب'));
  });

  it('claims no ranking or comparison except to deny it', () => {
    assert.ok(/ولا يرتّب التطبيق المعلمين ولا يقارن بينهم/.test(MANAGER_GUIDE_INTRO.ar));
    assert.ok(/nothing ranks one teacher against another/.test(MANAGER_GUIDE_INTRO.en));
    const rest = (l: 'ar' | 'en') => MANAGER_GUIDE.map(s => s.body[l].join(' ')).join(' ');
    assert.ok(!/ترتيب|ترتّب|مقارنة|يقارن|المتصدر/.test(rest('ar')));
    assert.ok(!/rank|leaderboard|compar|best teacher/i.test(rest('en')));
    assert.ok(!/ranks|rank/i.test(MANAGER_GUIDE_INTRO.en.replace('nothing ranks one teacher against another', '')));
  });
});
