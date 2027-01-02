/**
 * A web address is copied to analytics and screen recording whatever the
 * on-screen masking does (Contentsquare collects the query string by default),
 * so a name, an email or a join code must not be in one.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { installContentsquare, type ContentsquareWindow } from '../contentsquare.ts';
import { getHandoff, setHandoff } from '../handoff.ts';
import { analyticsPath } from '../screenTracking.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..') + sep;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('no personal data in a route', () => {
  it('no screen navigates with a name or an email in the params or the query', () => {
    const inParams = /params:\s*\{[^}\n]*\b(studentName|displayName|email)\b/;
    const inQuery = /[?&](studentName|name|email)=\$\{/;
    const found = ['app', 'components']
      .flatMap((d) => sources(join(ROOT, d)))
      .flatMap((file) =>
        readFileSync(file, 'utf8')
          .split('\n')
          .flatMap((line, i) => (inParams.test(line) || inQuery.test(line) ? [`${file.slice(ROOT.length)}:${i + 1}`] : [])),
      );
    assert.deepEqual(found, []);
  });

  it('hands a value to the next screen in memory', () => {
    setHandoff('verify-email', 'someone@example.com');
    assert.equal(getHandoff('verify-email'), 'someone@example.com');
    assert.equal(getHandoff('never-set'), '');
  });
});

describe('analyticsPath', () => {
  it('hides the join code in an exam or live-game path', () => {
    assert.equal(analyticsPath('/take/ABC234'), '/take/code');
    assert.equal(analyticsPath('/live/XY12ZQ'), '/live/code');
  });
  it('leaves other paths alone', () => {
    for (const p of ['/', '/live', '/workspace', '/classes/c1/student/s1']) assert.equal(analyticsPath(p), p);
  });
});

describe('the Contentsquare tag', () => {
  it('is told to replace the query string and the join code before it loads', () => {
    const win: ContentsquareWindow = {};
    installContentsquare('68a876b193165', win, {
      createElement: () => ({ async: false, src: '' }),
      head: { appendChild: () => {} },
      body: { setAttribute: () => {} },
    }, '/take/ABC234');
    assert.deepEqual(win._uxa, [['setPath', '/take/code'], ['setQuery', '?hidden']]);
  });
});
