/**
 * Rebuild `src/data/lesson-pages.json` from `knowledge-base/book-page-links.json`.
 *
 *   pnpm --filter @workspace/curriculum run build-lesson-pages
 *
 * Run it after `scripts/verify_book_pages.py` changes the links file. Written
 * with LF line endings whatever the platform, so the committed file is stable.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLessonPages } from '../src/lessonPages.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.join(here, '..', '..', '..', 'knowledge-base', 'book-page-links.json');
const target = path.join(here, '..', 'src', 'data', 'lesson-pages.json');

const links = JSON.parse(readFileSync(source, 'utf8'));
const rows = buildLessonPages(links);
// One lesson per line: 2,000 entries stay reviewable in a diff.
const body = Object.entries(rows).map(([id, row]) => `  ${JSON.stringify(id)}: ${JSON.stringify(row)}`).join(',\n');
writeFileSync(target, `{\n${body}\n}\n`);
console.log(`wrote ${Object.keys(rows).length} lessons to ${path.relative(process.cwd(), target)}`);
