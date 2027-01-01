// The Grade 1 reading books (public/reading-books/): their CSP and the back button's one rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isInsideBook, READING_BOOKS_PATH } from '../readingBooks.ts';

const PUBLIC = join(import.meta.dirname, '..', '..', 'public');
const BOOKS = join(PUBLIC, 'reading-books');
const slugs = readdirSync(BOOKS, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name);
const read = (path: string) => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n');

test('the library page links to all six books, and each is there', () => {
  const linked = [...read(join(BOOKS, 'index.html')).matchAll(/href="([^"/]+)\/index\.html"/g)].map(m => m[1]);
  assert.deepEqual(linked.sort(), [...slugs].sort());
  assert.equal(slugs.length, 6);
  for (const slug of slugs) assert.ok(existsSync(join(BOOKS, slug, 'index.html')), slug);
});

test('every inline script in a book is allowed by its hash in _headers', () => {
  const block = read(join(PUBLIC, '_headers')).split('\n/reading-books/*\n')[1]?.split('\n\n')[0] ?? '';
  const policy = block.split('\n').find(l => l.trim().startsWith('Content-Security-Policy:')) ?? '';
  assert.ok(!policy.includes("'unsafe-inline'"));
  for (const slug of slugs) {
    for (const m of read(join(BOOKS, slug, 'index.html')).matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
      const hash = `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`;
      assert.ok(policy.includes(hash), `${slug}: add ${hash} to /reading-books/* in public/_headers`);
    }
  }
});

test('back leaves a book before it leaves the screen', () => {
  assert.equal(isInsideBook(READING_BOOKS_PATH), false);
  assert.equal(isInsideBook('https://app.iqrra.com/reading-books/'), false);
  assert.equal(isInsideBook('/reading-books/letters-ar/index.html'), true);
  assert.equal(isInsideBook('https://app.iqrra.com/reading-books/letters-ar/'), true);
});
