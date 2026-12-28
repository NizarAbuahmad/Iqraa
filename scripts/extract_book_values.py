"""Extract the values («القيم والاتجاهات») a book names for a lesson.

The books print the heading only inside learning outcomes («تمثّل القيم
والاتجاهات الإيجابية الواردة في …») or in a teacher-guide table whose text layer
is mostly garbled. This extractor is therefore conservative to the point of
shipping nothing: a value line is kept only when

  1. it passes the gate (`clean_value_line`), and
  2. its page is listed in `JOIN` against an exact lesson/unit id, a row that
     must be justified by what the page itself prints (the lesson title on that
     page, resolved inside that book's grade and subject).

Never join by a bare title (107 Arabic titles repeat across grades), never guess.

    python3 -X utf8 scripts/extract_book_values.py            # writes the data
    python3 -X utf8 scripts/extract_book_values.py --discover # prints every hit

Writes lib/curriculum/src/bookValues.ts and
lib/curriculum/src/data/book-values/report.json.
"""
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXTRACTED = ROOT / 'lib' / 'curriculum' / 'src' / 'data' / 'extracted'
OUT_TS = ROOT / 'lib' / 'curriculum' / 'src' / 'bookValues.ts'
OUT_REPORT = ROOT / 'lib' / 'curriculum' / 'src' / 'data' / 'book-values' / 'report.json'

HEADING = 'القيم والاتجاهات'
# Looser spelling used only to *find* pages (diacritics, extra spaces); a page
# that matches this but not HEADING is reported and never kept.
HEADING_LOOSE = re.compile(r'القيم\s*و?\s*الاتجاهات')
FALLBACK_HOW = 'سأبيّن للطلبة أين تظهر هذه القيمة في الدرس.'
MAX_WORDS = 12
MAX_PER_LESSON = 3

# (sourceId, page) -> [lesson-or-unit id, ...]. Filled by hand, and only for a
# page that is clean AND names its lesson itself. Empty on purpose today: see
# report.json and the task report for every page examined.
JOIN: dict[tuple[str, int], list[str]] = {}


class Drop(Exception):
    pass


DIACRITICS = re.compile('[\u064B-\u0652]')
ARABIC_LETTER = re.compile('[\u0621-\u064A]')
PUNCT_THEN_DIACRITIC = re.compile(r'[.:؛،,;!?()\[\]«»"\'-][\u064B-\u0652]')


def clean_value_line(raw: str) -> str:
    s = raw.replace('\u00a0', ' ').strip()
    s = re.sub(r'\s+', ' ', s)
    if not s:
        raise Drop('empty')
    if re.search(r'[A-Za-z0-9]', s):
        raise Drop('latin_or_digit')
    letters = len(ARABIC_LETTER.findall(s))
    marks = len(DIACRITICS.findall(s))
    if PUNCT_THEN_DIACRITIC.search(s) or (letters and marks / letters > 0.15):
        raise Drop('garbled')
    if len(s.split(' ')) > MAX_WORDS:
        raise Drop('too_long')
    return s


def load_sources() -> dict[str, dict]:
    out = {}
    for f in sorted(EXTRACTED.glob('*.json')):
        out[f.stem] = json.loads(f.read_text(encoding='utf-8'))
    return out


def heading_pages(src: dict) -> list[dict]:
    return [p for p in src['text'] if HEADING_LOOSE.search(p['text'])]


def discover() -> None:
    for sid, src in load_sources().items():
        for p in heading_pages(src):
            m = HEADING_LOOSE.search(p['text'])
            exact = HEADING in p['text']
            tail = p['text'][m.end():m.end() + 200].replace('\n', ' | ')
            print(f"{sid} p{p['page']} {'exact' if exact else 'variant'}: …{p['text'][max(0, m.start() - 40):m.start()].replace(chr(10), ' | ')}[{m.group(0)}]{tail}")
            print()


def known_ids() -> set[str]:
    with tempfile.TemporaryDirectory() as d:
        out = Path(d) / 'titles.json'
        subprocess.run(
            ['node', '--experimental-strip-types', str(ROOT / 'scripts' / 'dump_lesson_titles.mjs'), str(out), '--all'],
            check=True, capture_output=True, cwd=ROOT)
        books = json.loads(out.read_text(encoding='utf-8'))
    ids = set()
    for b in books:
        for u in b['units']:
            ids.add(u['id'])
            for l in u['lessons']:
                ids.add(l['id'])
    return ids


def all_lesson_ids() -> list[str]:
    with tempfile.TemporaryDirectory() as d:
        out = Path(d) / 'titles.json'
        subprocess.run(
            ['node', '--experimental-strip-types', str(ROOT / 'scripts' / 'dump_lesson_titles.mjs'), str(out), '--all'],
            check=True, capture_output=True, cwd=ROOT)
        books = json.loads(out.read_text(encoding='utf-8'))
    return [l['id'] for b in books for u in b['units'] for l in u['lessons']]


def values_list_prompts() -> dict[str, str]:
    r = subprocess.run(
        ['node', '--experimental-strip-types', '-e',
         "import('./lib/curriculum/src/valuesList.ts').then(m => console.log(JSON.stringify(m.VALUES_LIST)))"],
        check=True, capture_output=True, cwd=ROOT, encoding='utf-8')
    return {v['name']: v['prompt'] for v in json.loads(r.stdout)}


def lines_after_heading(text: str) -> list[str]:
    i = text.find(HEADING)
    if i < 0:
        return []
    return text[i + len(HEADING):].split('\n')[1:]


def build() -> dict:
    sources = load_sources()
    known = known_ids() if JOIN else set()
    prompts = values_list_prompts() if JOIN else {}
    values: dict[str, list[dict]] = {}
    by_source: dict[str, dict] = {}
    for sid, src in sources.items():
        pages = heading_pages(src)
        if not pages:
            continue
        rec = {'pagesWithHeading': len(pages), 'kept': 0, 'dropped': []}
        by_source[sid] = rec
        for p in pages:
            page = p['page']
            if HEADING not in p['text']:
                rec['dropped'].append({'page': page, 'reason': 'heading_variant_not_exact'})
                continue
            ids = JOIN.get((sid, page))
            if not ids:
                rec['dropped'].append({'page': page, 'reason': 'no_unambiguous_join'})
                continue
            kept_here = []
            for raw in lines_after_heading(p['text']):
                if len(kept_here) >= MAX_PER_LESSON:
                    break
                try:
                    v = clean_value_line(raw)
                except Drop as e:
                    if str(e) != 'empty':
                        rec['dropped'].append({'page': page, 'reason': str(e)})
                    continue
                kept_here.append({'value': v, 'how': prompts.get(v, FALLBACK_HOW), 'page': page, 'source': sid})
            for i in ids:
                if i not in known:
                    raise ValueError(f'JOIN names unknown id {i}')
                values.setdefault(i, []).extend(kept_here)
            rec['kept'] += len(kept_here)
    lessons = all_lesson_ids()
    report = {
        'bySource': by_source,
        'lessonsWithValues': len(values),
        'lessonsWithoutValues': [l for l in lessons if l not in values],
    }
    return {'values': values, 'report': report}


def ts_string(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def render_ts(values: dict[str, list[dict]]) -> str:
    head = (
        '// bookValues.ts — WRITTEN BY scripts/extract_book_values.py; do not edit by hand.\n'
        'export interface BookValueLine { value: string; how: string; page: number; source: string }\n'
    )
    if not values:
        return head + 'export const BOOK_VALUES: Readonly<Record<string, readonly BookValueLine[]>> = {};\n'
    body = []
    for k in sorted(values):
        rows = ',\n'.join(
            f"    {{ value: {ts_string(l['value'])}, how: {ts_string(l['how'])}, page: {l['page']}, source: {ts_string(l['source'])} }}"
            for l in values[k])
        body.append(f"  {ts_string(k)}: [\n{rows},\n  ],")
    return head + 'export const BOOK_VALUES: Readonly<Record<string, readonly BookValueLine[]>> = {\n' + '\n'.join(body) + '\n};\n'


def main() -> None:
    if '--discover' in sys.argv:
        discover()
        return
    data = build()
    OUT_TS.write_text(render_ts(data['values']), encoding='utf-8')
    OUT_REPORT.parent.mkdir(parents=True, exist_ok=True)
    OUT_REPORT.write_text(json.dumps(data['report'], ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    reasons: dict[str, int] = {}
    for rec in data['report']['bySource'].values():
        for d in rec['dropped']:
            reasons[d['reason']] = reasons.get(d['reason'], 0) + 1
    print(f"lessons with book values: {data['report']['lessonsWithValues']}")
    print(f"lessons without: {len(data['report']['lessonsWithoutValues'])}")
    print(f"books with the heading: {len(data['report']['bySource'])}; dropped pages by reason: {reasons}")


if __name__ == '__main__':
    main()
