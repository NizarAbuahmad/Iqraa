#!/usr/bin/env python3
"""Index real exercises and unit-test questions from the NCCD Grade 10 maths books.

Run:  python3 scripts/extract_book_items.py

Reads only committed files (the extracted page text and the exercise index) and
writes `lib/curriculum/src/data/book-items/<sourceId>.json` plus `report.json`.
See docs/superpowers/specs/2026-10-12-book-items-design.md.

Why this is conservative. The text layer flattens superscripts (`24x3` is
24x³) and splits fractions across lines, and no page image is reachable from a
fresh checkout. So a stem is accepted only when every character of it can be
read without guessing, and anything else is quarantined WITH A REASON. A stem
that parses to a different valid equation is worse than a missing one, which
is why the rules below reject on ambiguity instead of picking a reading.
"""
from __future__ import annotations

import json
import math
import re
import sys
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'artifacts' / 'math-verifier'))

from sympy import CRootOf, Eq, Integer, Rational, Symbol, cos as sym_cos, diff, expand, pi as sym_pi, simplify, solve, sqrt  # noqa: E402
from verify_core import safe_parse_expr  # noqa: E402

EXTRACTED = ROOT / 'lib' / 'curriculum' / 'src' / 'data' / 'extracted'
EXERCISES = ROOT / 'knowledge-base' / 'grade-10-math' / 'exercises'
OUT_DIR = ROOT / 'lib' / 'curriculum' / 'src' / 'data' / 'book-items'

ARABIC = re.compile(r'[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]')
MINUS = str.maketrans({'−': '-', '–': '-', '‒': '-', '—': '-', '×': '*', '÷': '/'})
X, Y = Symbol('x'), Symbol('y')


# ── the hand-written lesson table ────────────────────────────────────────────
# Which items of which lesson are which kind of question. The scrambled Arabic
# instruction line is never parsed: `instruction_ar` is ours. Every row must
# join to a curriculum lesson, or build() stops (a silent skip hid 15 items once).
@dataclass(frozen=True)
class Entry:
    source: str           # sourceId of the PDF the page text comes from
    semester: str         # 's1' | 's2'
    unit: int             # as the book prints it
    lesson: int           # as the book prints it
    first: int
    last: int
    family: str           # system | derivative | derivative_at | mcq_pair | unit_open | reading
    instruction_ar: str
    # mcq_pair / unit_open / reading: the guide page holding the test. An exercise family:
    # the source page holding the items, for a source with no exercise index (the student book).
    page: int | None = None
    params: dict = field(default_factory=dict)
    numbers: tuple[int, ...] = ()                # unit_open: exactly these items (first..last is only the span)
    allow_none: bool = False                     # unit_open: «لا يوجد حل» is a servable answer for this row
    # derivative rows: the page of the s2 teacher guide that reproduces this page with its
    # answers printed on it. They are paired with the items by name and value (`pair_derivatives`).
    answers: int | None = None
    unit_test: bool = False                      # an exercise family printed in the unit test: kind `unit-test`
    visual: dict | None = None                   # `figure` rows: the drawing the question carries (lib/figure)

    @property
    def items(self) -> tuple[int, ...]:
        return self.numbers or tuple(range(self.first, self.last + 1))


EX1, EX2, G1 = 'math-s1-exercise-book', 'math-s2-exercise-book', 'math-s1-teacher-guide'
SB2, G2 = 'math-s2-student-book', 'math-s2-teacher-guide'
# Student p.77 items 32-34's curve, drawn as the book does: A (max), B (y-intercept), C (min).
# Written in the figure gate's canonical form (`on` explicit), so the gate returns it unchanged.
CUBIC_77 = {'kind': 'function-graph', 'functions': [{'expr': 'x^3 - 12x + 17'}], 'x': [-4, 4],
            'points': [{'at': -2, 'label': 'A', 'on': 0}, {'at': 0, 'label': 'B', 'on': 0},
                       {'at': 2, 'label': 'C', 'on': 0}]}
DERIVATIVE_AR = 'أجد مشتقة الاقتران الآتي'
SYSTEM_AR = 'أحل نظام المعادلتين الآتي'
PAIR_AR = 'أي الأزواج المرتبة الآتية يمثل حلا لنظام المعادلتين الآتي؟'
ROOT_AR = 'أي المعادلات الأسية الآتية يكون العدد الآتي حلا لها؟'
BOX_AR = 'ما المقدار الجبري الذي يجب وضعه في المربع الفارغ ليتحقق التساوي؟'
NO_SOLUTION_PARAM_AR = 'أجد جميع قيم c التي لا يكون للنظام الآتي أي حل'
# What the guide prints for a system with no real solution, after NFKC (the text
# layer has it in Arabic presentation forms), and what an item with that answer stores.
NO_SOLUTION_AR = 'لا يوجد حل'
APPENDIX_AR = 'أنظر ملحق الإجابات'

TABLE: list[Entry] = [
    Entry(EX1, 's1', 1, 2, 1, 12, 'system', SYSTEM_AR),
    Entry(EX1, 's1', 1, 3, 1, 12, 'system', SYSTEM_AR),
    Entry(EX2, 's2', 6, 2, 1, 10, 'derivative', 'أجد مشتقة الاقتران الآتي'),
    Entry(EX2, 's2', 6, 2, 15, 16, 'derivative_at', 'أجد قيمة f′(-1) للاقتران الآتي', params={'point': '-1'}),
    Entry(G1, 's1', 1, 2, 1, 1, 'mcq_pair', PAIR_AR, page=47),
    Entry(G1, 's1', 1, 3, 2, 2, 'mcq_pair', PAIR_AR, page=47),
    # Guide p.47, the open questions of the unit test. Items 6, 10 and 11 are linear-quadratic
    # systems (curriculum lesson u1_l1), 8 and 9 quadratic-quadratic (u1_l2); 7 and 12 are
    # not here on purpose: 7 opts in to «لا يوجد حل», 12 is an inequality (out of scope).
    Entry(G1, 's1', 1, 2, 6, 10, 'unit_open', SYSTEM_AR, page=47, numbers=(6, 10)),
    Entry(G1, 's1', 1, 2, 7, 7, 'unit_open', SYSTEM_AR, page=47, allow_none=True),
    Entry(G1, 's1', 1, 2, 11, 11, 'unit_open', NO_SOLUTION_PARAM_AR, page=47, params={'param': 'c'}),
    Entry(G1, 's1', 1, 3, 8, 9, 'unit_open', SYSTEM_AR, page=47),
    # Guide p.47 items 3-5: multiple choice whose exponents and fractions the text layer flattens,
    # so each is read from READINGS (below) instead of normalised. Items 3 and 4 are book lesson 5
    # (u1_l4, exponential equations), item 5 book lesson 4 (u1_l3, simplifying exponential expressions).
    Entry(G1, 's1', 1, 5, 3, 3, 'reading', PAIR_AR, page=47, params={'check': 'points'}),
    Entry(G1, 's1', 1, 5, 4, 4, 'reading', ROOT_AR, page=47, params={'check': 'root'}),
    Entry(G1, 's1', 1, 4, 5, 5, 'reading', BOX_AR, page=47, params={'check': 'box'}),
    # The semester-2 student book, unit 6 (derivatives). p.68 items 1-9 and p.69 items 24-26
    # are lesson 2's practice; p.77 items 14-19 are the unit test's «find the derivative»
    # questions, which are lesson 2's skill. The guide reproduces each page with its
    # answers printed on it (guide p.102, p.103, p.112). Items 7-9 and 14 are expected to
    # quarantine: split fractions (7, 9, 14) and `x99`, which no rule tells from a flattened
    # exponent (8). Items 10-23 and 27-30 of p.68-69, and the test's multiple choice and
    # max/min questions, are word problems, figures or another family: not here on purpose.
    Entry(SB2, 's2', 6, 2, 1, 6, 'derivative', DERIVATIVE_AR, page=68, answers=102),
    Entry(SB2, 's2', 6, 2, 7, 9, 'derivative_at', 'أجد قيمة f′(-2) للاقتران الآتي', page=68,
          params={'point': '-2'}),
    Entry(SB2, 's2', 6, 2, 24, 26, 'derivative', DERIVATIVE_AR, page=69, answers=103),
    # Not 17, `f(x) = x`: its prompt is so short that the shared instruction makes it a
    # near-duplicate (0.86 > the validator's 0.85) of four other derivative items in this
    # lesson, so a draw could never place it beside them and the plan, a dry run with one
    # seed, would promise a question the paper does not get (bookQuestions.test.ts).
    Entry(SB2, 's2', 6, 2, 14, 19, 'derivative', DERIVATIVE_AR, page=77, answers=112, unit_test=True,
          numbers=(14, 15, 16, 18, 19)),
    # Lesson 6.3's practice, p.74: «find the local maximum and minimum values (if any)». No
    # readable printed key, so `computed`. Not item 2, `x^2 + 6x - 3`: a near-duplicate (0.89) of
    # item 1 by the validator's measure, which the book plan cannot draw beside it. Not 11-13:
    # word problems.
    Entry(SB2, 's2', 6, 3, 1, 10, 'extrema', 'أجد القيم العظمى والقيم الصغرى المحلية للاقتران الآتي (إن وجدت)',
          page=74, numbers=(1, 3, 4, 5, 6, 7, 8, 9, 10)),
    # The unit-6 test's open max/min questions, p.77 items 20-23 (21-24 in the 2021 printing).
    # The guide prints each answer on a line labelled `)n` (p.112); `pair_extrema` verifies an
    # item only when that line holds exactly the computed answer. 23's stem is broken over two
    # lines by the text layer (`2x3 -4x2` / `+2x+1`), hence `join`.
    Entry(SB2, 's2', 6, 3, 20, 23, 'extrema', 'أجد القيم العظمى والقيم الصغرى المحلية للاقتران الآتي (إن وجدت)',
          page=77, answers=112, unit_test=True, params={'join': True}),
    # The unit-6 test's graph questions whose curve the question fixes, drawn (see solve_figure).
    # 29: «the line in the figure» through the labelled (0, 2) and (6, 0); its points are drawn
    # as P and Q because a drawn label may not hold a value, so the stem states them. 32-34: the
    # stated f(x) = x^3 - 12x + 17 with A the maximum, B the y-intercept, C the minimum, as the
    # newer printing (and the picture) say; the guide and the 2021 text call the minimum B.
    Entry(SB2, 's2', 6, 1, 29, 29, 'figure',
          'إذا كان المستقيم المار بالنقطتين P وQ في الشكل هو منحنى الاقتران f(x)، فأجد f′(x)', page=77,
          unit_test=True, params={'stem': 'P(0, 2), Q(6, 0)', 'curve': 'f(x) = 2 - x/3', 'ask': 'derivative',
                                  'through': [(0, 2), (6, 0)], 'on_page': ['(0, 2)', '(6, 0)']},
          visual={'kind': 'function-graph', 'functions': [{'expr': '2 - x/3'}], 'x': [-1, 7],
                  'points': [{'at': 0, 'label': 'P', 'on': 0}, {'at': 6, 'label': 'Q', 'on': 0}]}),
    Entry(SB2, 's2', 6, 2, 32, 32, 'figure', 'يمثل الشكل منحنى الاقتران الآتي. أجد f′(x)', page=77,
          unit_test=True, params={'stem': 'f(x) = x^3 - 12x + 17', 'curve': 'f(x) = x^3 - 12x + 17',
                                  'ask': 'derivative', 'on_page': ['f(x) = x^3 -12x + 17']},
          visual=CUBIC_77),
    Entry(SB2, 's2', 6, 2, 33, 33, 'figure',
          'يمثل الشكل منحنى الاقتران الآتي، ويقطع محور y عند النقطة B. أجد ميل منحنى الاقتران عند النقطة B',
          page=77, unit_test=True,
          params={'stem': 'f(x) = x^3 - 12x + 17', 'curve': 'f(x) = x^3 - 12x + 17', 'ask': 'slope_at',
                  'label': 'B', 'expect_at': 0, 'on_page': ['f(x) = x^3 -12x + 17']},
          visual=CUBIC_77),
    Entry(SB2, 's2', 6, 3, 34, 34, 'figure',
          'يمثل الشكل منحنى الاقتران الآتي، وله قيمة عظمى عند النقطة A وقيمة صغرى عند النقطة C. أجد إحداثيي كل من النقطتين A وC',
          page=77, unit_test=True,
          params={'stem': 'f(x) = x^3 - 12x + 17', 'curve': 'f(x) = x^3 - 12x + 17', 'ask': 'extrema_points',
                  'max': 'A', 'min': 'C', 'on_page': ['f(x) = x^3 -12x + 17']},
          visual=CUBIC_77),
    # The unit-6 test's word problems, restated in our own Arabic (the maths in the stem, every
    # number the restatement carries checked on the page by `on_page`); answers paired with the
    # guide's copy of the page (p.111 for p.76, p.112 for p.77) by `pair_applied`. Not 8 ("show
    # that V(x) = …": its answer is in the question, and its dimensions in the figure) and not 13
    # (a near-duplicate of 12, 0.89).
    Entry(SB2, 's2', 6, 2, 5, 5, 'applied', "أجد h′(x) للاقتران الآتي، ثم أبيّن أن x(1 + h′(x)) = 2h(x)",
          page=76, answers=111, unit_test=True,
          params={'stem': 'h(x) = 2x^2 + x', 'ask': 'derivative_identity', 'identity': "x(1 + h'(x)) = 2h(x)",
                  'on_page': ['h(x) = 2x^2 + x', "x(1 + h'(x)) = 2h(x)"]}),
    Entry(SB2, 's2', 6, 2, 6, 6, 'applied',
          'تقع النقطة P(-1, c) على منحنى الاقتران الآتي. أجد قيمة c، ثم أحدد إذا كان الميل موجبًا أو سالبًا عند النقطة P',
          page=76, answers=111, unit_test=True,
          params={'stem': 'f(x) = 5x^2 + 2', 'ask': 'point_slope_sign', 'at': '-1', 'unknown': 'c',
                  'on_page': ['P(-1, c)', 'f(x)= 5x^2 + 2']}),
    Entry(SB2, 's2', 6, 2, 7, 7, 'applied', 'أجد معادلة مماس منحنى الاقتران الآتي عند النقطة التي إحداثيها x يساوي -1',
          page=76, answers=111, unit_test=True,
          params={'stem': 'f(x) = 4x^3 + 2', 'ask': 'tangent', 'at': '-1', 'on_page': ['f(x) = 4x^3 + 2']}),
    Entry(SB2, 's2', 6, 3, 9, 9, 'applied',
          'يمثل الاقتران الآتي حجم قالب يستعمل لصنع لبن البناء بالسنتيمتر المكعب. أستعمل المشتقة لإيجاد قيمة x التي تجعل الحجم أكبر ما يمكن',
          page=76, answers=111, unit_test=True,
          params={'stem': 'V(x) = 200x - 4/3 x^3', 'ask': 'argmax', 'on_page': ['V(x)= 200x- 4/3 x^3']}),
    Entry(SB2, 's2', 6, 3, 10, 10, 'applied',
          'يمثل الاقتران الآتي حجم قالب يستعمل لصنع لبن البناء بالسنتيمتر المكعب. أجد أكبر حجم ممكن للقالب',
          page=76, answers=111, unit_test=True,
          params={'stem': 'V(x) = 200x - 4/3 x^3', 'ask': 'max_value', 'unit': 'cm^3', 'on_page': ['V(x)= 200x- 4/3 x^3']}),
    Entry(SB2, 's2', 6, 2, 11, 11, 'applied',
          'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم، حيث s الموقع بالأمتار بعد t ثانية. أجد السرعة بعد ثانيتين، ثم أجد الزمن عندما تبلغ السرعة 6 m/s',
          page=76, answers=111, unit_test=True,
          params={'stem': 's(t) = t^2 + 1', 'ask': 'velocity_and_time', 'at': '2', 'velocity': '6',
                  'on_page': ['s(t) = t^2 + 1', '6 m/s']}),
    Entry(SB2, 's2', 6, 2, 12, 12, 'applied',
          'يمثل الاقتران الآتي موقع سيارة تتحرك في مسار مستقيم نحو محطة الوقود، حيث s الموقع بالأمتار بعد t ثانية. أجد سرعة السيارة بعد ثانيتين',
          page=76, answers=111, unit_test=True,
          params={'stem': 's(t) = (t - 10)^2', 'ask': 'velocity_at', 'at': '2', 'on_page': ['s = (t - 10)^2']}),
    Entry(SB2, 's2', 6, 2, 24, 24, 'applied',
          'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم، حيث s الموقع بالأمتار بعد t ثانية. ما الزمن الذي تساوي عنده السرعة 14.7 m/s؟',
          page=77, answers=112, unit_test=True,
          params={'stem': 's(t) = 0.6t^3 - 1.5t - 0.9', 'ask': 'time_for_velocity', 'velocity': '14.7',
                  'on_page': ['s(t) = 0.6t^3 - 1.5t - 0.9', '14.7m/s']}),
    Entry(SB2, 's2', 6, 3, 25, 25, 'applied', 'أجد قيمة الثابت k إذا كان للاقتران الآتي نقطة حرجة عندما x = -1',
          page=77, answers=112, unit_test=True,
          params={'stem': 'f(x) = kx - x^3', 'ask': 'param_critical', 'at': '-1', 'param': 'k',
                  'on_page': ['f(x) = kx - x^3', 'x = -1']}),
    # Lesson 5.4 (inverse functions), student p.40-41; answers on the guide's copy of p.40 (p.54) and in
    # its appendix (p.77-78). 5-8 stay computed: p.54 prints their values bare, beside a mapping diagram's
    # own numbers. An inverse holding a root is never verified (`inverse_entries` refuses one: the text
    # layer loses how far `√` reaches). Not 1, 3, 4 («no inverse», mapping diagrams), 17 (√ of a square
    # under a domain), 19 (words), 20 (drawing), 23 (the opening problem), 24 (rounded), 26 (reasoning;
    # the newer text puts the zero at x = 4, the guide's appendix answers for x = 3), 27 (open).
    Entry(SB2, 's2', 5, 4, 1, 28, 'inverse', 'أجد الاقتران العكسي للاقتران الآتي المعطى بأزواج مرتبة', page=40, answers=77,
          numbers=(2,), params={'stem': 'h = {(0, 0), (1, 1), (2, 16), (3, 81)}', 'ask': 'pairs',
                                'on_page': ['h = {(0, 0), (1, 1), (2, 16), (3, 81)}']}),
    *[Entry(SB2, 's2', 5, 4, 1, 28, 'inverse', 'أجد قيمة المقدار الآتي للاقتران المعطى', page=40, answers=54, numbers=(n,),
            params={'stem': f'f(x) = 3(x/2 + 4)\n{ask}', 'ask': 'values', 'on_page': ['f(x) = 3( x', '2 + 4)', on_page]})
      for n, ask, on_page in ((5, 'f(-2)', '5 f(-2)'), (6, 'f(4)', '6 f(4)'), (7, 'f⁻¹(9)', '7 f -1'), (8, 'f⁻¹(18)', '8 f -1'))],
    *[Entry(SB2, 's2', 5, 4, 1, 28, 'inverse', 'أجد الاقتران العكسي للاقتران الآتي', page=40, answers=54, numbers=(n,),
            params={'stem': stem, 'ask': 'inverse', 'on_page': on_page})
      for n, stem, on_page in (
          (9, 'f(x) = x + 7', ['9 f(x) = x + 7']), (10, 'f(x) = 8x', ['10 f(x) = 8x']),
          (11, 'f(x) = x/2 + 6', ['11 f(x) = x', '2 + 6']), (12, 'f(x) = (3x - 6)/5', ['12 f(x) = 3x - 6']),
          (13, 'f(x) = 4x^3', ['13 f(x) = 4x3']), (14, 'g(x) = 4 + √(6 - 3x), x ≤ 2', ['14 g(x) = 4 + √6-3x , x ≤ 2']),
          (15, 'g(x) = (8 - 3x)/(5x), x ≠ 0', ['15 g(x) = 8-3x', '5x , x ≠ 0']),
          (16, 'j(x) = (x - 2)^2 + 4, x ≥ 2', ['16 j(x) = (x - 2)', '2 + 4 , x ≥ 2']))],
    Entry(SB2, 's2', 5, 4, 1, 28, 'inverse', 'أثبت أن الاقتران الآتي هو اقتران عكسي لنفسه', page=40, answers=77, numbers=(18,),
          params={'stem': 'f(x) = x/(x - 1), x ≠ 1', 'ask': 'self_inverse', 'on_page': ['x - 1 , x ≠ 1']}),
    Entry(SB2, 's2', 5, 4, 1, 28, 'inverse', 'أجد الاقتران العكسي للاقتران الآتي', page=41, answers=78, numbers=(21,),
          params={'stem': 'f(x) = x^2 - 2x + 5, -3 ≤ x ≤ 1', 'ask': 'inverse', 'on_page': ['-2x+5 , -3 ≤ x ≤ 1']}),
    Entry(SB2, 's2', 5, 4, 1, 28, 'inverse',
          'يُعطى تركيز الحامض C في دورق، بعد أن يضاف إليه n mL من محلول تركيزه 60%، بالاقتران الآتي. أعبّر عن n بصورة اقتران بدلالة C، ثم أجد عدد المليلترات التي يجب إضافتها ليصبح تركيز الحامض 50%',
          page=41, answers=78, numbers=(22,),
          params={'stem': 'C(n) = (25 + 0.6n)/(100 + n)', 'ask': 'inverse_at', 'at': '0.5', 'as': 'n(C)', 'unit': 'mL',
                  'on_page': ['C(n) = 25+0.6n', '100+n', '60%', '50%']}),
    Entry(SB2, 's2', 5, 4, 1, 28, 'inverse', 'أجد الاقتران العكسي للاقتران الآتي', page=41, answers=78, numbers=(25,),
          params={'stem': 'f(x) = ∛x', 'ask': 'inverse', 'on_page': ['f(x)= ∛x']}),
    Entry(SB2, 's2', 5, 4, 1, 28, 'inverse', 'أحل المعادلة الآتية', page=41, answers=78, numbers=(28,),
          params={'stem': 'f(x) = x^2 + 3\ng(x) = 5x - 1\nx > 0\n(f◦g)(x) = g⁻¹(34)', 'ask': 'solve_with_inverse',
                  'on_page': ['f(x) = x2 + 3', 'g(x) = 5x -1', 'x > 0', 'g-1', '(34)']}),
    # Lesson 5.2 (polynomial division and rational functions), student p.23-24; answers on the guide's
    # copy of p.23 (p.35, «الناتج: … ، والباقي: …») and in its appendix (p.74-76). 10-12 and 13, 15 say
    # «graph it»; they are served as what the appendix prints: the asymptotes, domain and range, and the
    # simplest form with its hole. 8 stays computed (its ½ is split over two lines), 9 too (the guide
    # says «all real numbers» in prose; the key is `DOMAIN_ALL_AR`), and 19 (its a = 20 sits inside a
    # sentence). 19's length is (x + 2)^2: the student page's text layer loses the exponent, the guide's
    # working shows it. Not 14 (no hole; its simplest form is a split fraction), 16-18 (matching graphs),
    # 20 (reasoning), 21 (open).
    *[Entry(SB2, 's2', 5, 2, 1, 21, 'rational', 'أجد ناتج القسمة والباقي', page=23, answers=35, numbers=(n,),
            params={'stem': stem, 'ask': 'divide', 'on_page': [on_page]})
      for n, stem, on_page in (
          (1, '(x^2 + 5x - 1) ÷ (x - 1)', '+ 5x -1) ÷ (x-1)'),
          (2, '(3x^2 + 23x + 14) ÷ (x + 7)', '(3x2 +23x + 14) ÷ (x + 7)'),
          (3, '(x^3 - 3x^2 + 5x - 6) ÷ (x - 2)', '(x3 - 3x2 + 5x -6) ÷ (x -2)'),
          (4, '(9x^3 - 9x^2 + 17x + 6) ÷ (3x - 1)', '(9x3 - 9x2 + 17x + 6) ÷ (3x -1)'),
          (5, '(-6x^3 + x^2 + 4) ÷ (2x - 3)', '(-6x3 + x2 + 4) ÷ (2x -3)'),
          (6, '(8x^4 + 2x^3 - 14x^2 + 2) ÷ (4x^2 + x - 1)', '(8x4 + 2x3 - 14x2 +2) ÷ (4 x2 + x -1)'))],
    *[Entry(SB2, 's2', 5, 2, 1, 21, 'rational', instruction, page=24, answers=74, numbers=(n,),
            params={'stem': stem, 'ask': ask, 'on_page': on_page, 'more_answers': (75,)})
      for n, instruction, ask, stem, on_page in (
          (7, 'أجد مجال الاقتران الآتي', 'domain', 'f(x) = (3x - 6)/(2x)', ['7 f(x) = 3x - 6', '2x 8']),
          (8, 'أجد مجال الاقتران الآتي', 'domain', 'h(x) = (2x - 8)/(2x^2 - 3x + 1)', ['h(x) = 2x - 8', '2x2 - 3x + 1 9']),
          (9, 'أجد مجال الاقتران الآتي', 'domain', 'g(x) = (2x^2 - 8)/(x^2 + 9)', ['g(x) = 2x2 - 8', 'x2 + 9']),
          (10, 'أجد خطوط التقارب لمنحنى الاقتران الآتي، ومجاله، ومداه', 'asymptotes', 'f(x) = 2/(x - 3)',
           ['10 f(x) = 2', 'x - 3 11']),
          (11, 'أجد خطوط التقارب لمنحنى الاقتران الآتي، ومجاله، ومداه', 'asymptotes', 'h(x) = -2/(x - 1)^2',
           ['h(x) = -2', '(x - 1)', '2 12']),
          (12, 'أجد خطوط التقارب لمنحنى الاقتران الآتي، ومجاله، ومداه', 'asymptotes', 'g(x) = 4/(x + 2) - 1',
           ['g(x)= 4', 'x + 2 -1']),
          (13, 'أكتب الاقتران الآتي في أبسط صورة، وأحدد أين تقع الفجوة في منحناه', 'hole', 'f(x) = (x^2 + 3x - 4)/(x + 4)',
           ['13 f(x) = x2 + 3x - 4', 'x + 4 14']),
          (15, 'أكتب الاقتران الآتي في أبسط صورة، وأحدد أين تقع الفجوة في منحناه', 'hole',
           'f(x) = (3x^4 + 6x^3 + 3x^2)/(x^2 + 2x + 1)', ['15 f(x) = 3x4 +6x3 + 3x2', 'x2 + 2x + 1']))],
    Entry(SB2, 's2', 5, 2, 1, 21, 'rational', 'مساحة ورقة مستطيلة A(x) وحدة مربعة، وطولها L(x) وحدة، وعرضها كثير حدود. أجد قيمة a',
          page=24, answers=76, numbers=(19,),
          params={'stem': 'A(x) = 3x^3 + 14x^2 + ax + 8\nL(x) = (x + 2)^2', 'ask': 'param', 'param': 'a',
                  'on_page': ['(x +2)', '(3x3', '+14x2 +ax +8)']}),
    # Lesson 5.1 (polynomial functions), student p.16-17; answers in the guide's appendix (p.73-74)
    # and on its copy of p.16 (p.27). 1-8 are `classify` (fixed labels, `POLY_LABELS`): their
    # answers are scrambled prose, so `computed`. 13, 15, 17 are paired by their labelled lines.
    # Not 14, 16, 18 (near-duplicates of 13 and 15: one item per pair of functions), 9-12 (graphing),
    # 22 (yes or no, with a reason), 24 (the lesson's opening problem), 25-27 (read off a graph),
    # 28, 30 (open, reasoning). The 2021 printing matches 1-18 on its p.15; 19-29 follow the app's text.
    # 19 and 20 are worded apart on purpose (two asks, not one with two times): with one wording
    # they scored 0.862 as near-duplicates.
    *[Entry(SB2, 's2', 5, 1, 1, 30, 'classify', 'أحدد إذا كان الاقتران الآتي كثير حدود أم لا، وإن كان كذلك فأكتبه بالصورة القياسية وأحدد معامله الرئيس ودرجته وحده الثابت', page=16, numbers=(n,),
            params={'stem': stem, 'on_page': on_page})
      for n, stem, on_page in (
          (1, 'f(x) = 4 - x', ['1 4- x']), (2, 'g(x) = (5x^2 + 2x)/x', ['2 5x2 + 2x']),
          (3, 'h(x) = 3x(4x - 7) + 2x - 12', ['3 3x(4x-7) +2x -12']), (4, 'L(x) = 3x^2 + 5.3x^3 - 2x', ['4 3x2 + 5.3x3 -2x']),
          (5, 'j(t) = √7 t - 16t^2', ['5 √7 t -16t2']), (6, 'k(x) = 5x^(3/2) + 2x - 1', ['6 5x 3', '2 + 2x - 1']),
          (7, 'f(x) = 13(2)^x + 6', ['7 13(2)x + 6']), (8, 'f(y) = y^3(4 - y^2)^2', ['8 y3', '(4 -y2']))],
    *[Entry(SB2, 's2', 5, 1, 1, 30, 'poly_ops', 'أجد ناتج ما يأتي بالصورة القياسية', page=16, answers=74, numbers=(n,),
            params={'stem': stem, 'on_page': ['f(x) = 2x+1, g(x) =5x2 -2x3 +4, h(x) = x4 - 5x2 +3x-6', on_page]})
      for n, stem, on_page in (
          (13, 'h(x) = x^4 - 5x^2 + 3x - 6\ng(x) = 5x^2 - 2x^3 + 4\nh(x) + g(x)', '13 h(x) + g(x)'),
          (15, 'f(x) = 2x + 1\nh(x) = x^4 - 5x^2 + 3x - 6\nf(x) · h(x)', '15 f(x) ∙ h(x)'),
          (17, 'f(x) = 2x + 1\ng(x) = 5x^2 - 2x^3 + 4\n(f(x))^2 - g(x)', '17 (f(x))'))],
    Entry(SB2, 's2', 5, 1, 1, 30, 'applied', 'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم (s بالأمتار، t بالثواني). أين يكون الجسم لحظة بدء حركته؟', page=16, answers=27, numbers=(19,),
          params={'stem': 's(t) = t^3 - 3t^2 + 2t - 6\nt = 0', 'ask': 'position_at', 'at': '0',
                  'on_page': ['s(t) = t 3 - 3t 2 + 2t - 6']}),
    Entry(SB2, 's2', 5, 1, 1, 30, 'applied', 'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم (s بالأمتار، t بالثواني). أحدد موقعه بعد 4 ثوان من بدء الحركة', page=16, answers=27,
          numbers=(20,),
          params={'stem': 's(t) = t^3 - 3t^2 + 2t - 6\nt = 4', 'ask': 'position_at', 'at': '4',
                  'on_page': ['s(t) = t 3 - 3t 2 + 2t - 6']}),
    Entry(SB2, 's2', 5, 1, 1, 30, 'applied', 'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم، حيث s الموقع بالأمتار بعد t ثانية. متى يكون الجسم عند نقطة الأصل؟', page=16, answers=27, numbers=(21,),
          params={'stem': 's(t) = t^3 - 3t^2 + 2t - 6', 'ask': 'time_for_position', 'position': '0',
                  'on_page': ['s(t) = t 3 - 3t 2 + 2t - 6']}),
    Entry(SB2, 's2', 5, 1, 1, 30, 'poly_ops',
          'مكعب من الخشب طول ضلعه a سنتيمتر، حُفر فيه تجويف مقطعه مربع طول ضلعه b سنتيمتر، يمتد من أحد الأوجه إلى الوجه المقابل. أكتب بالصورة القياسية الاقتران V(x) الذي يمثل حجم الجزء المتبقي من المكعب، حيث:',
          page=17, answers=74, numbers=(23,),
          params={'stem': 'a = 2x + 1\nb = x', 'ask': 'cube_hole', 'on_page': ['(2x +1) cm', 'x cm']}),
    Entry(SB2, 's2', 5, 1, 1, 30, 'applied', 'أجد أصفار الاقتران الآتي', page=17, answers=74, numbers=(29,),
          params={'stem': 'f(x) = x^3 - x^2 - 4x + 4', 'ask': 'zeros', 'on_page': ['f(x) = x3 - x2 - 4x + 4']}),
    # Lesson 5.3 (composition), student p.30-31; answers on guide p.43 (1-10, 14) and the appendix
    # (p.76: 11-13, 20; p.77: 22-27). Stems hold the definitions, one per line, then what is asked.
    # 1-5 opt in to BARE numbers (`bare`): guide p.43 prints their values one to a line, and holds no
    # graph. Not 6, 7, 15 (near-duplicates of 5, 8, 14: 0.857, 0.857, 0.933), 16, 17, 25 (open), 18, 24
    # (a reasoned sentence), 19 (the lesson's opening problem), 21 (rounded on purpose).
    # The printed pages fix what the text layer cannot: g(x) = x/2 (1-4), f(x) = 2^x (12).
    *[Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أجد قيمة الاقتران المركّب الآتي', page=30, answers=43, numbers=(n,),
            params={'stem': f'{defs}\n{ask}', 'ask': 'value', 'bare': True, 'on_page': on_page})
      for n, defs, ask, on_page in (
          (1, 'f(x) = x + 7\ng(x) = x/2', '(f◦g)(4)', ['f(x) = x + 7, g(x) = x', '1 (f◦g)(4)']),
          (2, 'f(x) = x + 7\ng(x) = x/2', '(g◦f)(4)', ['f(x) = x + 7, g(x) = x', '2 (g◦f)(4)']),
          (3, 'f(x) = x + 7\ng(x) = x/2', '(g◦g)(-2)', ['f(x) = x + 7, g(x) = x', '3 (g◦g)(-2)']),
          (4, 'f(x) = x + 7\ng(x) = x/2', '(f◦f)(3)', ['f(x) = x + 7, g(x) = x', '4 (f◦f )(3)']),
          (5, 'c(x) = x^3\nd(x) = 2x - 3', '(c◦d)(3)', ['c(x) = x3 , d(x) = 2x-3', '5 (c◦d)(3)']))],
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أجد قاعدة الاقتران المركّب الآتي', page=30, answers=43, numbers=(8,),
          params={'stem': 'c(x) = x^3\nd(x) = 2x - 3\n(d◦c)(x)', 'ask': 'rule',
                  'on_page': ['c(x) = x3 , d(x) = 2x-3', '8 (d◦c)(x)']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أجد مجال الاقتران المركّب الآتي', page=30, answers=43, numbers=(9,),
          params={'stem': 'f(x) = 2x/(x - 3)\ng(x) = 1/(x - 5)\n(f◦g)(x)', 'ask': 'domain',
                  'on_page': ['9 f(x) = 2x', 'x - 3 , g(x) = 1', 'x - 5 10']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أجد مجال الاقتران المركّب الآتي', page=30, answers=43, numbers=(10,),
          params={'stem': 'f(x) = 1/(2x - 2)\ng(x) = 5/(x + 7)\n(f◦g)(x)', 'ask': 'domain',
                  'on_page': ['10 f(x) = 1', '2x - 2 , g(x) = 5', 'x + 7']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أثبت أن للاقترانين المركّبين الآتيين القاعدة نفسها',
          page=30, answers=76, numbers=(11,),
          params={'stem': 'a(x) = x + 4\nb(x) = x - 7\n(a◦b)(x)\n(b◦a)(x)', 'ask': 'show_equal',
                  'on_page': ['a(x) = x + 4, b(x) = x-7', '(a◦b)(x) = (b◦a)(x)']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أجد قاعدة الاقتران المركّب الآتي، ثم أجد قيمته عند x = -3',
          page=30, answers=76, numbers=(12,),
          params={'stem': 'f(x) = 2^x\ng(x) = 3x + 4\n(f◦g)(x)', 'ask': 'rule_at', 'at': '-3',
                  'on_page': ['f(x) = 2x, g(x) = 3x + 4', '(f◦g)(-3)']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أجد قاعدة الاقتران المركّب الآتي بصورة كسر واحد، ثم أعيّن مجاله',
          page=30, answers=76, numbers=(13,),
          params={'stem': 'f(x) = 1/(x - 4)\ng(x) = 2x - 10\n(g◦f)(x)', 'ask': 'rule_domain',
                  'on_page': ['f(x) = 1', 'x - 4 , g(x) = 2x-10']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أعبّر عن h(x) بصورة اقتران مركّب من f و g', page=30, answers=43,
          numbers=(14,),
          params={'stem': 'f(x) = x + 1\ng(x) = x^2 - 7\nh(x) = x^2 - 6', 'ask': 'express',
                  'on_page': ['f(x) = x +1, g(x) = x2 -7', '14 x2 - 6']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition',
          'يعطى عدد خلايا البكتيريا في طعام مبرّد بالاقتران N، حيث T درجة حرارة الطعام، وتعطى درجة حرارته بعد إخراجه من الثلاجة بالاقتران T، حيث t الزمن بالساعات. أكتب الاقتران المركّب الآتي',
          page=31, answers=76, numbers=(20,),
          params={'stem': 'N(T) = 23T^2 - 56T + 1\nT(t) = 5t + 1.5\n(N◦T)(t)', 'ask': 'rule',
                  'on_page': ['N(T) = 23T 2 -56T + 1', 'T(t) = 5t + 1.5', '(N◦T)(t)']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أجد قيمة كل من a و b', page=31, answers=77, numbers=(22,),
          params={'stem': 'f(x) = ax + b\n(f◦f)(x) = 16x - 15\na > 0', 'ask': 'fit', 'of': 'f', 'names': ['f', 'f'],
                  'equals': '16x - 15', 'unknowns': ['a', 'b'], 'positive': ['a'],
                  'on_page': ['(f◦f )(x) = 16x -15', 'f(x) = ax +b, a> 0']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أجد قاعدة الاقتران المركّب الآتي في أبسط صورة', page=31, answers=77,
          numbers=(23,),
          params={'stem': 'f(x) = x^2 + 1\ng(x) = 1/x\nh(x) = x + 3\n(f◦g◦h)(x)', 'ask': 'rule',
                  'on_page': ['f(x) = x2 +1, g(x) = 1', 'x , h(x) = x + 3', '(f◦g◦h)(x)']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أجد قاعدة الاقتران المركّب الآتي، ثم أجد مجاله', page=31, answers=77,
          numbers=(26,),
          params={'stem': 'f(x) = 1/(x - 3)\ng(x) = 1/(x + 2)\n(f◦g)(x)', 'ask': 'rule_domain',
                  'on_page': ['f(x) = 1', 'x - 3 ; g(x) = 1', 'x + 2']}),
    Entry(SB2, 's2', 5, 3, 1, 27, 'composition', 'أحل المعادلة الآتية', page=31, answers=77, numbers=(27,),
          params={'stem': 'f(x) = (2x - 2)/(x - 4)\ng(x) = (2x - 1)/3\n(f◦g)(x) = -4', 'ask': 'solve', 'prose': True,
                  'on_page': ['f(x) = 2x - 2', 'x - 4', 'g(x) = 2x - 1', '(f◦g)(x)= -4']}),
    # Lesson 5.5 (sequences), student p.48-49, answers on guide p.63 (31 on p.64). A pattern is read
    # only where it is not a guess (`sequence_rule`). Not 8 (3, 8, 18, 38: neither a confirmed
    # polynomial nor geometric; the guide's `78.158, 318` is a misprint), 25-30 (the pattern is in a
    # drawing), 32 (two answers: 1, 4, 7 and 7, 4, 1) or 33 (open). 3 and 22 are written by hand: the
    # text layer splits their fractions. 10-18 share a SHORT instruction on purpose: with the book's
    # long one their one-line stems made four pairs near-duplicates (0.90); this one keeps all nine
    # under the validator's 0.85 (0.833).
    *[Entry(SB2, 's2', 5, 5, 1, 33, 'sequence', 'أجد الحدود الثلاثة التالية للمتتالية الآتية', page=48, answers=63, numbers=(n,),
            params={'stem': stem, 'ask': 'next_three', 'on_page': on_page})
      for n, stem, on_page in (
          (1, '6, 11, 16, 21, ...', ['1 6 , 11 , 16 , 21 , ...']),
          (2, '-1, 6, 13, 20, ...', ['2 -1 , 6 , 13 , 20 , ...']),
          (3, '3/2, 5/2, 7/2, 9/2, ...', ['3 3', '2 , 5', '2 , 7', '2 , 9', '2 , ...']),
          (4, '-8, -7, -6, -5, ...', ['4 -8 , -7 , -6 , -5 , ...']),
          (5, '-2, 1, 6, 13, ...', ['5 -2 , 1 , 6 , 13 , ...']),
          (6, '4, 16, 36, 64, ...', ['6 4 , 16 , 36 , 64 , ...']),
          (7, '3, 9, 27, 81, ...', ['7 3 , 9 , 27 , 81 , ...']),
          (9, '128, 64, 32, 16, ...', ['9 128, 64, 32, 16, ...']))],
    *[Entry(SB2, 's2', 5, 5, 1, 33, 'sequence', 'أكتب أول خمسة حدود وأصنّف المتتالية', page=48, answers=63, numbers=(n,),
            params={'stem': stem, 'ask': 'first_five', 'on_page': on_page})
      for n, stem, on_page in (
          (10, 'T(n) = n + 3', ['10 n + 3']), (11, 'T(n) = 3n - 1', ['11 3n - 1']),
          (12, 'T(n) = 4n + 5', ['12 4n + 5']), (13, 'T(n) = n^2 - 1', ['13 n2 - 1']),
          (14, 'T(n) = n^2 + 2', ['14 n2 + 2']), (15, 'T(n) = 200 - n^2', ['15 200 - n2']),
          (16, 'T(n) = n^3 + 1', ['16 n3 + 1']), (17, 'T(n) = n^3/2', ['17 n3', '2 18']),
          (18, 'T(n) = 3n^3 - 1', ['18 3n3 - 1']))],
    *[Entry(SB2, 's2', 5, 5, 1, 33, 'sequence', 'أجد الحد العام للمتتالية الآتية', page=48, answers=63, numbers=(n,),
            params={'stem': stem, 'ask': 'general_term', 'on_page': on_page})
      for n, stem, on_page in (
          (19, '21, 24, 27, 30, 33, ...', ['19 21, 24, 27, 30, 33, ...']),
          (20, '1, 9, 17, 25, 33, ...', ['20 1, 9, 17, 25, 33, ...']),
          (21, '10, 13, 18, 25, 34, ...', ['21 10, 13, 18, 25, 34, ...']),
          (22, '-5/2, -1, 3/2, 5, 19/2, ...', ['22 - 5', '2 , -1 , 3', '2 , 5 , 19', '2 , ...']),
          (23, '6, 13, 32, 69, 130, ...', ['23 6, 13, 32, 69, 130, ...']),
          (24, '1, 15, 53, 127, 249, ...', ['24 1, 15, 53, 127, 249, ...']))],
    Entry(SB2, 's2', 5, 5, 1, 33, 'applied',
          'الحد العام للمتتالية المعطاة في الجدول هو الاقتران الآتي، حيث a و b عددان حقيقيان. أجد قيمتي a و b',
          page=49, answers=64, numbers=(31,),
          params={'stem': 'T(n) = an + bn^2\nn: 1, 2, 3, 4, 5\nT(n): 6, 16, 30, 48, 70', 'ask': 'fit_table',
                  'unknowns': ['a', 'b'], 'on_page': ['T(n) = an + bn2', '6, 16, 30, 48, 70']}),
    # The lessons' own word problems: lesson 6.2's p.68 items 10-15 (answers on guide p.102) and p.69
    # items 16-30 (p.103; 28-30 in the appendix, p.117), lesson 6.3's p.74 items 11-13 (p.109).
    # `first`/`last` span each lesson's exercises (the tier). Not 12 (a near-duplicate of 15, 0.89),
    # 23 (of 22, 0.857: one condition, two asks), 18 («mark on the curve»; the guide's x = 2 ± √2
    # fits a slope of 1, not the -0.5 asked) or 24-26 (the derivative rows above).
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'أجد النقطة التي يكون عندها ميل منحنى الاقتران الآتي 12',
          page=68, answers=102, numbers=(10,),
          params={'stem': 'f(x) = 2x^2 - 10', 'ask': 'points_with_slope', 'slope': '12',
                  'on_page': ['12 f(x) = 2x2 - 10']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم، حيث s الموقع بالأمتار بعد t ثانية. أجد الاقتران v(t) الذي يمثل سرعة الجسم في أي لحظة',
          page=68, answers=102, numbers=(11,),
          params={'stem': 's(t) = t^3 - 6t + 3', 'ask': 'derivative_function', 'name': 'v(t)', 'on_page': ['s(t) = t3 - 6t + 3']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم، حيث s الموقع بالأمتار بعد t ثانية. أجد الزمن t عندما تكون السرعة 6 m/s',
          page=68, answers=102, numbers=(13,),
          params={'stem': 's(t) = t^3 - 6t + 3', 'ask': 'time_for_velocity', 'velocity': '6',
                  'on_page': ['s(t) = t3 - 6t + 3', '6 m/s']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم، حيث s الموقع بالأمتار بعد t ثانية. أجد الاقتران a(t) الذي يمثل تسارع الجسم',
          page=68, answers=102, numbers=(14,),
          params={'stem': 's(t) = t^3 - 6t + 3', 'ask': 'derivative_function', 'name': 'a(t)', 'order': 2,
                  'on_page': ['s(t) = t3 - 6t + 3']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم، حيث s الموقع بالأمتار بعد t ثانية. أجد تسارع الجسم عند الزمن المعطى',
          page=68, answers=102, numbers=(15,),
          params={'stem': 's(t) = t^3 - 6t + 3\nt = 5', 'ask': 'acceleration_at', 'at': '5',
                  'on_page': ['s(t) = t3 - 6t + 3', 't = 5']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', DERIVATIVE_AR, page=69, answers=103, numbers=(16,),
          params={'stem': 'f(x) = 0.5x^3 - 3x^2 + 4x', 'ask': 'derivative_function', 'pair': 'derivative',
                  'on_page': ['f(x) = 0.5x3 - 3x2 + 4x']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'أجد ميل منحنى الاقتران الآتي عند نقاط تقاطعه مع المحور x',
          page=69, answers=103, numbers=(17,),
          params={'stem': 'f(x) = 0.5x^3 - 3x^2 + 4x', 'ask': 'x_intercept_slopes',
                  'on_page': ['f(x) = 0.5x3 - 3x2 + 4x']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'أجد معادلة مماس منحنى الاقتران الآتي عند النقطة التي إحداثيها x يساوي 1',
          page=69, answers=103, numbers=(19,),
          params={'stem': 'f(x) = 3x^3 + 2', 'ask': 'tangent', 'at': '1', 'on_page': ['f(x)=3x3 +2']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'تقع النقطة P(-2, b) على منحنى الاقتران الآتي. أجد قيمة b',
          page=69, answers=103, numbers=(20,),
          params={'stem': 'g(x) = 3x^3 - x^2 - 7x + 4', 'ask': 'point_value', 'at': '-2', 'unknown': 'b',
                  'on_page': ['g(x) = 3x3 - x2 - 7x + 4', 'P(-2, b)']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'أجد قيم x التي يكون عندها ميل منحنى الاقتران الآتي صفرًا',
          page=69, answers=103, numbers=(21,),
          params={'stem': 'g(x) = 3x^3 - x^2 - 7x + 4', 'ask': 'zero_slope_x',
                  'on_page': ['g(x) = 3x3 - x2 - 7x + 4']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied',
          'إذا كانت قيمة ميل منحنى المعادلة الآتية عندما x = 2 هي -12، حيث a عدد ثابت، فأجد قيمة الثابت a',
          page=69, answers=103, numbers=(22,),
          params={'stem': 'y = x^3 - 2ax', 'ask': 'param_critical', 'param': 'a', 'at': '2', 'slope': '-12',
                  'on_page': ['-12', 'y = x3 - 2ax', 'x = 2']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'أجد قيمة الثابت k إذا كان ميل منحنى الاقتران الآتي عند النقطة (4, 0) هو 2',
          page=69, answers=103, numbers=(27,),
          params={'stem': 'f(x) = kx(x - 4)', 'ask': 'param_critical', 'param': 'k', 'at': '4', 'slope': '2',
                  'on_page': ['f(x) = kx (x-4)', '2 (4, 0)']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'أجد النقطتين على منحنى الاقتران الآتي اللتين تساوي عندهما مشتقة الاقتران 4',
          page=69, answers=117, numbers=(28,),
          params={'stem': 'f(x) = 1/3 x^3 - 5x + 4', 'ask': 'points_with_slope', 'slope': '4',
                  'on_page': ['4 f(x) = 1', '3 x3 - 5x + 4']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied', 'أجد قيمتي a و b إذا كان ميل منحنى الاقتران الآتي عند النقطة (2, -3) صفرًا',
          page=69, answers=117, numbers=(29,),
          params={'stem': 'y = ax^3 + bx^2 + 5', 'ask': 'fit_point_slope', 'point': ('2', '-3'),
                  'unknowns': ['a', 'b'], 'prose': True, 'on_page': ['y = ax3 + bx2 + 5', '(2, -3)']}),
    Entry(SB2, 's2', 6, 2, 1, 30, 'applied',
          'أُطلقت قذيفة من سطح الأرض رأسيًّا إلى الأعلى، ويمثل الاقتران الآتي موقعها s بالأمتار بعد t ثانية من إطلاقها. ما سرعة القذيفة عندما يكون موقعها 980 m فوق سطح الأرض؟',
          page=69, answers=117, numbers=(30,),
          params={'stem': 's(t) = -4.9t^2 + 147t', 'ask': 'velocity_at_position', 'position': '980',
                  'on_page': ['980 m', 's(t) = -4.9t2 + 147t']}),
    Entry(SB2, 's2', 6, 3, 1, 13, 'applied', 'يمثل الاقتران الآتي ارتفاع سهم عن سطح الأرض بالأمتار بعد t ثانية من إطلاقه. أجد سرعة السهم عند الزمن المعطى',
          page=74, answers=109, numbers=(11,),
          params={'stem': 'h(t) = 1.2 + 19.6t - 4.9t^2\nt = 3', 'ask': 'velocity_at', 'at': '3',
                  'on_page': ['h(t)= 1.2 + 19.6t - 4.9t2']}),
    Entry(SB2, 's2', 6, 3, 1, 13, 'applied', 'يمثل الاقتران الآتي ارتفاع سهم عن سطح الأرض بالأمتار بعد t ثانية من إطلاقه. أستعمل المشتقة لإيجاد أعلى ارتفاع يصله السهم',
          page=74, answers=109, numbers=(12,),
          params={'stem': 'h(t) = 1.2 + 19.6t - 4.9t^2', 'ask': 'max_value', 'unit': 'm',
                  'on_page': ['h(t)= 1.2 + 19.6t - 4.9t2']}),
    Entry(SB2, 's2', 6, 3, 1, 13, 'applied',
          'يمثل الاقتران الآتي مساحة مستطيل بالمتر المربع، حيث x الطول بالمتر. ما أكبر مساحة ممكنة للمستطيل؟',
          page=74, answers=109, numbers=(13,),
          params={'stem': 'A(x) = x(50 - x)', 'ask': 'max_value', 'unit': 'm^2', 'on_page': ['A(x) = x(50-x)']}),
    # Lesson 6.1 (estimating slope), p.61-62. The book asks for estimates and the guide accepts
    # any close answer (p.94, p.95, appendix p.116); the key is the exact value, which is the
    # number the guide prints where it prints one. `first`/`last` span the lesson's 27 exercises
    # (the tier). Not 1-3 (read off a drawn curve the text never gives), 4, 5, 8, 9, 17, 18, 22
    # (drawing), 6-7 (a function known only from a table), 19, 20, 23 (a curve known only from a
    # table; the guide's 10.5 for 23 is an estimate, the fitted curve gives 10), 27 (open).
    *[Entry(SB2, 's2', 6, 1, 1, 27, 'applied', 'أقدّر ميل منحنى الاقتران الآتي عند النقطة المعطاة',
            page=61, answers=94, numbers=(n,),
            params={'stem': f'{curve}\n{point}', 'ask': 'slope_at_point',
                    'on_page': [f'{point} {curve.replace("^", "")}' if n != 10 else curve.replace('^', ''), point]})
      for n, curve, point in (
          (10, 'f(x) = 0.1x^3', '(2, 0.8)'),
          (11, 'y = 4x^2 + 1', '(1, 5)'), (12, 'y = 3 + 2x^2', '(-1, 5)'), (13, 'y = 1 - x^2', '(-1, 0)'),
          (14, 'y = 5x^3 + 1', '(0, 1)'), (15, 'y = 9 - x^2', '(2, 5)'), (16, 'y = 8 - 2x', '(1, 6)'))],
    Entry(SB2, 's2', 6, 1, 1, 27, 'applied',
          'يبيّن الجدول الآتي موقع درّاجة نارية s بالأمتار بعد t ثانية من بدء حركتها. أحسب السرعة المتوسطة للدرّاجة في الفترة الزمنية المعطاة',
          page=62, answers=95, numbers=(21,),
          params={'stem': 't: 0, 1, 2, 3, 4, 5\ns(t): 0, 2, 8, 18, 32, 50\n[1, 3]', 'ask': 'average_velocity',
                  'on_page': ['5 4 3 2 1 0 t', '50 32 18 8 2 0 s(t)', '[1, 3]']}),
    Entry(SB2, 's2', 6, 1, 1, 27, 'applied',
          'يمثل الاقتران الآتي موقع سيارة تتحرك في مسار مستقيم، حيث s الموقع بالأمتار بعد t ثانية، و a و b عددان ثابتان. أستعمل الجدول الآتي لإيجاد قيمة كل من a و b',
          page=62, answers=116, numbers=(24,),
          params={'stem': 's(t) = at + bt^2\nt: 0, 1, 2, 3, 4\ns(t): 0, 5, 12, 21, 32', 'ask': 'fit_table',
                  'unknowns': ['a', 'b'], 'prose': True,
                  'on_page': ['s(t) = at + bt 2', '4 3 2 1 0', '32 21 12 5 0']}),
    Entry(SB2, 's2', 6, 1, 1, 27, 'applied',
          'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم، حيث s الموقع بالأمتار بعد t ثانية. أقدّر سرعة الجسم عند الزمن المعطى',
          page=62, answers=116, numbers=(25,),
          params={'stem': 's(t) = 3t - t^2\nt = 2', 'ask': 'velocity_at', 'at': '2',
                  'on_page': ['s(t) = 3t - t2', 't = 2']}),
    Entry(SB2, 's2', 6, 1, 1, 27, 'applied',
          'أقدّر ميل منحنى الاقتران الآتي عند نقطتي تقاطعه مع المحور x، وعند نقطة تقاطعه مع المحور y',
          page=62, answers=116, numbers=(26,),
          params={'stem': 'f(x) = x^2 - 6x - 16', 'ask': 'intercept_slopes', 'on_page': ['f(x) = x2 - 6x - 16']}),
    # The unit-6 test's multiple choice, read from SB2_READINGS. The guide circles its key, which
    # the text layer does not carry, so these are `computed`. `choices` is the page's whole run.
    Entry(SB2, 's2', 6, 1, 1, 1, 'reading', 'ما ميل منحنى الاقتران الآتي عند قيمة x المعطاة؟', page=76,
          params={'check': 'slope_at', 'choices': (1, 2, 3, 4)}, unit_test=True),
    Entry(SB2, 's2', 6, 2, 2, 2, 'reading', 'ما مشتقة الاقتران الآتي؟', page=76,
          params={'check': 'derivative', 'choices': (1, 2, 3, 4)}, unit_test=True),
    Entry(SB2, 's2', 6, 3, 3, 3, 'reading', 'ما قيمة x التي يكون عندها للاقتران الآتي قيمة عظمى؟', page=76,
          params={'check': 'max_at', 'choices': (1, 2, 3, 4)}, unit_test=True),
    Entry(SB2, 's2', 6, 2, 4, 4, 'reading',
          'يمثل الاقتران الآتي موقع جسم يتحرك في مسار مستقيم (s بالأمتار، t بالثواني). ما سرعة الجسم بوحدة m/s عند الزمن المعطى؟',
          page=76, params={'check': 'velocity_at', 'choices': (1, 2, 3, 4)}, unit_test=True),
    Entry(SB2, 's2', 6, 3, 30, 30, 'reading', 'ما جميع قيم x التي يكون عندها للاقتران الآتي قيم عظمى أو صغرى محلية؟',
          page=77, params={'check': 'extrema_at', 'choices': (30, 31)}, unit_test=True),
    Entry(SB2, 's2', 6, 3, 31, 31, 'reading', 'ما عدد النقاط الحرجة للاقتران الآتي؟', page=77,
          params={'check': 'critical_count', 'choices': (30, 31)}, unit_test=True),
    # The unit-5 test's multiple choice, p.50, read from SB2_READINGS and served to the lesson each
    # tests; `computed` (the guide circles its key). Not 4: its options are Arabic words (degree names),
    # though it stays in `choices`, which must be the page's whole run.
    *[Entry(SB2, 's2', 5, lesson, n, n, 'reading', instruction, page=50, unit_test=True,
            params={'check': check, 'choices': tuple(range(1, 10)), 'defs_first': True})
      for n, lesson, check, instruction in (
          (1, 5, 'general_term', 'ما الحد العام للمتتالية الآتية؟'),
          (2, 1, 'value', 'ما قيمة المقدار الآتي؟'),
          (3, 1, 'expr', 'ما ناتج المقدار الآتي؟'),
          (5, 3, 'value', 'ما قيمة الاقتران المركّب الآتي؟'),
          (6, 4, 'value', 'ما قيمة الاقتران العكسي الآتي؟'),
          (7, 2, 'h_asymptote', 'ما خط التقارب الأفقي لمنحنى الاقتران الآتي؟'),
          (8, 5, 'nth_term:10', 'ما الحد العاشر في المتتالية الآتية؟'),
          (9, 2, 'domain', 'ما مجال الاقتران الآتي؟'))],
    # The unit test's open items (student p.50-51, answers on guide p.65-66), each served to its
    # lesson. 13 is restated as lesson 5.2 asks it (asymptotes, domain and range; the graph is not
    # asked), 14-17's table as the sequence it holds (tables 1, 2, 3 seat 5, 8, 11), 21's domains as
    # the inverse with its domain. 19 leaves out g, which it does not use: with it, 19 and 20 differ
    # by one token. Not 22-23 (the line's intercept, 200, is only in the figure) or 24-26 (the card
    # pattern is only in drawings).
    *[Entry(SB2, 's2', 5, 1, n, n, 'poly_ops', 'أجد ناتج ما يأتي بالصورة القياسية', page=50, answers=65,
            unit_test=True, params={'stem': stem, 'pair': 'line', 'on_page': on_page})
      for n, stem, on_page in (
          (10, 'f(x) = 2x^2 - 4x + 1\ng(x) = 6x^3 - 7x + 3\nx^2f(x) + g(x)',
           ['f(x)=2x2 -4x+1, g(x)=6x3 -7x+ 3', 'x2f(x) + g(x)']),
          (11, 'h(x) = 3x^2 - 4x\nj(x) = 4x^3 + 2x + 5\nh(x) · j(x)',
           ['h(x) = 3x2 -4x, j(x) = 4x3 +2x +5', 'h(x) . j(x)']))],
    Entry(SB2, 's2', 5, 2, 12, 12, 'rational', 'أجد ناتج القسمة والباقي', page=50, answers=65, unit_test=True,
          params={'stem': '(8x^3 + 12x - 5) ÷ (2x + 3)', 'ask': 'divide', 'on_page': ['2x + 3', '8x3 + 12x -5']}),
    Entry(SB2, 's2', 5, 2, 13, 13, 'rational', 'أجد خطوط التقارب لمنحنى الاقتران الآتي، ومجاله، ومداه', page=50,
          answers=65, unit_test=True,
          params={'stem': 'f(x) = 4/(2 - x)', 'ask': 'asymptotes', 'on_page': ['f(x) = 4', '2-x']}),
    *[Entry(SB2, 's2', 5, 5, n, n, 'sequence', instruction, page=51, answers=66, unit_test=True,
            params={'stem': stem, 'ask': ask, **extra, 'on_page': ['1 2 3 4 5', '5 8 11', *on_page]})
      for n, instruction, stem, ask, extra, on_page in (
          (14, 'يجلس 5 طلبة حول طاولة، و8 حول طاولتين متلاصقتين، و11 حول 3 طاولات. إذا كان T(n) عدد الطلبة حول n طاولة متلاصقة، فأجد ما يأتي',
           '5, 8, 11, ...\nT(4), T(5)', 'terms_at', {'at': (4, 5)}, []),
          (15, 'الحدود الآتية أعداد الطلبة الذين يجلسون حول طاولة، وطاولتين، و3 طاولات متلاصقة. أجد الحد العام',
           '5, 8, 11, ...', 'general_term', {}, []),
          (16, 'إذا كان T(n) عدد الطلبة الذين يجلسون حول n طاولة متلاصقة، فما عدد الطلبة حول 13 طاولة متلاصقة؟',
           '5, 8, 11, ...\nT(13)', 'terms_at', {'at': (13,)}, ['13']),
          (17, 'تنوي المدرسة حفلًا لـ 200 طالب. إذا كان T(n) عدد الطلبة الذين يجلسون حول n طاولة متلاصقة، فكم طاولة متلاصقة تلزم؟',
           '5, 8, 11, ...\nT(n) = 200', 'least_n', {'reach': 200}, ['200']))],
    Entry(SB2, 's2', 5, 4, 18, 18, 'inverse', 'أجد الاقتران العكسي للاقتران الآتي', page=51, answers=66, unit_test=True,
          params={'stem': 'g(x) = 1/(x + 1) + 2, x ≠ -1', 'ask': 'inverse',
                  'on_page': ['g(x) = 1', 'x + 1 +2, x ≠ -1', 'g-1(x)']}),
    *[Entry(SB2, 's2', 5, 3, n, n, 'composition', 'أجد قاعدة الاقتران المركّب الآتي', page=51, answers=66,
            unit_test=True, params={'stem': stem, 'ask': 'rule', 'on_page': on_page})
      for n, stem, on_page in (
          (19, 'f(x) = 4x - 3\n(f◦f)(x)', ['f(x) = 4x -3', '(f◦f)(x)']),
          (20, 'f(x) = 4x - 3\ng(x) = 1/(x + 1) + 2, x ≠ -1\n(g◦f)(x)',
           ['f(x) = 4x -3, g(x) = 1', 'x + 1 +2, x ≠ -1', '(g◦f)(x)']))],
    Entry(SB2, 's2', 5, 4, 21, 21, 'inverse', 'أجد الاقتران العكسي للاقتران الآتي، مُحدِّدًا مجاله', page=51,
          answers=66, unit_test=True,
          params={'stem': 'f(x) = √(4 - x)', 'ask': 'inverse', 'natural_domain': True,
                  'on_page': ['f(x) = √4-x', 'f-1(x)']}),
    # Lesson 7.1, vectors in the coordinate plane (student p.86-87), verified only from guide p.86-87's
    # entries that name or pair a value (`pair_vector`); a bare vector or number never verifies. The book
    # gives 1-6 as two points with no names; the guide reads the first as the start, and so do we, naming
    # them A and B. Not 7-13 and 23 (the answer is in the figure), 31 (find the error) or 32 (open), and not
    # 20-21: FG and GF score 1.0 against OM (22), whose stem differs only in the two-letter name.
    *[Entry(SB2, 's2', 7, 1, 1, 32, 'vector',
            'أكتب المتجه AB بالصورة الإحداثية، ثم أجد مقداره، حيث A نقطة بدايته، وB نقطة نهايته',
            page=86, answers=130, numbers=(n,), params={'stem': stem, 'ask': 'from_points', 'on_page': [frag]})
      for n, stem, frag in (
          (1, 'A(2, 5)\nB(4, -1)', '(2, 5) , (4, -1)'),
          (2, 'A(-4, 7)\nB(-3, 0)', '(-4, 7) , (-3, 0)'),
          (3, 'A(6, -2)\nB(8, 1)', '(6, -2), (8, 1)'),
          (4, 'A(4, -9)\nB(3, -5)', '(4, -9), (3, -5)'),
          (5, 'A(-1.5, 3)\nB(0.5, -4)', '(-1.5, 3), (0.5, -4)'),
          (6, 'A(-6, -2/3)\nB(-2, -1/3)', '(-6, - 2\n3 ), (-2, - 1\n3 )'))],
    *[Entry(SB2, 's2', 7, 1, 1, 32, 'vector', 'أجد مقدار المتجه الآتي', page=86, answers=130, numbers=(n,),
            params={'stem': f'v = {vec}', 'ask': 'magnitude', 'name': 'v', 'on_page': [vec]})
      for n, vec in ((14, '〈2,-6〉'), (15, '〈7,-8〉'), (16, '〈-1,-1〉'), (17, '〈3,5〉'), (18, '〈0,0〉'), (19, '〈2, 9〉'))],
    *[Entry(SB2, 's2', 7, 1, 1, 32, 'vector',
            'إذا كانت M نقطة منتصف FG، وكانت O نقطة الأصل، فأكتب المتجه الآتي بالصورة الإحداثية',
            page=86, answers=130, numbers=(n,),
            params={'stem': f'F(4, 2)\nG(2, 6)\n{want}', 'ask': 'named', 'mid': ('M', 'F', 'G'),
                    'on_page': ['F(4, 2)', 'G(2, 6)', want]})
      for n, want in ((22, 'OM'),)],
    Entry(SB2, 's2', 7, 1, 1, 32, 'vector',
          'يطارد ثعلب أرنبًا على منحدر. أكتب السرعة المتجهة v للثعلب بالصورة الإحداثية إذا كانت سرعتاه الأفقية والرأسية كما يأتي',
          page=86, answers=130, numbers=(24,),
          params={'stem': 'vx = 27 km/h\nvy = 25 km/h', 'ask': 'components', 'name': 'v',
                  'on_page': ['vx = 27 km/h', 'vy = 25 km/h']}),
    Entry(SB2, 's2', 7, 1, 1, 32, 'vector',
          'تدفع نور عربة بقوة F، مقدارها وقياس زاويتها θ مع المحور الأفقي كما يأتي. أكتب متجه القوة بالصورة الإحداثية',
          page=87, answers=131, numbers=(25,),
          params={'stem': '|F| = 350 N\nθ = 63°', 'ask': 'polar', 'name': 'F', 'on_page': ['350N', '63°']}),
    *[Entry(SB2, 's2', 7, 1, 1, 32, 'vector',
            'أكتب المتجه v بالصورة الإحداثية إذا كان مقداره كما يأتي، ويصنع زاوية قياسها θ مع محور x',
            page=87, answers=131, numbers=(n,),
            params={'stem': f'|v| = {r}\nθ = {deg}°', 'ask': 'polar', 'name': 'v',
                    'on_page': [f'| v | = {r}', f'{deg}°']})
      for n, r, deg in ((26, 27, 90), (27, 10, 320))],
    Entry(SB2, 's2', 7, 1, 1, 32, 'vector',
          'خرج عبد الرحمن من منزله وسار بخط مستقيم شرقًا (E) إلى المسجد، ثم خرج منه وسار بخط مستقيم جنوبًا (S) '
          'إلى منزل صديقه يحيى، '
          'كما يأتي. أعبّر عن المسار بين منزل عبد الرحمن ومنزل صديقه على شكل متجه بالصورة الإحداثية',
          page=87, answers=131, numbers=(28,),
          params={'stem': 'E 248 m\nS 562 m', 'ask': 'legs', 'on_page': ['248 m', '562 m']}),
    Entry(SB2, 's2', 7, 1, 1, 32, 'vector', 'إذا كانت A نقطة بداية المتجه AB، وB نقطة نهايته، فأجد إحداثيي النقطة B',
          page=87, answers=131, numbers=(29,),
          params={'stem': 'A(1, 2)\nB(3, y)\n|AB| = √13', 'ask': 'end_from_length',
                  'on_page': ['|AB| = √13', 'A(1, 2)', 'B(3, y)']}),
    Entry(SB2, 's2', 7, 1, 1, 32, 'vector', 'أجد قيم b التي يكون عندها مقدار المتجه v كما يأتي', page=87, answers=131,
          numbers=(30,), params={'stem': 'v = 〈4, b〉\n|v| = 5', 'ask': 'component_from_length', 'name': 'v',
                                 'on_page': ['〈4, b〉', '5']}),
    # Lesson 7.2, adding, subtracting and scaling vectors (student p.94-95), every item `computed`: the guide
    # prints 12-15 only as bare vectors (never an entry) and sends 20-27 and 33 to an answer appendix that has no
    # text. Only the numbered exercises with a fixed stem: not 1-11, 16-19, 28-32 (a figure or a drawing) nor 34-47
    # (grid positions, ratios, proofs). A stem keeps only the vectors its expression uses (`solve_vector` refuses
    # another), so 12-15 and 21-26 do not repeat their givens. 21-26 ask the student to draw the result: we ask
    # for the vector. Not 24 (23 with its operands swapped: 1.00) nor 26 (0.92 against 21). The p.93 «أتحقق من
    # فهمي» items have no number and are left to their own slice.
    *[Entry(SB2, 's2', 7, 2, 1, 47, 'vector', 'أجد ناتج العملية الآتية على المتجهات المعطاة، وأكتبه بالصورة الإحداثية',
            page=94, answers=139, numbers=(n,), params={'stem': stem, 'ask': 'ops', 'on_page': frags})
      for n, stem, frags in (
          (12, 'a = 〈34, -86〉\nc = 〈9, -1〉\na + c', ['〈34,-86〉', '〈9, -1〉', 'a + c']),
          (13, 'a = 〈34, -86〉\nb = 〈-65, 17〉\nb - a', ['〈34,-86〉', '〈-65, 17〉', 'b-a']),
          (14, 'b = 〈-65, 17〉\nc = 〈9, -1〉\n3c + b', ['〈-65, 17〉', '〈9, -1〉', '3 c + b']),
          (15, 'a = 〈34, -86〉\nb = 〈-65, 17〉\nc = 〈9, -1〉\na + b - 2c',
           ['〈34,-86〉', '〈-65, 17〉', '〈9, -1〉', 'a + b - 2c']))],
    Entry(SB2, 's2', 7, 2, 1, 47, 'vector', 'أجد قيمة كل من x وy إذا كان المتجهان الآتيان متساويين',
          page=94, numbers=(20,),
          params={'stem': '〈7, -5〉 = 〈3x - y, y - x^2〉', 'ask': 'vector_equation',
                  'on_page': ['〈7, -5〉 = 〈3x-y, y-x2'],
                  'note': 'guide p.94 prints «y = 4, x = 1» and «y = -1, x = 2»: the system gives (1, -4) and (2, -1), '
                          'so the first pair is one sign short (the text layer may have dropped the minus) and is not an entry'}),
    *[Entry(SB2, 's2', 7, 2, 1, 47, 'vector', 'أجد المتجه الآتي، وأكتبه بالصورة الإحداثية',
            page=94, numbers=(n,),
            params={'stem': stem, 'ask': 'ops', 'on_page': frags,
                    'note': 'the guide sends this answer to its answer appendix, which has no text in the source'})
      for n, stem, frags in (
          (21, 'e = 〈-3, -2〉\nf = 〈2, 4〉\ne + f', ['〈-3, -2〉', '〈2, 4〉', 'e + f']),
          (22, 'f = 〈2, 4〉\n3f', ['〈2, 4〉', '3 f']),
          (23, 'e = 〈-3, -2〉\nf = 〈2, 4〉\ne - f', ['〈-3, -2〉', '〈2, 4〉', 'e - f']),
          (25, 'e = 〈-3, -2〉\n4e', ['〈-3, -2〉', '4 e']))],
    Entry(SB2, 's2', 7, 2, 1, 47, 'vector', 'أجد مقدار كل من المتجهين الآتيين',
          page=94, numbers=(27,),
          params={'stem': 'd = 〈5, 9〉\ne = 〈11, -8〉\n|1/3 e|\n|4d - 3e|', 'ask': 'ops',
                  'on_page': ['〈5, 9〉', '〈11, -8〉', '| 1\n3 e |', '4 d-3 e'],
                  'note': 'the guide sends this answer to its answer appendix, which has no text in the source'}),
    Entry(SB2, 's2', 7, 2, 1, 47, 'vector',
          'أبحر قارب سياحي مسافة 40 km جنوبًا (S)، ثم تحرك مسافة 70 km في اتجاه الشرق (E). '
          'أستعمل جمع المتجهات لأكتب متجهًا يمثل محصلة رحلة القارب، وأجد بعده عن نقطة انطلاقه',
          page=95, numbers=(33,),
          params={'stem': 'S 40 km\nE 70 km', 'ask': 'legs', 'distance': True, 'on_page': ['70 km', '40 km'],
                  'note': 'the guide sends this answer to its answer appendix, which has no text in the source; '
                          'the text layer scrambles the order of the two legs, read here as 40 km south then 70 km east'}),
    # Lesson 7.3, the scalar (dot) product (student p.100-101). Verified only where the guide names or works out the
    # value: 10 (`a . e = 1` with its verdict), 11 (`b = -8`), 12 (`θ = cos -1 (46 ÷ 408000) ≈ 89.9935°`, whose
    # arithmetic is checked). 1-9 are bare numbers there and stay computed; 16's «≈ 740 J» is not the value (740.6);
    # 22 and 23 go to an answer appendix with no text. Not 13-15 (a figure), 17-19 (proofs) nor 20-21 (open).
    *[Entry(SB2, 's2', 7, 3, 1, 23, 'vector', 'أجد ناتج الضرب القياسي للمتجهين الآتيين',
            page=100, answers=146, numbers=(n,),
            params={'stem': f'{a} = 〈{p}〉\n{b} = 〈{q}〉\n{a} • {b}', 'ask': 'dot', 'pair': 'dot',
                    'on_page': [f'〈{p}〉', f'〈{q}〉']})
      for n, a, p, b, q in ((1, 'a', '6, 8', 'b', '4, -3'), (2, 'u', '-3, 11', 'v', '-9, 4'),
                            (3, 'c', '-12, 43', 'v', '22, 14'), (4, 'd', '21, 32', 'e', '-21, 25'))],
    *[Entry(SB2, 's2', 7, 3, 1, 23, 'vector',
            'أجد ناتج الضرب القياسي للمتجهين a وb إذا كان مقدارهما وقياس الزاوية المحصورة بينهما كما يأتي',
            page=100, answers=146, numbers=(n,),
            params={'stem': f'|a| = {ra}\n|b| = {rb}\nθ = {deg}°', 'ask': 'dot_mag', 'pair': 'dot',
                    'on_page': [f'|a|={ra}', f'|b|={rb}', f'{deg}°']})
      for n, ra, rb, deg in ((5, 9, 6, 42), (6, 34, 76, 120))],
    Entry(SB2, 's2', 7, 3, 1, 23, 'vector', 'أجد قياس الزاوية بين المتجهين الآتيين، لأقرب جزء من عشرة',
          page=100, answers=146, numbers=(7,),
          params={'stem': 'a = 〈7, 10〉\nb = 〈4, -10〉\nθ', 'ask': 'angle', 'pair': 'dot',
                  'on_page': ['〈7, 10〉', '〈4, -10〉']}),
    *[Entry(SB2, 's2', 7, 3, 1, 23, 'vector',
            'أجد ناتج الضرب القياسي للمتجهين الآتيين، ثم أجد قياس الزاوية المحصورة بينهما',
            page=100, answers=146, numbers=(n,),
            params={'stem': f'{a} = 〈{p}〉\n{b} = 〈{q}〉\n{a} • {b}\nθ', 'ask': 'dot_angle', 'pair': 'dot',
                    'on_page': [f'〈{p}〉', f'〈{q}〉']})
      for n, a, p, b, q in ((8, 'c', '2, 4', 'd', '-24, 12'), (9, 'a', '4, 16', 'k', '8, -2'))],
    Entry(SB2, 's2', 7, 3, 1, 23, 'vector', 'أحدّد إذا كان المتجهان الآتيان متعامدين أم لا، مبرّرًا إجابتي',
          page=100, answers=146, numbers=(10,),
          params={'stem': 'a = 〈11, -8〉\ne = 〈3, 4〉', 'ask': 'perpendicular', 'pair': 'dot',
                  'on_page': ['〈11, -8〉', '〈3, 4〉']}),
    Entry(SB2, 's2', 7, 3, 1, 23, 'vector', 'إذا كان المتجهان الآتيان متعامدين، فأجد قيمة b',
          page=100, answers=146, numbers=(11,),
          params={'stem': 'r = 〈3, -4〉\ns = 〈b, b + 2〉\nr ⊥ s', 'ask': 'dot_param', 'pair': 'dot',
                  'on_page': ['〈3, -4〉', '〈b, b+2〉']}),
    Entry(SB2, 's2', 7, 3, 1, 23, 'vector',
          'تسحب شاحنة سيارة بقوة F ومسافة مقطوعة d، وشغل مبذول W كما يأتي. أجد قياس زاوية السحب',
          page=101, answers=147, numbers=(12,),
          params={'stem': '|F| = 34 N\n|d| = 12 km\nW = 46 J', 'ask': 'work_angle', 'places': 4, 'pair': 'dot',
                  'on_page': ['|F|=34N', '|d|=12km', 'W=46J']}),
    Entry(SB2, 's2', 7, 3, 1, 23, 'vector',
          'دفع محمد عربة طفلته بقوة F وبزاوية θ، ومسافة d كما يأتي. أجد مقدار الشغل الذي بذله لدفع العربة '
          'بوحدة جول (J)، بإهمال قوة الاحتكاك',
          page=101, numbers=(16,),
          params={'stem': '|F| = 70 N\n|d| = 18 m\nθ = 54°', 'ask': 'work', 'on_page': [],
                  'also_on': [(96, ['70N', '54°', '18m'])],
                  'note': 'the opening problem of the lesson (student p.96); guide p.147 prints «W = 70 × 18 × cos 54° ≈ 740 J», '
                          'but the value is 740.6 (1260 cos 54°), so the printed line is not an entry'}),
    Entry(SB2, 's2', 7, 3, 1, 23, 'vector',
          'أبيّن باستعمال المتجهات أن المثلث الذي رؤوسه النقاط الآتية متطابق الضلعين، ثم أجد قياسات جميع زواياه',
          page=101, numbers=(22,),
          params={'stem': 'A(6, -2)\nB(1, 5)\nC(-4, -2)', 'ask': 'triangle',
                  'on_page': ['(6,-2)', '(1,5)', '(-4,-2)'],
                  'note': 'the guide sends this answer to its answer appendix, which has no text in the source; '
                          'the book names no vertices, A, B, C follow the order it lists them'}),
    Entry(SB2, 's2', 7, 3, 1, 23, 'vector', 'إذا كان المتجهان الآتيان متوازيين، فما قيمة r؟',
          page=101, numbers=(23,),
          params={'stem': 'a = 〈-1, r〉\nb = 〈2, -3〉\na ∥ b', 'ask': 'dot_param',
                  'on_page': ['〈-1,r〉', '〈2,-3〉'],
                  'note': 'the guide sends this answer to its answer appendix, which has no text in the source'}),
]
MAX_EXP = {'system': 12, 'derivative': 9, 'derivative_at': 9, 'extrema': 9, 'mcq_pair': 9, 'unit_open': 9, 'reading': 0}


# ── text access ──────────────────────────────────────────────────────────────
def page_text(source_id: str, page: int) -> str:
    pages = json.loads((EXTRACTED / f'{source_id}.json').read_text(encoding='utf-8'))['text']
    x = pages[page - 1]
    return x.get('text', '') if isinstance(x, dict) else x


def exercise_page(source_id: str, unit: int, lesson: int) -> int:
    index = json.loads((EXERCISES / source_id / 'index.json').read_text(encoding='utf-8'))
    return next(l['page'] for l in index['lessons'] if l['unit'] == unit and l['lesson'] == lesson)


def curriculum_lesson_id(semester: str, unit: int, lesson: int) -> str | None:
    """Mirror of `curriculumLessonId` in artifacts/mobile/services/bookExercises.ts."""
    if unit == 1:
        return None if lesson == 1 else f'kbl-math-{semester}-nccd-u1_l{lesson - 1}'
    return f'kbl-math-{semester}-nccd-u{unit}_l{lesson}'


# ── segmentation ─────────────────────────────────────────────────────────────
# A marker is a number then a tab, after line start, a tab or a space ("-6x 4 ⇥"
# is the marker 4, not an exponent). Numbering is sequential from `start`, which
# is what stops a stray figure label from splitting an item.
MARK = re.compile(r'(?:^|(?<=[\t ]))(\d{1,2})[ ]*\t', re.M)


def split_items(text: str, start: int = 1) -> dict[int, str]:
    marks, want = [], start
    for m in MARK.finditer(text):
        if int(m.group(1)) == want:
            marks.append((want, m.start(), m.end()))
            want += 1
    out: dict[int, str] = {}
    for i, (n, _s, e) in enumerate(marks):
        stop = marks[i + 1][1] if i + 1 < len(marks) else len(text)
        out[n] = text[e:stop].strip()
    return out


# A unit-test question is headed by an Arabic line ending in its number.
QHEAD = re.compile(r'^(?=.*[؀-ۿﭐ-﷿ﹰ-﻿]).*[\t ](\d{1,2})$', re.M)


def split_questions(text: str) -> dict[int, str]:
    heads, want = [], 1
    for m in QHEAD.finditer(text):
        if int(m.group(1)) == want:
            heads.append(m)
            want += 1
    out: dict[int, str] = {}
    for i, m in enumerate(heads):
        stop = heads[i + 1].start() if i + 1 < len(heads) else len(text)
        out[i + 1] = text[m.end():stop].strip()
    return out


def lead_math(body: str) -> str:
    """The body up to its first Arabic character: what follows is the next section's prose."""
    m = ARABIC.search(body)
    return (body[:m.start()] if m else body).strip()


# ── guide p.47: the open questions of the unit test ─────────────────────────
# This page is segmented by anchors written for THIS page only: its items are
# not tab-marked like the exercise pages, and 10 and 11 share one system that
# sits in the middle of their Arabic prose. Anything not found exactly once is
# left out of the result (build() quarantines it as `item_not_found`); nothing is
# guessed, and Arabic never reaches SymPy.
def nfkc(s: str) -> str:
    """The text layer gives Arabic in presentation forms; NFKC restores the letters."""
    return unicodedata.normalize('NFKC', s)


C_TOKEN = re.compile(r'(?<![A-Za-z])c(?![A-Za-z])')
# The `c` that item 10 replaces by its value: touching a digit (`2c`) or a letter it would be
# a product or a name, and `2c` with c = 8 is 16, not 28.
C_ISOLATED = re.compile(r'(?<![A-Za-z0-9])c(?![A-Za-z0-9])')
ITEM_END = re.compile(r'[\t ]\s*(\d{1,2})\s*$')   # an Arabic instruction line ends with its number


def item_ends(lines: list[str]) -> dict[int, list[int]]:
    out: dict[int, list[int]] = {}
    for i, l in enumerate(lines):
        if ARABIC.search(l) and (m := ITEM_END.search(l)):
            out.setdefault(int(m.group(1)), []).append(i)
    return out


def split_unit_open(text: str) -> dict[int, str]:
    """Raw Latin stems, by item number, for the items of this page that can be read."""
    lines = text.split('\n')
    out: dict[int, str] = {}
    last_plain = -1
    # Items 6-9: one line `N <first equation>` (a space, not a tab) and the equation under it.
    for n in (6, 7, 8, 9):
        heads = [i for i, l in enumerate(lines) if re.match(rf'{n} \S', l)]
        if len(heads) != 1:
            continue
        i = heads[0]
        second = lines[i + 1] if i + 1 < len(lines) else ''
        first = lines[i][len(str(n)) + 1:]
        if ARABIC.search(first) or ARABIC.search(second) or '=' not in first or '=' not in second \
                or re.match(r'\d{1,2} ', second):
            continue
        out[n] = f'{first}\n{second}'
        last_plain = max(last_plain, i + 1)
    # Items 10 and 11: the system is the two Latin lines under the one Arabic header line that
    # names the parameter `c`; its value is on the line `c = <v> …` that ends with the number 10,
    # and item 11's own line ends with 11.
    ends = {n: ix[0] for n, ix in item_ends(lines).items() if len(ix) == 1}
    headers = [
        i for i in range(max(last_plain, 0), len(lines) - 2)
        if ARABIC.search(lines[i]) and C_TOKEN.search(lines[i])
        and not ARABIC.search(lines[i + 1]) and '=' in lines[i + 1]
        and not ARABIC.search(lines[i + 2]) and '=' in lines[i + 2]
    ]
    value = [(i, m) for i, l in enumerate(lines) if (m := re.match(r'c = (\d+)\b', l))]
    if len(headers) == 1 and len(value) == 1 and ends.get(10) == value[0][0] and 11 in ends \
            and ends[11] > value[0][0] and C_TOKEN.search(lines[ends[11]]):
        h = headers[0]
        system = f'{lines[h + 1]}\n{lines[h + 2]}'
        if len(C_TOKEN.findall(system)) == 1 and len(C_ISOLATED.findall(system)) == 1:
            out[11] = system
            out[10] = C_TOKEN.sub(value[0][1].group(1), system)
    return dict(sorted(out.items()))


def printed_entries(text: str) -> tuple[list[str], int]:
    """(the printed answers on guide p.47 as printed, whitespace normalised; how many ignored).

    The block follows item 12's system and ends at the banner line `الوحدة`. Its order is
    NOT the item order, and a fraction arrives split over lines, so an entry starts at a
    line beginning `(` or `c ` or at one of the two Arabic phrases, and every other line
    continues the entry before it. The appendix reference is recognised and ignored.
    """
    lines = [nfkc(l).strip() for l in text.split('\n')]
    heads = item_ends(text.split('\n')).get(12, [])
    stops = [i for i, l in enumerate(lines) if l == 'الوحدة']
    if len(heads) != 1 or len(stops) != 1 or stops[0] <= heads[0]:
        raise Reject('answer_block_not_found')
    entries: list[list[str]] = []
    ignored = 0
    for l in lines[heads[0] + 1:stops[0]]:
        if not l:
            continue
        phrase = l.rstrip('. ')
        if phrase == APPENDIX_AR:
            entries.append([])      # a marker that swallows nothing: it is dropped below
            ignored += 1
        elif l.startswith('(') or l.startswith('c ') or phrase == NO_SOLUTION_AR:
            entries.append([l])
        elif entries:
            entries[-1].append(l)   # a continuation (a split fraction); stem lines before the first entry are not
    out = [re.sub(r'\s+', ' ', ' '.join(e)).strip() for e in entries if e]
    if not out:
        raise Reject('answer_block_not_found')
    return out, ignored


# Matching a printed answer to an item is by VALUE. The text layer splits `-11/3` into
# «- 11» over «3», so the printed form reads `- 11 3`. `flat` therefore turns the fraction
# bar into a gap and drops every gap EXCEPT one between two digits: both spellings meet at
# `-11 3`, while `12`, `1 2` and `1/2` stay three different things. (Deleting the bar made
# `(12, 3)` equal `(1/2, 3)` and `c < -13` equal `c < -1/3`: a printed answer could verify
# an item it contradicted.) Solution points may come in any order (the book prints them in
# its own), so a list of `(a,b)` points is compared as a sorted list of points - a
# duplicate counts, so `(1, 4), (1, 4)` is not `(1, 4)`; coordinates keep their order, and
# `(2. 1)` is the decimal 2.1, never the point (2, 1).
def flat(s: str) -> str:
    s = re.sub(r'\s+', ' ', s.replace('/', ' '))
    return re.sub(r'(?<![0-9])\s+|\s+(?![0-9])', '', s)


def _points(s: str) -> list[str] | None:
    f = flat(s)
    pts = re.findall(r'\([^()]*\)', f)
    return sorted(pts) if pts and ','.join(pts) == f else None


def same_answer(printed: str, computed: str) -> bool:
    if flat(printed) == flat(computed):
        return True
    a, b = _points(printed), _points(computed)
    return a is not None and a == b


def pair_printed(records: list[dict], entries: list[str]) -> list[str]:
    """Attach each record's printed answer by value, in item order, each entry once.

    Mutates the records (printedAnswer, status, verificationSource) and returns the
    entries nobody took, as printed. A record that finds none stays `computed`.
    """
    free = list(entries)
    for r in sorted(records, key=lambda r: r['source']['number']):
        hit = next((e for e in free if same_answer(e, r['computedAnswer'])), None)
        if hit is not None:
            free.remove(hit)
        # agreement was just established by value, so the printed side of the truth table is
        # the computed answer; the record keeps the book's own text.
        r['status'], r['verificationSource'] = assign_state(
            r['computedAnswer'], r['computedAnswer'] if hit is not None else None, False)
        r['printedAnswer'] = None if hit is None else re.sub(r'\s+', ' ', hit).strip()
    return free


# ── guide p.47 items 3-5: a written reading, accepted only if it can be checked ─────────────────
# These three are multiple choice and their maths is exactly what the text layer destroys: which
# digits are exponents (`9y` is 9^y, `42-x` is 4^(2-x), `x4y` is x^4 y) and where the fraction bar
# was cannot be derived by any rule, so `normalise_stem` rightly rejects all three. A READING is a
# person's statement of that structure. It is not trusted; it must pass two gates, and failing
# either stops the item (quarantined, with the reason) - nothing falls back to a looser reading:
#   1. SAME CHARACTERS. Strip whitespace and the structure characters `^ ( ) /` from the
#      reading and from the page's own Latin text, and the two must be identical. A reading can
#      therefore add exponents, brackets and bars, and nothing else: no digit, letter or
#      operator (`×` included) can be added, dropped, changed or moved. The page's OWN brackets
#      are structure too, but they are evidence, so each PAIR must stay as the page has it: the
#      same two places, and matched to each other. `(2y/x)^2` follows the page's `(2y` `x )2`,
#      while `(2y/x^2)` and `(2y/(x)^2)` have the same characters and one unique, different key
#      (option b) - only this rule stops them.
#   2. ONE KEY. Exactly one option must be correct under the reading (SymPy). Moving an exponent
#      or a bar almost always leaves none or several, which is what `test_extract_book_items.py`
#      shows for rival readings of each item.
# Passing is evidence, not proof - no page image has been compared - so the item is `computed`,
# never `verified`, and is on the list a person compares with the printed book.
STRUCTURE = re.compile(r'[\s^()/]')
# Also after a digit and a space: a split fraction leaves its denominator on the next option's
# line (student p.76 item 3: «3 b) - 5»). Not after any space, which `f(2, a)` could have.
LABEL = re.compile(r'(?m)(^|\t|(?<=\d) )[ ]*[a-d]\)')
DASHES = str.maketrans({'−': '-', '–': '-', '‒': '-', '—': '-'})
# The page writes an inverse as `f -1`; a reading may write `f⁻¹`, which is the same characters.
INVERSE_MARK = str.maketrans({'⁻': '-', '¹': '1'})


@dataclass(frozen=True)
class Reading:
    stem: tuple[str, ...]       # the stem lines, with structure added
    options: tuple[str, ...]    # a) to d), without the labels


READINGS: dict[int, Reading] = {
    3: Reading(('3^(5x) × 9^y = 27', '5^(3x) × 5^y = 25'), ('(-1, -1)', '(1, 1)', '(-1, 1)', '(1, -1)')),
    4: Reading(('x = -1',), ('5^(2x+1) = 25', '3^(1+x) = 81', '7^(3-2x) = 49', '4^(2-x) = 64')),
    5: Reading(('8x^2y^3 / □ = (2y/x)^2',), ('2x^4y', '4x^4y^2', '2xy', 'x^2y^2')),
}
LABELS = ('a)', 'b)', 'c)', 'd)')


def core(s: str) -> str:
    """The characters that carry meaning: no whitespace, no structure characters.

    Dashes are unified and nothing else is: `×` and `÷` are meaning, so a reading cannot
    swap the page's `×` for a `/` (3^(5x) / 9^y has a different key).
    """
    return STRUCTURE.sub('', s.translate(DASHES).translate(INVERSE_MARK))


def bracket_pairs(s: str) -> Counter:
    """Each matched bracket pair as (meaning characters before the opener, before the closer).

    Pairs, not single brackets: `(2y/(x)^2)` has a `(` and a `)` where the page's `(2y` `x )2`
    has them, but they close different brackets. Unbalanced text raises.
    """
    pairs: Counter = Counter()
    stack: list[int] = []
    seen = 0
    # an option label `a)` is a closing bracket with no opener: it is a label, not structure
    for ch in LABEL.sub(r'\1', s.translate(DASHES)):
        if ch == '(':
            stack.append(seen)
        elif ch == ')':
            if not stack:
                raise Reject('unbalanced_brackets')
            pairs[(stack.pop(), seen)] += 1
        elif not STRUCTURE.match(ch):
            seen += 1
    if stack:
        raise Reject('unbalanced_brackets')
    return pairs


def page_latin(text: str, n: int) -> str:
    """The Latin text of item `n` on the page, Arabic removed, from its heading line to option d).

    The heading is the Arabic line ending in the item's number, and its own Latin residue counts
    (item 4's `x = -1` is printed in it). Anything not found exactly once raises.
    """
    lines = text.split('\n')
    heads = item_ends(lines).get(n, [])
    if len(heads) != 1:
        raise Reject('item_not_found')
    out = []
    for i in range(heads[0], len(lines)):
        l = lines[i]
        if i == heads[0]:
            l = ITEM_END.sub('', l)
        out.append(ARABIC.sub('', l).replace(':', ''))
        if re.search(r'\bd\)', l):
            return '\n'.join(out)
    raise Reject('options_not_found')


def split_readings(text: str, numbers: tuple[int, ...]) -> dict[int, str | Reject]:
    """The page's Latin text by item number; an item that cannot be cut out maps to its Reject."""
    out: dict[int, str | Reject] = {}
    for n in numbers:
        try:
            out[n] = page_latin(text, n)
        except Reject as r:
            out[n] = r
    return out


RESIDUE = re.compile(r'«[^«»]*»')


def served_stem(lines: tuple[str, ...]) -> tuple[str, ...]:
    """A reading's stem as served: its «residue» removed, blank lines dropped.

    Residue is page text that belongs to the Arabic sentence (`t`, `s` and `m/s` in «s موقع
    الجسم ... بوحدة m/s»). It is written in the reading, in its place, so the character gate
    still checks it against the page - it is just not part of the maths. The served stem is
    derived from the reading by this one rule, never written separately, so a stem cannot
    quietly drop the end of an expression."""
    out = (re.sub(r'\s+', ' ', RESIDUE.sub('', l)).strip() for l in lines)
    return tuple(l for l in out if l)


# ── the student book's multiple choice ───────────────────────────────────────
# Its test pages cannot be cut by heading lines, as guide p.47 is: on p.76 item 2's number
# also ends another line, item 4's is followed by a diacritic, and p.77 prints item 31's
# function on the line ABOVE its heading. So the block after the «أضع دائرة حول رمز الإجابة»
# instruction is cut into consecutive chunks, each ending at its `d)` line plus any bare-number
# lines that follow it (option d)'s split denominator, p.76 item 3). A chunk must hold exactly
# one Arabic heading line ending in its own number, or that item is not cut.
CHOICE_INSTRUCTION = 'دائرة حول رمز'
DIACRITICS = re.compile(r'[ً-ْٰـ]')   # harakat, superscript alef, tatweel
# An option line ends a chunk: `d)` before a Latin option, or `. (d` after an Arabic one (p.50 item 4,
# whose options are words: the text layer mirrors the label of a right-to-left option).
LAST_OPTION = re.compile(r'\bd\)|\. \(d\b')


def unmirror(line: str) -> str:
    """An Arabic line whose own brackets the text layer mirrored (p.50 item 1, «الحد العام (Tn)», comes
    out `…) Tn (`), with them swapped back; any other line unchanged. Only a line that is unbalanced as
    printed and balanced once swapped: `f '(x)` inside a heading is left alone."""
    def balanced(s: str) -> bool:
        depth = 0
        for ch in s:
            depth += (ch == '(') - (ch == ')')
            if depth < 0:
                return False
        return depth == 0
    if not ARABIC.search(line) or balanced(line):
        return line
    swapped = line.translate(str.maketrans('()', ')('))
    return swapped if balanced(swapped) else line


def split_choices(text: str, numbers: tuple[int, ...]) -> dict[int, str | Reject]:
    """The Latin text of each multiple-choice item in `numbers` (the page's whole run, in order)."""
    plain = [DIACRITICS.sub('', nfkc(l)) for l in text.split('\n')]
    starts = [i for i, l in enumerate(plain) if CHOICE_INSTRUCTION in l]
    if len(starts) != 1:
        return {n: Reject('choice_block_not_found') for n in numbers}
    out: dict[int, str | Reject] = {}
    i = starts[0] + 1
    for n in numbers:
        chunk: list[int] = []
        while i < len(plain) and not LAST_OPTION.search(plain[i]):
            chunk.append(i)
            i += 1
        if i == len(plain):
            out[n] = Reject('options_not_found')
            continue
        chunk.append(i)
        i += 1
        while i < len(plain) and re.fullmatch(r'\s*\d+\s*', plain[i]):
            chunk.append(i)
            i += 1
        heads = [j for j in chunk if ARABIC.search(plain[j]) and (m := ITEM_END.search(plain[j])) and int(m.group(1)) == n]
        if len(heads) != 1:
            out[n] = Reject('item_not_found')
            continue
        out[n] = '\n'.join(
            ARABIC.sub('', unmirror(ITEM_END.sub('', plain[j]) if j == heads[0] else plain[j])).replace(':', '')
            for j in chunk)
    return out


# Student book p.76 items 1-4 and p.77 items 30-31 (the newer printing's numbers; the 2021
# printing numbers p.77's 31-32 and writes item 4 with d(t)). Compared by eye with the printed
# page: 1-3 on p.76, 30-31 on p.77 of the 2021 printing, whose layout of these is the same.
SB2_READINGS: dict[tuple[int, int], Reading] = {
    (76, 1): Reading(('x = 5', 'f(x) = 3x - 1'), ('3', '1/3', '-1', '0')),
    (76, 2): Reading(("«f '(x)»", 'f(x) = x(2x + 1)'), ('x', '2x + 1', '2x^2 + x', '4x + 1')),
    (76, 3): Reading(('«x»', 'f(x) = (x-2)(x-3)^2'), ('-7/3', '-5/2', '7/3', '5/2')),
    (76, 4): Reading(('s(t) = t^2', '«t s»', 't = 1 «m/s»'), ('0', '1', '2', '4')),
    (77, 30): Reading(('«x»', 'f(x) = 3x^5 - 5x^3 + 15'), ('-1, 0, 1', '-1, 0', '0, 1', '-1, 1')),
    (77, 31): Reading(('f(x) = (x-3)^2',), ('0', '1', '2', '3')),
    # The unit-5 test, p.50 (compared by eye with the 2021 printing's p.50, whose layout of these is
    # the same). 7 is `3/(4 - 3x) + 7`, not `3/(4 - 3x + 7)` (whose unique key would be a): the page shows
    # the 7 outside the bar. 1's «(Tn)» is the sentence's bracket, mirrored by the text layer (`unmirror`).
    (50, 1): Reading(('11, 20, 35, 56, ...', '«(Tn)»'),
                     ('T(n) = n^2 + 6n + 4', 'T(n) = 3n^2 + 8', 'T(n) = 2n^2 + 9', 'T(n) = n^2 + 4n + 6')),
    (50, 2): Reading(('f(-2)', 'f(x) = 3x^2 + 5x + 7'), ('-22', '-15', '9', '29')),
    (50, 3): Reading(('f(x) = 2x^3 - 4x^2 + 6«,»', 'g(x) = 5x^2 - 7x + 4', 'f(x) – g(x)'),
                     ('2x^3 – 9x^2 + 7x + 2', '2x^3 + x^2 + 7x + 10', '-3x^3 + 3x^2 + 13x - 4', '-3x^3 - 4x^2 + 7x - 2')),
    (50, 5): Reading(('f(x) = 3x - 5«,»', 'h(x) = x^2 - 2', '(h◦f)(3)'), ('4', '7', '14', '16')),
    (50, 6): Reading(('f⁻¹(4)', 'f(x) = 8 - 2x'), ('0', '-6', '-2', '2')),
    (50, 7): Reading(('r(x) = 3/(4 - 3x) + 7',), ('y = 0', 'y = 7', 'y = 4', 'y = -1')),
    (50, 8): Reading(('0, 2, 6, 12, 20, ...',), ('90', '95', '97', '99')),
    (50, 9): Reading(('f(x) = (x - 3)/(x^2 - 3x - 10)',),
                     ('{x | x ≠ -2, x ≠ 3, x ≠ 5}', '{x | x ≠ -5, x ≠ 2}', '{x | x ≠ 5}', '{x | x ≠ -2, x ≠ 5}')),
}


def solve_reading(n: int, page: str, check: str, reading: 'Reading | None' = None,
                  defs_first: bool = False) -> tuple[str, list[str], int]:
    """(stem, options, index of the single correct option) for item `n` read as `reading`
    (default READINGS[n], guide p.47). `defs_first` serves the stem's definition lines (`f(x) = …`)
    before the rest, keeping each group's order: p.50 prints `f(-2)` before the f it asks about."""
    r = reading if reading is not None else READINGS.get(n)
    if r is None:
        raise Reject('no_reading')
    written = '\n'.join([*(l.replace('«', '').replace('»', '') for l in r.stem),
                         *(f'{l} {o}' for l, o in zip(LABELS, r.options))])
    if core(written) != core(page):
        raise Reject('reading_changes_characters')
    if bracket_pairs(page) - bracket_pairs(written):
        raise Reject('reading_moves_brackets')
    served = served_stem(r.stem)
    if defs_first:
        served = tuple(sorted(served, key=lambda l: not DEF.fullmatch(l.strip())))
    stem = '\n'.join(l.translate(DASHES) for l in served)
    hits = [i for i, o in enumerate(r.options) if option_holds(check, stem, o)]
    if len(hits) != 1:
        raise Reject('key_not_unique')
    options = [re.sub(r'\s+', ' ', o.translate(DASHES)) for o in r.options]
    return stem, options, hits[0]


def option_holds(check: str, stem: str, option: str) -> bool:
    """Does `option` answer `stem` correctly? Exact (SymPy); an unparsable option is an error, not a no.

    Principal roots only: a reading with fractional exponents of negative numbers would be judged
    by SymPy's principal value, so none is accepted without a test of its own.
    """
    lines = [l.translate(MINUS) for l in stem.split('\n')]    # `×` to `*` for SymPy only
    if check == 'points':       # options are points; each stem line is an equation in x and y
        sides = [eq_sides(l) for l in lines]
        a, b = (parse(p) for p in option.translate(MINUS).strip('()').split(','))
        return all(simplify((l - r).subs({X: a, Y: b})) == 0 for l, r in sides)
    if check == 'root':         # the stem is `x = <value>`; options are equations in x
        (left, right), = [eq_sides(l) for l in lines]
        if left != X:
            raise Reject('not_a_root_stem')
        l, r = eq_sides(option.translate(MINUS))
        return simplify((l - r).subs(X, right)) == 0
    if check == 'box':          # the stem has one `□`; options are expressions for it
        (text,) = lines
        if text.count('□') != 1:
            raise Reject('not_one_box')
        box = Symbol('B')
        left, right = eq_sides(text.replace('□', 'B'))
        found = solve(Eq(left, right), box)
        if len(found) != 1:
            raise Reject('box_not_determined')
        return simplify(parse(option) - found[0]) == 0
    if check in CURVE_CHECKS:
        return curve_option_holds(check, lines, option.translate(MINUS))
    if check.split(':')[0] in UNIT5_CHECKS:
        return unit5_option_holds(check, lines, option.translate(MINUS))
    raise Reject('unknown_check')


# ── the s2 unit-6 test: questions about a curve ──────────────────────────────
# The stem is the curve's definition, `f(x) = …` or `s(t) = …`, plus, for the two "at a
# point" checks, the point line `x = 5` / `t = 1`. Anything the rule cannot decide is an
# error, never a "no": a second derivative of 0 at a stationary point, a curve that is not
# a polynomial (its critical points would also need where f′ is undefined), f′ ≡ 0.
CURVE_CHECKS = ('slope_at', 'velocity_at', 'derivative', 'max_at', 'extrema_at', 'critical_count')
CURVE = re.compile(r'([A-Za-z])\s*\(\s*([a-z])\s*\)\s*=(.*)')   # V(x) = … names a volume
POINT = re.compile(r'([a-z])\s*=\s*(\S.*)')


def curve_option_holds(check: str, lines: list[str], option: str) -> bool:
    from sympy import Poly, real_roots
    curves = [m for l in lines if (m := CURVE.fullmatch(l.strip()))]
    points = [m for l in lines if not CURVE.fullmatch(l.strip()) and (m := POINT.fullmatch(l.strip()))]
    at_point = check in ('slope_at', 'velocity_at')
    if len(curves) != 1 or len(points) != (1 if at_point else 0) or len(lines) != len(curves) + len(points):
        raise Reject('unexpected_stem_line')
    _name, var, right = curves[0].groups()
    f = parse(right)
    v = next((s for s in f.free_symbols if s.name == var), Symbol(var))
    if f.free_symbols - {v}:
        raise Reject('more_than_one_variable')
    d1 = diff(f, v)
    if at_point:
        if points[0].group(1) != var:
            raise Reject('point_on_another_variable')
        return simplify(d1.subs(v, parse(points[0].group(2))) - parse(option)) == 0
    if check == 'derivative':
        return simplify(parse(option) - d1) == 0
    if check == 'max_at':
        a = parse(option)
        if simplify(d1.subs(v, a)) != 0:
            return False
        d2 = simplify(diff(d1, v).subs(v, a))
        if d2 == 0:
            raise Reject('second_derivative_zero')
        return bool(d2 < 0)
    if not d1.is_polynomial(v):
        raise Reject('not_a_polynomial')
    if simplify(d1) == 0:
        raise Reject('derivative_is_zero')
    roots = Counter(real_roots(Poly(d1, v)))
    if check == 'critical_count':
        return parse(option) == len(roots)
    # extrema_at: a real root of f′ is a local extremum iff f′ changes sign there, i.e. its
    # multiplicity is odd. The option is the whole set, so a missing or extra point is a no.
    extrema = {r for r, k in roots.items() if k % 2 == 1}
    picked = [parse(p) for p in option.split(',')]
    return len(picked) == len(set(picked)) and set(picked) == extrema


# ── the s2 unit-5 test's multiple choice (student p.50) ─────────────────────
# Each check answers from the stem with the lesson's own rules: a sequence's pattern only where it
# is not a guess (`sequence_rule`), a value of a named, composed or inverse function, an expression
# in named functions, a horizontal asymptote (the same finite limit at ±∞), a domain (where the
# function as written divides by zero). `nth_term:10` carries its n. Anything undecidable raises.
UNIT5_CHECKS = ('general_term', 'nth_term', 'value', 'expr', 'h_asymptote', 'domain')
ASK_VALUE = re.compile(r'(?:\(\s*(?P<comp>[a-z](?:\s*' + chr(0x25E6) + r'\s*[a-z])+)\s*\)|(?P<name>[a-z])(?P<inv>⁻¹)?)'
                       r'\s*\(\s*(?P<arg>-?\d+(?:/\d+)?)\s*\)')
OPTION_RULE = re.compile(r'T\s*\(\s*n\s*\)\s*=(.+)')
OPTION_LINE = re.compile(r'y\s*=\s*(-?[\d./]+)')
OPTION_SET = re.compile(r'\{\s*x\s*\|((?:\s*x\s*≠\s*-?[\d./]+\s*,?)+)\}')


def unit5_option_holds(check: str, lines: list[str], option: str) -> bool:
    from sympy import limit, oo
    name, _, arg = check.partition(':')
    if name in ('general_term', 'nth_term'):
        if len(lines) != 1:
            raise Reject('unexpected_stem_line')
        kind, rule = sequence_rule(sequence_terms(lines[0]))
        if kind != 'poly':
            raise Reject('not_a_polynomial_sequence')
        if name == 'nth_term':
            return parse(option) == rule.subs(N, int(arg))
        m = OPTION_RULE.fullmatch(option.strip())
        if not m:
            raise Reject('option_not_a_rule')
        return simplify(parse(m.group(1)) - rule) == 0
    defs, rest = comp_defs('\n'.join(lines))
    if name in ('h_asymptote', 'domain'):
        if len(defs) != 1 or rest:
            raise Reject('unexpected_stem_line')
        (v, f), = defs.values()
        if name == 'domain':
            m = OPTION_SET.fullmatch(option.strip())
            if not m:
                raise Reject('option_not_a_set')
            picked = [parse(p) for p in re.findall(r'≠\s*(-?[\d./]+)', m.group(1))]
            return len(picked) == len(set(picked)) and set(picked) == set(_undefined(f, v))
        right, left = limit(f, v, oo), limit(f, v, -oo)
        if right != left or not right.is_finite:
            raise Reject('no_horizontal_asymptote')
        m = OPTION_LINE.fullmatch(option.strip())
        if not m:
            raise Reject('option_not_a_line')
        return parse(m.group(1)) == right
    if len(rest) != 1 or not defs:
        raise Reject('unexpected_stem_line')
    ask = rest[0]
    if name == 'expr':
        def sub(m: re.Match) -> str:
            if m.group(1) not in defs:
                raise Reject('function_not_defined')
            v, e = defs[m.group(1)]
            if v.name != 'x':
                raise Reject('not_a_function_of_x')
            return f'({e})'
        value = parse(re.sub(r'([a-z])\(\s*x\s*\)', sub, ask))
        return simplify(parse(option) - value) == 0
    m = ASK_VALUE.fullmatch(ask)
    if not m:
        raise Reject('ask_not_a_value')
    a = Rational(m.group('arg'))
    if m.group('comp'):
        value = compose(defs, [p.strip() for p in m.group('comp').split(chr(0x25E6))], a)
    elif m.group('inv'):
        if m.group('name') not in defs:
            raise Reject('function_not_defined')
        v, e = defs[m.group('name')]
        value = _one([s for s in solve(Eq(e, a), v) if s.is_real], 'not_one_to_one')
    else:
        value = compose(defs, [m.group('name')], a)
    return simplify(parse(option) - value) == 0


# ── normalisation ────────────────────────────────────────────────────────────
class Reject(Exception):
    """The item is quarantined; the message is the reason in the report."""


def normalise_stem(raw: str, max_exp: int) -> str:
    t = raw.replace('\t', ' ').translate(MINUS)
    if ARABIC.search(t):
        raise Reject('arabic_residue')
    lines = [l.strip() for l in t.split('\n') if l.strip()]
    if not lines:
        raise Reject('no_math')
    if any(re.fullmatch(r'\d+', l) for l in lines):
        raise Reject('broken_fraction_or_exponent')
    t = '\n'.join(lines)

    def exponent(m: re.Match) -> str:
        if int(m.group(2)) > max_exp:
            raise Reject('exponent_out_of_range')
        return f'{m.group(1)}^{m.group(2)}'

    t = re.sub(r'([A-Za-z])[ ]*(\d+)(?![\w.(])', exponent, t)
    if re.search(r'\)\s*\d', t):
        raise Reject('ambiguous_paren_exponent')
    if re.search(r'[A-Za-z][ ]+\d|\d[ ]+\d', t):
        raise Reject('ambiguous_spacing')
    return t


# ── parsing and solving (exact: decimals become rationals) ───────────────────
def rationalise(text: str) -> str:
    def frac(m: re.Match) -> str:
        f = Fraction(m.group(0))
        return f'({f.numerator}/{f.denominator})'
    return re.sub(r'\d+\.\d+', frac, text)


def parse(text: str):
    return safe_parse_expr(rationalise(text.replace(' ', '')))


def eq_sides(line: str):
    if line.count('=') != 1:
        raise Reject('not_one_equation')
    left, right = line.split('=')
    return parse(left), parse(right)


def is_clean(v) -> bool:
    return v.is_real is True and not v.has(CRootOf) and len(str(v)) <= 24


def fmt(v, decimal: bool = False) -> str:
    if decimal and v.is_Rational and not v.is_Integer and set(_prime_factors(v.q)) <= {2, 5}:
        return format(float(v), 'g')
    s = str(v).replace('**', '^')
    s = re.sub(r'sqrt\(([^()]+)\)', r'√\1', s)
    return s.replace('*', '')


def _prime_factors(n: int) -> list[int]:
    out, d = [], 2
    while n > 1:
        while n % d == 0:
            out.append(d)
            n //= d
        d += 1
    return out


def solve_system(stem: str, allow_none: bool = False) -> str:
    """`allow_none`: a system SymPy proves has no real solution is answered «لا يوجد حل».

    Only a row that opts in gets that - for an exercise it stays quarantined, because there the
    book printed nothing to check it against. An undecidable system is never an answer.
    """
    lines = stem.split('\n')
    if len(lines) != 2:
        raise Reject('not_two_equations')
    decimal = '.' in stem
    sols = solve([Eq(*eq_sides(l)) for l in lines], [X, Y], dict=True)
    real = [s for s in sols if len(s) == 2 and all(v.is_real is True for v in s.values())]
    if not real:
        if not sols:
            # SymPy returned nothing: it could not solve, which is not a proof of none
            # (`y = x^5 - x + 1 ; y = 0` has a real root and comes back empty).
            raise Reject('not_solved')
        if allow_none and all(len(s) == 2 and any(v.is_real is False for v in s.values()) for s in sols):
            return NO_SOLUTION_AR
        raise Reject('no_real_solution')
    if not all(is_clean(v) for s in real for v in s.values()):
        raise Reject('not_closed_form')
    real.sort(key=lambda s: (float(s[X]), float(s[Y])))
    return ', '.join(f'({fmt(s[X], decimal)}, {fmt(s[Y], decimal)})' for s in real)


def solve_param_no_solution(stem: str, param: str) -> str:
    """The values of `param` for which the system has no real solution, as `c < a`.

    One equation is linear in x, y and free of the parameter: solve it for a variable, put
    that into the other, and the system is a quadratic in the remaining one. It has no real
    root exactly when the discriminant is negative.
    """
    from sympy import Poly, S, solve_univariate_inequality  # noqa: PLC0415
    c = Symbol(param, real=True)
    lines = stem.split('\n')
    if len(lines) != 2:
        raise Reject('not_two_equations')
    sides = [eq_sides(l) for l in lines]
    exprs = [(l - r).subs(Symbol(param), c) for l, r in sides]
    linear = [e for e in exprs if not e.has(c) and Poly(e, X, Y).total_degree() == 1]
    other = [e for e in exprs if e not in linear]
    if len(linear) != 1 or len(other) != 1:
        raise Reject('no_linear_equation')
    var = X if linear[0].coeff(X) != 0 else Y
    rest = Y if var == X else X
    quadratic = Poly(other[0].subs(var, solve(linear[0], var)[0]), rest)
    if quadratic.degree() != 2:
        raise Reject('not_a_quadratic')
    a, b, k = quadratic.all_coeffs()
    if a.has(c):
        # the leading coefficient can vanish for some c (`c*x^2 - y^2 = 1` with `x - y = 0`
        # is not a quadratic at c = 1), and then the discriminant says nothing about it
        raise Reject('parameter_in_leading_coefficient')
    allowed = solve_univariate_inequality(b**2 - 4 * a * k < 0, c, relational=False)
    return f'{param} < {fmt(strict_upper_bound(allowed))}'


def strict_upper_bound(allowed):
    """`end` of an open half-line `(-oo, end)` with a rational end; anything else is rejected.

    Open matters: at the boundary the discriminant is 0, a double root, so the system HAS a
    solution there and `c <= end` would be a wrong answer.
    """
    from sympy import S  # noqa: PLC0415
    if not (getattr(allowed, 'is_Interval', False) and allowed.start == S.NegativeInfinity
            and allowed.right_open and allowed.end.is_Rational):
        raise Reject('not_a_half_line')
    return allowed.end


FUNCTION = re.compile(r'([a-z])\(x\)')


def parse_f(stem: str):
    """(the function's one-letter name, its right-hand side). The student book names
    its functions g, r, i, v, t as well as f; the answer keeps the book's name."""
    if '\n' in stem or stem.count('=') != 1:
        raise Reject('not_a_function_definition')
    left, right = stem.split('=')
    m = FUNCTION.fullmatch(left.replace(' ', ''))
    if not m:
        raise Reject('not_a_function_definition')
    return m.group(1), parse(right)


def solve_derivative(stem: str) -> str:
    name, f = parse_f(stem)
    return f"{name}'(x) = {fmt(diff(f, X), '.' in stem)}"


def solve_derivative_at(stem: str, point: str) -> str:
    return fmt(diff(parse_f(stem)[1], X).subs(X, Rational(point)), '.' in stem)


# ── local maxima and minima (student p.74, lesson 6.3) ──────────────────────
# The key is words as well as maths, so it is fixed Arabic labels, each on its own line,
# and Latin maths on its own lines: a line mixing the two scrambles under the bidi algorithm
# on web. These five phrases are the only Arabic a key of this family may hold
# (bookItems.test.ts checks the same set).
EXTREMA_MAX_AR = 'قيمة عظمى محلية:'
EXTREMA_MIN_AR = 'قيمة صغرى محلية:'
EXTREMA_NO_MAX_AR = 'لا توجد قيمة عظمى محلية'
EXTREMA_NO_MIN_AR = 'لا توجد قيمة صغرى محلية'
EXTREMA_NONE_AR = 'لا توجد قيم عظمى أو صغرى محلية'


def solve_extrema(stem: str) -> str:
    """Every local maximum and minimum of a polynomial, exact.

    A real root r of f′ is an extremum iff f′ changes sign there, i.e. its multiplicity k is
    odd; then the k-th derivative of f′ at r is non-zero and its sign says which (positive:
    f′ rises through 0, a minimum). So `2x^3 + 7` has none, and `x^4` has a minimum at 0. A
    root SymPy can only give as a CRootOf, or a sign it cannot decide, is refused."""
    name, f = parse_f(stem)
    decimal = '.' in stem
    found = extrema_points(f)
    line = lambda p: f'{name}({fmt(p[0], decimal)}) = {fmt(p[1], decimal)}'
    maxima, minima = [line(p) for p in found['max']], [line(p) for p in found['min']]
    if not maxima and not minima:
        return EXTREMA_NONE_AR
    out = [EXTREMA_MAX_AR, *maxima] if maxima else [EXTREMA_NO_MAX_AR]
    out += [EXTREMA_MIN_AR, *minima] if minima else [EXTREMA_NO_MIN_AR]
    return '\n'.join(out)


def extrema_points(f) -> dict[str, list[tuple]]:
    """{'max': [(x, y)…], 'min': […]}, exact and sorted by x (see `solve_extrema`)."""
    from sympy import Poly, real_roots
    d1 = diff(f, X)
    if not d1.is_polynomial(X):
        raise Reject('not_a_polynomial')
    out: dict[str, list[tuple]] = {'max': [], 'min': []}
    if simplify(d1) == 0:
        # A constant: every point is a non-strict extremum, but the guide answers p.77 item 20
        # (f(x) = 17) «لا توجد قيم عظمى وقيم صغرى» - the school counts strict extrema only.
        return out
    roots = Counter(real_roots(Poly(d1, X)))
    if any(r.has(CRootOf) for r in roots):
        raise Reject('not_clean')
    for r in sorted(roots, key=lambda r: float(r)):
        k = roots[r]
        if k % 2 == 0:
            continue
        s = simplify(diff(d1, X, k).subs(X, r))
        if s.is_positive is None or s == 0:
            raise Reject('extremum_not_decided')
        out['min' if s.is_positive else 'max'].append((simplify(r), simplify(f.subs(X, r))))
    return out


# ── graph questions whose curve the question defines (student p.77) ─────────
# The book's picture cannot be cropped into a paper here, but where the question itself
# fixes the curve - a line through two stated points, a stated polynomial - the figure
# package can draw it exactly (`function-graph`; `lib/figure`'s gate checks it again in the
# API). Such a drawing is trusted for nothing either: its curve must BE the stated one, each
# stated point must lie on it, the stated data must be on the page, and every label the
# answer names must sit where the answer is. A graph whose curve the book never states
# (p.77 items 26-28) is not drawn at all: a curve of ours would be a different picture.
def require_on_page(text: str, fragments: list[str]) -> None:
    """Each fragment's meaning characters appear, in order, in the page's Latin text."""
    page = core(ARABIC.sub('', nfkc(text)).translate(MINUS))
    for frag in fragments:
        if core(frag.translate(MINUS)) not in page:
            raise Reject('not_on_page')


def check_figure(curve: str, visual: dict, params: dict) -> None:
    _name, f = parse_f(curve)
    for fn in visual.get('functions', []):
        if simplify(parse(fn['expr']) - f) != 0:
            raise Reject('drawing_is_another_curve')
    for px, py in params.get('through', []):
        if simplify(f.subs(X, px) - py) != 0:
            raise Reject('curve_misses_a_stated_point')


def solve_figure(curve: str, visual: dict, params: dict) -> str:
    check_figure(curve, visual, params)
    _name, f = parse_f(curve)
    at = {p['label']: p['at'] for p in visual.get('points', [])}
    ask = params['ask']
    if ask == 'derivative':
        return solve_derivative(curve)
    if ask == 'slope_at':
        label = params['label']
        if label not in at or at[label] != params.get('expect_at', at.get(label)):
            raise Reject('drawing_labels_disagree')
        return fmt(simplify(diff(f, X).subs(X, at[label])))
    if ask == 'extrema_points':
        found = extrema_points(f)
        if len(found['max']) != 1 or len(found['min']) != 1:
            raise Reject('not_one_max_and_one_min')
        (mx, my), (nx, ny) = found['max'][0], found['min'][0]
        hi, lo = params.get('max', 'A'), params.get('min', 'C')
        if at.get(hi) != mx or at.get(lo) != nx:
            raise Reject('drawing_labels_disagree')
        return f'{hi}({fmt(mx)}, {fmt(my)}), {lo}({fmt(nx)}, {fmt(ny)})'
    raise Reject('unknown_ask')


# ── the unit-6 test's word problems (student p.76-77) ───────────────────────
# Each is restated in our own Arabic (the row's instruction) with its maths in the stem,
# and every number the restatement carries is checked on the page (`require_on_page`).
# One small solver per question shape; each refuses what it cannot decide.
Y_CURVE = re.compile(r'y\s*=(.*)')   # lesson 6.1 names its curves `y = …`, in x


def _curve(stem: str):
    """(name, variable symbol, expression) of a stem `f(x) = …` / `s(t) = …` / `V(x) = …` / `y = …`.

    Only the stem's first line is the curve; later lines carry the point or the table."""
    first = stem.strip().split('\n')[0].strip()
    m, y = CURVE.fullmatch(first), Y_CURVE.fullmatch(first)
    if not m and not y:
        raise Reject('not_a_function_definition')
    name, var, right = m.groups() if m else ('y', 'x', y.group(1))
    expr = parse(right)
    v = next((s for s in expr.free_symbols if s.name == var), Symbol(var))
    return name, v, expr


def fmt_poly(expr, v, decimal: bool) -> str:
    """A polynomial highest power first; with `decimal`, coefficients as the book writes them
    (`1.5x^2 - 6x + 4`, never `3x^2/2`). Anything else, or no decimals, is `fmt`'s."""
    from sympy import Poly
    if not decimal or not expr.is_polynomial(v):
        return fmt(expr, decimal)
    out = ''
    for (p,), c in Poly(expr, v).terms():
        mag = fmt(abs(c), True)
        body = (mag if p == 0 else ('' if mag == '1' else mag) + (str(v) if p == 1 else f'{v}^{p}'))
        out += (('-' if c < 0 else '') + body) if not out else ((' - ' if c < 0 else ' + ') + body)
    return out or '0'


def _one(values: list, reason: str):
    if len(values) != 1:
        raise Reject(reason)
    return values[0]


TABLE_ROW = re.compile(r'([A-Za-z](?:\([a-z]\))?):\s*(.+)')   # `t: …`, `s(t): …`, `T(n): …`


def _table(stem: str) -> dict[str, list]:
    """The stem's value table, one `t: 0, 1, 2` line per variable, as exact numbers."""
    rows = {}
    for line in stem.strip().split('\n'):
        m = TABLE_ROW.fullmatch(line.strip())
        if m:
            rows[m.group(1)] = [Rational(c.strip()) for c in m.group(2).split(',')]
    if len(rows) != 2 or len({len(r) for r in rows.values()}) != 1:
        raise Reject('not_a_value_table')
    return rows


def _point(stem: str) -> tuple:
    """The stem's last line, `(a, b)`, as exact numbers."""
    m = re.fullmatch(r'\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)', stem.strip().split('\n')[-1].strip())
    if not m:
        raise Reject('no_point')
    return Rational(m.group(1)), Rational(m.group(2))


def solve_applied(stem: str, params: dict) -> str:
    from sympy import real_roots, Poly
    ask = params['ask']
    if ask == 'average_velocity':           # (s(b) - s(a)) / (b - a), read from the stem's table
        (_tn, ts), (_sn, ss) = _table(stem).items()
        m = re.fullmatch(r'\[\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\]', stem.strip().split('\n')[-1].strip())
        if not m:
            raise Reject('no_interval')
        a, b = Rational(m.group(1)), Rational(m.group(2))
        if a not in ts or b not in ts or a == b:
            raise Reject('interval_not_in_table')
        return f'{fmt((ss[ts.index(b)] - ss[ts.index(a)]) / (b - a), True)} m/s'
    name, v, f = _curve(stem)
    d1 = diff(f, v)
    at = Rational(params['at']) if 'at' in params else None
    if ask == 'slope_at_point':             # the point is on the curve, or the question is not
        px, py = _point(stem)
        if simplify(f.subs(v, px) - py) != 0:
            raise Reject('point_not_on_curve')
        return fmt(simplify(d1.subs(v, px)), '.' in stem)
    if ask == 'fit_table':                  # the constants that make the curve pass every table row
        (_tn, ts), (_sn, ss) = _table(stem).items()
        unknowns = [s for s in f.free_symbols if s.name in params['unknowns']]
        if len(unknowns) != len(params['unknowns']):
            raise Reject('unknowns_not_in_curve')
        found = solve([Eq(f.subs(v, t), s) for t, s in zip(ts, ss)], unknowns, dict=True)
        sol = _one(found, 'table_not_fitted_once')
        if set(sol) != set(unknowns):
            raise Reject('table_not_fitted_once')
        return ', '.join(f'{u} = {fmt(sol[next(s for s in unknowns if s.name == u)])}' for u in params['unknowns'])
    if ask in ('intercept_slopes', 'x_intercept_slopes'):   # where the curve meets the x axis (then the y axis)
        roots = sorted({r for r in real_roots(Poly(f, v))}, key=float)
        y_axis = ask == 'intercept_slopes'
        if not roots or any(not r.is_Rational for r in roots) or (y_axis and 0 in roots):
            raise Reject('x_intercepts_not_rational')
        dec = '.' in stem
        return ', '.join(f"{name}'({fmt(x)}) = {fmt(simplify(d1.subs(v, x)), dec)}"
                         for x in [*roots, *([Integer(0)] if y_axis else [])])
    if ask == 'derivative_identity':        # find h'(x), then show the stated identity holds
        left, right = params['identity'].split('=')
        # placeholders the safe parser accepts (one letter), filled with f′ and f after parsing
        sub = lambda side: parse(side.replace(f"{name}'({v})", '(u)').replace(f'{name}({v})', '(w)'))
        expr = sub(left) - sub(right)
        holes = {s.name: s for s in expr.free_symbols}
        if simplify(expr.subs({holes.get('u', Symbol('u')): d1, holes.get('w', Symbol('w')): f})) != 0:
            raise Reject('identity_fails')
        return f"{name}'({v}) = {fmt(expand(d1))}"
    if ask == 'point_slope_sign':           # the point (at, c) lies on the curve; sign of the slope there
        c, slope = simplify(f.subs(v, at)), simplify(d1.subs(v, at))
        if slope == 0:
            raise Reject('slope_is_zero')
        return f"{params['unknown']} = {fmt(c)}, {name}'({fmt(at)}) = {fmt(slope)} {'<' if slope < 0 else '>'} 0"
    if ask == 'tangent':
        return f'y = {fmt(expand(d1.subs(v, at) * (v - at) + f.subs(v, at)))}'
    dec = '.' in stem                       # decimals in, decimals out (`-9.8`, not `-49/5`)
    if ask == 'position_at':                # s(at), in metres
        return f"{name}({fmt(at)}) = {fmt(simplify(f.subs(v, at)), dec)} m"
    if ask == 'time_for_position':          # the one non-negative time the position is reached
        times = [t for t in solve(Eq(f, parse(params['position'])), v) if t.is_real and t >= 0]
        return f'{v} = {fmt(_one(times, "time_not_unique"), dec)} s'
    if ask == 'zeros':                      # every real zero, rational only, ascending
        xs = sorted({r for r in solve(f, v) if r.is_real}, key=float)
        if not xs or any(not r.is_Rational for r in xs):
            raise Reject('zeros_not_rational')
        return ', '.join(f'{v} = {fmt(r)}' for r in xs)
    if ask in ('argmax', 'max_value'):      # the one positive x where f has a local maximum
        roots = [r for r in real_roots(Poly(d1, v)) if r > 0 and diff(d1, v).subs(v, r) < 0]
        r = _one(sorted(set(roots), key=float), 'maximum_not_unique')
        if ask == 'argmax':
            return f'{v} = {fmt(simplify(r))}'
        return f"{name} = {fmt(simplify(f.subs(v, r)), dec)} {params['unit']}"
    if ask in ('velocity_at', 'velocity_and_time', 'time_for_velocity'):
        parts = []
        if ask != 'time_for_velocity':
            parts.append(f'v({fmt(at)}) = {fmt(simplify(d1.subs(v, at)), dec)} m/s')
        if ask != 'velocity_at':
            target = parse(params['velocity'])
            times = [t for t in solve(Eq(d1, target), v) if t.is_real and t >= 0]
            parts.append(f'{v} = {fmt(_one(times, "time_not_unique"), dec)} s')
        return ', '.join(parts)
    if ask == 'param_critical':             # the parameter that makes f'(at) = slope (0: a critical point)
        k = next((s for s in f.free_symbols if s.name == params['param']), None)
        if k is None:
            raise Reject('parameter_not_in_curve')
        slope = Rational(params.get('slope', '0'))
        found = solve(Eq(d1.subs(v, at), slope), k)
        value = _one(found, 'parameter_not_unique')
        if 'then_slope_at' not in params:
            return f"{params['param']} = {fmt(value, dec)}"
        return fmt(simplify(d1.subs(k, value).subs(v, Rational(params['then_slope_at']))), dec)
    if ask == 'derivative_function':        # f'(x), or v(t) = s'(t) and a(t) = s''(t) under their own names
        order, label = params.get('order', 1), params.get('name', f"{name}'({v})")
        return f'{label} = {fmt_poly(expand(diff(f, v, order)), v, dec)}'
    if ask == 'acceleration_at':
        return f'a({fmt(at)}) = {fmt(simplify(diff(f, v, 2).subs(v, at)), dec)} m/s^2'
    if ask == 'point_value':                # the point (at, unknown) lies on the curve
        return f"{params['unknown']} = {fmt(simplify(f.subs(v, at)), dec)}"
    if ask in ('points_with_slope', 'zero_slope_x'):
        slope = Rational(params.get('slope', '0'))
        xs = sorted({r for r in solve(Eq(d1, slope), v) if r.is_real}, key=float)
        if not xs or any(not r.is_Rational for r in xs):
            raise Reject('roots_not_rational')
        if ask == 'zero_slope_x':
            return ', '.join(f'{v} = {fmt(r, dec)}' for r in xs)
        return ', '.join(f'({fmt(r, dec)}, {fmt(simplify(f.subs(v, r)), dec)})' for r in xs)
    if ask == 'fit_point_slope':            # constants that put the stated point on the curve with the stated slope
        px, py = (Rational(c) for c in params['point'])
        unknowns = [s for s in f.free_symbols if s.name in params['unknowns']]
        if len(unknowns) != len(params['unknowns']):
            raise Reject('unknowns_not_in_curve')
        found = solve([Eq(f.subs(v, px), py), Eq(d1.subs(v, px), Rational(params.get('slope', '0')))],
                      unknowns, dict=True)
        sol = _one(found, 'not_fitted_once')
        if set(sol) != set(unknowns):
            raise Reject('not_fitted_once')
        return ', '.join(f'{u} = {fmt(sol[next(s for s in unknowns if s.name == u)], dec)}' for u in params['unknowns'])
    if ask == 'velocity_at_position':       # every non-negative time the position is reached, and the velocity then
        times = sorted({t for t in solve(Eq(f, parse(params['position'])), v) if t.is_real and t >= 0}, key=float)
        if not times or any(not t.is_Rational for t in times):
            raise Reject('times_not_rational')
        return ', '.join(f'v({fmt(t, dec)}) = {fmt(simplify(d1.subs(v, t)), dec)} m/s' for t in times)
    raise Reject('unknown_ask')


# A printed answer on the guide's copy of the page is matched part by part. A part is
# `name = value unit`, `value unit` or `name = value`; a bare number is never one (the pages
# carry axis labels). Two parts match only with the same exact value (no rounding), the same
# unit, and the same name where the printed part has one.
# A unit's flattened exponent is read as one (`m/s 2` is m/s², `m 2` is m²), at the end of
# the part only. Spaces and `^` are dropped before the lookup.
UNITS = {'m/s': 'm/s', 'm/s2': 'm/s^2', 's': 's', 'cm3': 'cm^3', 'm2': 'm^2', 'm': 'm'}
ANSWER_PART = re.compile(r"(?:(?P<name>[A-Za-z]'?(?:\([^()=]*\))?)\s*=\s*)?(?P<val>-?[\d√.]+(?:/\d+)?)"
                         r"\s*(?P<unit>m/s ?\^?2|m/s|cm ?\^?3|m ?\^?2|m|s)?")
LINE_CHARS = re.compile(r'[\dxy+\-*/(). ]+')


def line_part(text: str) -> tuple | None:
    """A straight line written in x and y, any arrangement (`y - 5 = 9(x-1)`), as ('y', its y in x).

    Linear only, and never with a space between x and a digit (a flattened exponent)."""
    sides = text.split('=')
    if len(sides) != 2 or not all(LINE_CHARS.fullmatch(t.strip()) for t in sides) \
            or 'y' not in text or 'x' not in text or re.search(r'x\s+\d', text):
        return None
    try:
        sols = solve(Eq(parse(sides[0]), parse(sides[1])), Y)
    except Exception:  # noqa: BLE001 - an unreadable equation matches nothing
        return None
    if len(sols) != 1 or sols[0].has(Y) or sols[0].free_symbols - {X} or diff(sols[0], X, 2) != 0:
        return None
    return ('y', expand(sols[0]), None)


def answer_part(text: str) -> tuple | None:
    text = text.strip().translate(MINUS)
    m = ANSWER_PART.fullmatch(text)
    if not m:
        return line_part(text)
    val = re.sub(r'(\d)?√(\d+)', lambda g: f"{g.group(1) + '*' if g.group(1) else ''}sqrt({g.group(2)})", m.group('val'))
    try:
        value = simplify(parse(val))
    except Exception:  # noqa: BLE001 - an unreadable part matches nothing
        return None
    unit = m.group('unit')
    return (m.group('name'), value, UNITS[re.sub(r'[\s^]', '', unit)] if unit else None)


def part_matches(key: tuple | None, printed: tuple | None) -> bool:
    """Same exact value, and the same name where the printed part has one. The same unit too,
    except that a printed part which names the answer may leave its unit out (`t = 2` for
    `t = 2 s`): the name already says what it is. One with neither name nor unit is bare."""
    if key is None or printed is None:
        return False
    (kn, kv, ku), (pn, pv, pu) = key, printed
    same_unit = ku == pu or (pu is None and pn is not None and pn == kn)
    return simplify(kv - pv) == 0 and same_unit and (pn is None or pn == kn)


def chained_part(text: str) -> tuple | None:
    """A worked line `v(10) = -98 + 147 = 49 m/s`: its name and last value, if every step between
    them is arithmetic that equals that value (`s(t) = -4.9t2 + 147t = 980` is not one)."""
    steps = [t.strip() for t in text.split('=')]
    if len(steps) < 3:
        return None
    p = answer_part(f'{steps[0]} = {steps[-1]}')
    if p is None or p[0] is None:
        return None
    for mid in steps[1:-1]:
        try:
            if not re.fullmatch(r'[\d+\-*/(). ]+', mid) or simplify(parse(mid) - p[1]) != 0:
                return None
        except Exception:  # noqa: BLE001
            return None
    return p


def clean_entry(raw: str) -> str:
    """An entry without its item label or trailing comma (`17) f '(0) = 4,` -> `f'(0) = 4`)."""
    raw = re.sub(r'\s+', ' ', raw).strip()
    raw = re.sub(r'^\d{1,2}\)\s*', '', raw)
    raw = re.sub(r'\s*[,،]$', '', raw)
    return re.sub(r"([a-z]) '\s*\(", r"\1'(", raw)


# Lesson 6.1's answers are estimates, printed with the guide's own words around one number:
# «8 أي إجابة قريبة من» (any answer close to 8) or «تقريبًا. 1.2» (1.2, roughly). The number
# with those words is an entry; the same number alone on a line is still an axis label.
ESTIMATE_ENTRY = (re.compile(r'(?P<ans>-?[\d.]+(?: m/s)?) أي إجابة قريبة من'),
                  re.compile(r'تقريب ?ا\. (?P<ans>-?[\d.]+(?: m/s)?)'))
# A `name = value` the guide's working states as a result, inside a prose line: `.a = 4`, `( b = 1`.
# Not one that is the right-hand end of an equation (`a + b = 5`, `2a + 4b = 12`).
PROSE_RESULT = re.compile(r'(?:^|(?<![-+*/=⟹] )(?<=[\s.(]))([a-z]) = (-?\d+(?:\.\d+)?)(?![\d.]*[A-Za-z(])')


def applied_entries(lines: list[str], prose: bool = False) -> list[tuple[str, tuple]]:
    """The answer entries a guide page prints: (the printed text, its parsed part)."""
    chunks = []
    for line in lines:
        text = re.sub(r'\s+', ' ', DIACRITICS.sub('', nfkc(line))).strip()
        for pattern in ESTIMATE_ENTRY:
            if (m := pattern.fullmatch(text)) and (p := answer_part(m.group('ans'))):
                chunks.append((m.group('ans'), p))
        for raw in nfkc(line).split('\t'):
            raw = clean_entry(raw.translate(MINUS))
            p = answer_part(raw) or chained_part(raw)
            if p and (p[0] or p[2]):              # a bare number is an axis label, not an answer
                chunks.append((raw, p))
            elif ', ' in raw:                     # `a = 4, b = 2`: named parts on one line, each its own entry
                pieces = [(q.strip(), answer_part(q)) for q in raw.split(', ')]
                if all(pp and pp[0] for _q, pp in pieces):
                    chunks += pieces
        if prose:
            latin = re.sub(r'\s+', ' ', ARABIC.sub(' ', DIACRITICS.sub('', nfkc(line))))
            chunks += [(f'{n} = {val}', (n, Rational(val), None)) for n, val in PROSE_RESULT.findall(latin)]
    return chunks


def pair_applied(records: list[dict], lines: list[str], prose: bool = False) -> None:
    """Verify each record whose every key part equals its own printed entry on the page.

    Nothing is paired by position. An entry that several records' parts could match is used
    only where the page prints that answer at least as often as those records need it (the
    guide prints «-4» twice for lesson 6.1's two items whose slope is -4); otherwise it
    verifies none of them."""
    chunks = applied_entries(lines, prose)
    keys = {id(r): [answer_part(s) for s in r['computedAnswer'].split(', ')] for r in records}
    taken: set[int] = set()
    for r in records:
        parts, used = keys[id(r)], []
        for part in parts:
            fits = [i for i, (_raw, p) in enumerate(chunks) if part_matches(part, p)]
            rivals = [o for o in records if o is not r
                      and any(part_matches(q, chunks[i][1]) for q in keys[id(o)] for i in fits)]
            free = [i for i in fits if i not in taken and i not in used]
            if len(fits) < 1 + len(rivals) or not free:
                break
            used.append(free[0])
        if parts and len(used) == len(parts):
            taken.update(used)
            r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
            r['printedAnswer'] = ' | '.join(chunks[i][0] for i in used)


# ── sequences (student p.48-49, lesson 5.5) ─────────────────────────────────
# Four or five terms always fit SOME cubic, so a pattern is read only where it is not a
# guess: the lowest difference row that is constant AND confirmed (at least two equal
# entries), or a constant ratio over every pair. Anything else, or both at once, is refused.
SEQ_LABELS = {1: 'خطية', 2: 'تربيعية', 3: 'تكعيبية'}   # linear, quadratic, cubic: each a whole key line
N = Symbol('n')


def sequence_terms(stem: str) -> list:
    body = stem.strip().split('\n')[0].strip().removesuffix('...').strip().rstrip(',')
    terms = [Rational(t.strip()) for t in body.split(',')]
    if len(terms) < 3:
        raise Reject('too_few_terms')
    return terms


def sequence_rule(terms: list):
    """('poly', T(n)) or ('geometric', ratio), or Reject."""
    from sympy import interpolate
    found, row = [], list(terms)
    for k in range(1, 4):
        row = [b - a for a, b in zip(row, row[1:])]
        if len(row) >= 2 and len(set(row)) == 1:
            if row[0] == 0:
                raise Reject('pattern_not_clear')
            found.append(('poly', expand(interpolate(list(zip(range(1, k + 2), terms)), N))))
            break
    ratios = {b / a for a, b in zip(terms, terms[1:])} if 0 not in terms else set()
    if len(ratios) == 1 and ratios != {1}:
        found.append(('geometric', ratios.pop()))
    if len(found) != 1:
        raise Reject('pattern_not_clear')
    return found[0]


def fmt_terms(values) -> str:
    return ', '.join(fmt(v, True) for v in values)


def solve_sequence(stem: str, params: dict) -> str:
    from sympy import Poly, ceiling
    ask = params['ask']
    if ask == 'first_five':                   # T(n) given: its first five terms, then linear/quadratic/cubic
        _name, v, f = _curve(stem)
        degree = Poly(f, v).degree() if f.is_polynomial(v) else None
        if degree not in SEQ_LABELS:
            raise Reject('not_linear_quadratic_or_cubic')
        return f'{fmt_terms(f.subs(v, k) for k in range(1, 6))}\n{SEQ_LABELS[degree]}'
    terms = sequence_terms(stem)
    kind, rule = sequence_rule(terms)
    if ask == 'next_three':
        if kind == 'geometric':
            return fmt_terms(terms[-1] * rule ** k for k in (1, 2, 3))
        return fmt_terms(rule.subs(N, len(terms) + k) for k in (1, 2, 3))
    if ask in ('general_term', 'terms_at', 'least_n'):
        if kind != 'poly' or any(simplify(rule.subs(N, i + 1) - t) != 0 for i, t in enumerate(terms)):
            raise Reject('no_polynomial_rule')
    if ask == 'general_term':
        return f'T(n) = {fmt_poly(rule, N, True)}'
    if ask == 'terms_at':                     # T at the given positions: `T(4) = 14, T(5) = 17`
        return ', '.join(f'T({k}) = {fmt(rule.subs(N, k), True)}' for k in params['at'])
    if ask == 'least_n':                      # the first n whose term reaches the value, on an increasing rule
        target = Rational(params['reach'])
        if Poly(rule, N).degree() != 1 or Poly(rule, N).LC() <= 0:
            raise Reject('not_increasing')
        n = max(1, int(ceiling(solve(Eq(rule, target), N)[0])))
        return f'n = {n}'
    raise Reject('unknown_ask')


# What the guide prints for these (p.63): a list of three or more numbers on its own, a label then
# the five terms (`: خطية. 4,5,6,7,8`), or a general term `T(n) = n2 + 9` (exponents flattened,
# read by the stem rule). Not a question's list: those end in `...`, or (where the text layer split a
# fraction, `2 , -1 , 3` from item 22) set a space before the comma, which no answer list does. A
# single number is an axis label.
NUM_LIST = re.compile(r'-?\d+(?:\.\d+)?(?:,\s*-?\d+(?:\.\d+)?){2,}')
LABELLED_LIST = re.compile(r':?\s*(خطية|تربيعية|تكعيبية)\s*\.\s*(' + NUM_LIST.pattern + ')')
PRINTED_RULE = re.compile(r'T\(n\)\s*=\s*([-+ .\dn]+?)\s*(?=[؀-ۿ]|$)')


def sequence_entries(lines: list[str]) -> list[tuple[str, tuple]]:
    out = []
    for line in lines:
        cells = DIACRITICS.sub('', nfkc(line)).translate(MINUS).split('\t')
        for cell in cells:
            raw = re.sub(r'\s+', ' ', cell).strip()
            if NUM_LIST.fullmatch(raw):
                out.append((raw, ('list', tuple(Rational(t) for t in raw.split(',')))))
            elif (m := LABELLED_LIST.fullmatch(raw)):
                out.append((raw, ('labelled', m.group(1), tuple(Rational(t) for t in m.group(2).split(',')))))
            for m in PRINTED_RULE.finditer(raw):
                try:
                    out.append((f'T(n) = {m.group(1).strip()}',
                                ('rule', parse(normalise_stem(m.group(1).replace('n', 'x'), 3).replace('x', 'n')))))
                except Exception:  # noqa: BLE001 - an unreadable rule verifies nothing
                    continue
    return out


def sequence_key(key: str) -> tuple | None:
    if re.match(r'T\(\d+\) = |n = ', key):   # a term at a position, or a count: printed only as a bare number
        return None
    if key.startswith('T(n) = '):
        return ('rule', parse(key[len('T(n) = '):]))
    if '\n' in key:
        values, label = key.split('\n')
        return ('labelled', label, tuple(Rational(t) for t in values.split(', ')))
    return ('list', tuple(Rational(t) for t in key.split(', ')))


def sequence_matches(key: tuple, printed: tuple) -> bool:
    if key[0] != printed[0]:
        return False
    if key[0] == 'rule':
        n = lambda e: e.subs({s: N for s in e.free_symbols if s.name == 'n'})
        return simplify(n(key[1]) - n(printed[1])) == 0
    return key[1:] == printed[1:]


def pair_sequence(records: list[dict], lines: list[str]) -> None:
    """As `pair_applied`, for one-part keys: an entry several records could take is used only
    where the page prints it as often as they need it; nothing is paired by position."""
    entries = sequence_entries(lines)
    keys = {id(r): sequence_key(r['computedAnswer']) for r in records}
    taken: set[int] = set()
    for r in records:
        if keys[id(r)] is None:
            continue
        fits = [i for i, (_raw, e) in enumerate(entries) if sequence_matches(keys[id(r)], e)]
        rivals = [o for o in records if o is not r and keys[id(o)] is not None
                  and any(sequence_matches(keys[id(o)], entries[i][1]) for i in fits)]
        free = [i for i in fits if i not in taken]
        if not free or len(fits) < 1 + len(rivals):
            continue
        taken.add(free[0])
        r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
        r['printedAnswer'] = entries[free[0]][0]


# ── composition of functions (student p.30-31, lesson 5.3) ─────────────────
# A stem holds the definitions, one per line (`f(x) = x + 7`, `N(T) = …`), and, last, what is
# asked of them: a value `(f◦g)(4)`, a rule `(d◦c)(x)`, a target `h(x) = …` to express, or an
# equation. Compositions apply right to left. Rational functions only where a domain is asked.
RING = chr(0x25E6)                                     # ◦, as the book prints it
DEF = re.compile(r'([A-Za-z])\(\s*([A-Za-z])\s*\)\s*=(.*)')
COMP = re.compile(r'\(\s*([a-zA-Z](?:\s*' + RING + r'\s*[a-zA-Z])+)\s*\)\s*\(\s*([^()]+?)\s*\)')


def comp_defs(stem: str) -> tuple[dict, list[str]]:
    defs, rest = {}, []
    for line in stem.strip().split('\n'):
        m = DEF.fullmatch(line.strip())
        if m and not COMP.match(line.strip()):
            name, var, right = m.groups()
            # a domain after a comma restricts the function and is not part of its rule
            cond = re.fullmatch(r'(.+?),\s*' + var + r'\s*[≤≥≠<>].*', right)
            expr = parse(cond.group(1) if cond else right)
            v = next((s for s in expr.free_symbols if s.name == var), Symbol(var))
            defs[name] = (v, expr)
        else:
            rest.append(line.strip())
    return defs, rest


def compose(defs: dict, names: list[str], arg):
    """(names[0] ◦ names[1] ◦ …)(arg): the last name applies first."""
    out = arg
    for name in reversed(names):
        if name not in defs:
            raise Reject('function_not_defined')
        v, expr = defs[name]
        out = expr.subs(v, out)
    return out


def comp_name(names: list[str], arg: str) -> str:
    return f'({RING.join(names)})({arg})'


def excluded_points(defs: dict, names: list[str], v) -> list:
    """Where the composition is undefined: each inner stage's own exclusions, and where an
    inner stage lands on an outer one's. Rational functions only."""
    from sympy import denom, together
    bad, inner = set(), v
    for name in reversed(names):
        fv, expr = defs[name]
        if not expr.is_rational_function(fv):
            raise Reject('domain_not_rational')
        for p in solve(denom(together(expr)), fv):
            if not p.is_real or not p.is_Rational:
                raise Reject('domain_not_rational')
            for x0 in solve(Eq(inner, p), v):
                if not x0.is_real or not x0.is_Rational:
                    raise Reject('domain_not_rational')
                bad.add(x0)
        inner = expr.subs(fv, inner)
    return sorted(bad, key=float)


def fmt_value(v) -> str:
    """A value as the book prints one: `5.5`, but `1/32`, never `0.03125`."""
    return fmt(v, v.is_Rational and (v * 100).is_Integer)


def fmt_domain(points: list) -> str:
    return '{x | ' + ', '.join(f'x ≠ {fmt(p)}' for p in points) + '}'


def fmt_rule(expr, v) -> str:
    """A rule as the book writes one: a polynomial highest power first, a fraction as one
    fraction with its denominator factored (`(x^2 + 6x + 10)/(x + 3)^2`)."""
    from sympy import Pow, cancel, factor, fraction
    e = cancel(expr) if expr.is_rational_function(v) else simplify(expr)
    if e.is_polynomial(v):
        return fmt_poly(expand(e), v, True)
    if not e.is_rational_function(v):
        return fmt(e)
    num, den = fraction(e)
    top, bottom = fmt_poly(expand(num), v, True), factor(den)
    top = top if re.fullmatch(r'-?[\w^.]+', top) else f'({top})'
    low = fmt(bottom) if isinstance(bottom, Pow) or bottom.is_Atom else f'({fmt(bottom)})'
    return f'{top}/{low}'


def solve_composition(stem: str, params: dict) -> str:
    from sympy import Poly
    defs, rest = comp_defs(stem)
    ask = params['ask']
    if ask == 'express':                      # h(x) = … as a composition of two of the given functions
        target = defs.pop('h', None)
        if target is None:
            raise Reject('no_target')
        names = sorted(defs)
        v = defs[names[0]][0]
        hits = [[a, b] for a in names for b in names
                if simplify(compose(defs, [a, b], v) - target[1].subs(target[0], v)) == 0]
        return f'h(x) = {comp_name(_one(hits, "composition_not_unique"), "x")}'
    if ask == 'fit':                          # constants that make the stated composition identity hold
        x, body = defs[params['of']]
        identity = parse(params['equals'])
        unknowns = [s for s in body.free_symbols if s.name in params['unknowns']]
        eq = expand(compose(defs, list(params['names']), x) - identity.subs(Symbol('x'), x))
        found = [s for s in solve(Poly(eq, x).coeffs(), unknowns, dict=True)
                 if all(s[u] > 0 for u in unknowns if u.name in params.get('positive', ()))]
        sol = _one(found, 'not_fitted_once')
        return ', '.join(f'{u} = {fmt(sol[next(s for s in unknowns if s.name == u)])}' for u in params['unknowns'])
    m = re.fullmatch(COMP.pattern + r'(?:\s*=\s*(.+))?', rest[-1] if rest else '')
    if not m:
        raise Reject('no_composition_asked')
    names = [n.strip() for n in m.group(1).split(RING)]
    arg = m.group(2)
    v = Symbol(arg) if re.fullmatch(r'[A-Za-z]', arg) else None
    if ask == 'value':
        return f'{comp_name(names, arg)} = {fmt_value(simplify(compose(defs, names, parse(arg))))}'
    if v is None:
        raise Reject('rule_needs_a_variable')
    rule = compose(defs, names, v)
    if ask == 'rule':
        return f'{comp_name(names, arg)} = {fmt_rule(rule, v)}'
    if ask == 'rule_at':                      # the rule, then its value at a point
        at = parse(params['at'])
        return f"{comp_name(names, arg)} = {fmt_rule(rule, v)}, {comp_name(names, params['at'])} = {fmt_value(simplify(rule.subs(v, at)))}"
    if ask == 'domain':
        return fmt_domain(excluded_points(defs, names, v))
    if ask == 'rule_domain':
        return f'{comp_name(names, arg)} = {fmt_rule(rule, v)}, {fmt_domain(excluded_points(defs, names, v))}'
    if ask == 'show_equal':                   # two compositions with one rule
        other = [n.strip() for n in COMP.fullmatch(rest[-2]).group(1).split(RING)]
        r2 = compose(defs, other, v)
        if simplify(rule - r2) != 0:
            raise Reject('compositions_differ')
        return f'{comp_name(other, arg)} = {fmt_rule(r2, v)}, {comp_name(names, arg)} = {fmt_rule(rule, v)}'
    if ask == 'solve':                        # composition = value (the asked line's right side), off its excluded points
        if not m.group(3):
            raise Reject('no_equation')
        bad = set(excluded_points(defs, names, v))
        xs = [s for s in solve(Eq(rule, parse(m.group(3))), v) if s.is_real and s not in bad]
        return f'{v} = {fmt(_one(xs, "solution_not_unique"))}'
    raise Reject('unknown_ask')


# What the guide prints for these: a composition rule `(d◦c)(x) = 2x3 - 3` (exponents flattened,
# read by the stem rule; refused when the next line continues it, as `(c◦d)(x) = (2x - 3)` over `3`),
# a domain `{x|x ≠ -7, x ≠ -2}`, a composition named on its own `(f◦g)(x)`, the named parts
# `pair_applied` reads, and, ONLY for rows that opt in (`bare`), a bare number: guide p.43 prints
# items 1-6's values that way, one to a line, and holds no graph. Its page-number lines are never read.
DOMAIN_SET = re.compile(r'\{\s*x\s*\|\s*((?:x\s*≠\s*-?\d+(?:/\d+)?\s*,?\s*)+)\}')
BARE = re.compile(r'-?\d+(?:\.\d+)?')


def comp_entries(lines: list[str], prose: bool = False) -> list[tuple[str, tuple]]:
    out = [(raw, ('part',) + p) for raw, p in applied_entries(lines, prose)]
    cells = []
    for i, line in enumerate(lines):
        for cell in nfkc(line).translate(MINUS).split('\t'):
            cells.append((i, clean_entry(cell)))
    for i, raw in cells:
        if not raw:
            continue
        if (m := DOMAIN_SET.fullmatch(raw)):
            pts = frozenset(Rational(p.split('≠')[1].strip()) for p in re.findall(r'x\s*≠\s*-?\d+(?:/\d+)?', m.group(1)))
            out.append((raw, ('domain', pts)))
        elif (m := COMP.fullmatch(raw)):
            out.append((raw, ('name', comp_name([n.strip() for n in m.group(1).split(RING)], m.group(2)))))
        elif (m := re.fullmatch(COMP.pattern + r'\s*=\s*([^=]+)', raw)):
            nxt = lines[i + 1] if i + 1 < len(lines) else ''
            if CONTINUES.match(nfkc(nxt)):
                continue
            try:
                var = m.group(2)
                body = normalise_stem(m.group(3).replace(var, 'x'), 9).replace('x', var) if var != 'x' else normalise_stem(m.group(3), 9)
                out.append((raw, ('rule', comp_name([n.strip() for n in m.group(1).split(RING)], var), parse(body))))
            except Exception:  # noqa: BLE001 - an unreadable rule verifies nothing
                continue
        elif BARE.fullmatch(raw) and i > 1 and BARE.fullmatch(nfkc(lines[i]).strip()):
            # a whole line holding one number (the answer column); never a cell of a reproduced
            # question (`f(x) = ⇥1`), and never lines 0-1, the page's own number
            out.append((raw, ('bare', Rational(raw))))
    return out


def split_top(key: str) -> list[str]:
    """`a, {x | x ≠ 1, x ≠ 2}` -> two parts: commas inside braces stay."""
    parts, depth, cur = [], 0, ''
    for ch in key:
        depth += ch == '{'
        depth -= ch == '}'
        if ch == ',' and depth == 0:
            parts.append(cur.strip())
            cur = ''
        else:
            cur += ch
    return [p for p in [*parts, cur.strip()] if p]


def comp_key_part(part: str) -> tuple | None:
    if (m := DOMAIN_SET.fullmatch(part.replace(' ', ' '))):
        return ('domain', frozenset(Rational(p.split('≠')[1].strip()) for p in re.findall(r'x\s*≠\s*-?\d+(?:/\d+)?', m.group(1))))
    if (m := re.fullmatch(r'h\(x\) = (' + COMP.pattern + ')', part)):
        inner = COMP.fullmatch(m.group(1))
        return ('name', comp_name([n.strip() for n in inner.group(1).split(RING)], inner.group(2)))
    if (m := re.fullmatch(COMP.pattern + r' = (.+)', part)):
        name = comp_name([n.strip() for n in m.group(1).split(RING)], m.group(2))
        value = parse(m.group(3))
        return ('rule', name, value) if value.free_symbols else ('value', name, value)
    p = answer_part(part)
    return ('part',) + p if p else None


def comp_matches(key: tuple | None, printed: tuple, bare_ok: bool) -> bool:
    if key is None:
        return False
    kind = key[0]
    if kind == 'value':
        if printed[0] == 'bare':
            return bare_ok and simplify(key[2] - printed[1]) == 0
        return printed[0] == 'part' and printed[1] == key[1] and simplify(key[2] - printed[2]) == 0
    if kind == 'rule':
        return printed[0] == 'rule' and printed[1] == key[1] and simplify(key[2] - printed[2]) == 0
    if kind in ('domain', 'name'):
        return printed[0] == kind and printed[1] == key[1]
    return printed[0] == 'part' and part_matches(key[1:], printed[1:])


def pair_composition(records: list[dict], lines: list[str], bare: set[int], prose: bool = False) -> None:
    """As `pair_applied`: every part of a key must equal its own printed entry; an entry several
    records could take is used only where the page prints it as often as they need it."""
    entries = comp_entries(lines, prose)
    keys = {id(r): [comp_key_part(p) for p in split_top(r['computedAnswer'])] for r in records}
    taken: set[int] = set()
    for r in records:
        ok = id(r) in bare
        parts, used = keys[id(r)], []
        for part in parts:
            fits = [i for i, (_raw, e) in enumerate(entries) if comp_matches(part, e, ok)]
            rivals = [o for o in records if o is not r
                      and any(comp_matches(q, entries[i][1], id(o) in bare) for q in keys[id(o)] for i in fits)]
            free = [i for i in fits if i not in taken and i not in used]
            if len(fits) < 1 + len(rivals) or not free:
                break
            used.append(free[0])
        if parts and len(used) == len(parts):
            taken.update(used)
            r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
            r['printedAnswer'] = ' | '.join(entries[i][0] for i in used)


# ── polynomial functions (student p.16-17, lesson 5.1) ──────────────────────
# Items 1-8: is it a polynomial, and if so its standard form, leading coefficient, degree and
# constant term. The key is words as well as maths, so each word is one of these fixed labels on
# a line of its own, the maths on the next line (bidi scrambles a line that mixes them on web).
POLY_FORM_AR = 'الصورة القياسية:'
POLY_LEADING_AR = 'المعامل الرئيس:'
POLY_DEGREE_AR = 'الدرجة:'
POLY_CONSTANT_AR = 'الحد الثابت:'
NOT_POLY_AR = 'ليس كثير حدود'
POLY_LABELS = (POLY_FORM_AR, POLY_LEADING_AR, POLY_DEGREE_AR, POLY_CONSTANT_AR, NOT_POLY_AR)


def roots_to_sqrt(text: str) -> str:
    """The book's `√7 t` read as sqrt(7)*t (the safe parser would multiply a lone `√` in)."""
    return re.sub(r'√\s*(\d+)', r'sqrt(\1)', text)


def fmt_poly_terms(expr, v, decimal: bool) -> str:
    """As `fmt_poly`, but a surd coefficient keeps a space before the variable (`√7 t`, never `√7t`)."""
    from sympy import Poly
    out = ''
    for (p,), c in Poly(expr, v).terms():
        mag = fmt(abs(c), decimal)
        sep = ' ' if '√' in mag and p else ''
        body = mag if p == 0 else ('' if mag == '1' else mag + sep) + (str(v) if p == 1 else f'{v}^{p}')
        out += (('-' if c < 0 else '') + body) if not out else ((' - ' if c < 0 else ' + ') + body)
    return out or '0'


def solve_classify(stem: str) -> str:
    """The polynomial test is on the expression AS WRITTEN: `(5x^2 + 2x)/x` is not a polynomial
    though it simplifies to one, as the book and its guide say (x is in a denominator)."""
    from sympy import Poly
    m = DEF.fullmatch(stem.strip())
    if not m:
        raise Reject('not_a_function_definition')
    name, var, right = m.groups()
    expr = parse(roots_to_sqrt(right))
    v = next((s for s in expr.free_symbols if s.name == var), Symbol(var))
    if expr.free_symbols - {v}:
        raise Reject('more_than_one_variable')
    if not expr.is_polynomial(v):
        return NOT_POLY_AR
    poly = Poly(expand(expr), v)
    dec = '.' in right
    form = fmt_poly_terms(expand(expr), v, dec)
    return '\n'.join([POLY_FORM_AR, f'{name}({var}) = {form}', POLY_LEADING_AR, fmt(poly.LC(), dec),
                      POLY_DEGREE_AR, str(poly.degree()), POLY_CONSTANT_AR, fmt(poly.nth(0), dec)])


def solve_poly_ops(stem: str, params: dict | None = None) -> str:
    """Items 13-18: the definitions, one per line, then an expression in them (`h(x) + g(x)`).
    Item 23 (`cube_hole`): a cube of edge a with a square hole of side b through it, a and b on
    the stem's two lines: the volume left is a^3 - b^2 a."""
    if params and params.get('ask') == 'cube_hole':
        rows = dict(line.split(' = ', 1) for line in stem.strip().split('\n'))
        if set(rows) != {'a', 'b'}:
            raise Reject('cube_needs_a_and_b')
        a, b = parse(rows['a']), parse(rows['b'])
        return f"V(x) = {fmt_poly(expand(a ** 3 - b ** 2 * a), X, True)}"
    defs, rest = comp_defs(stem)
    if len(rest) != 1:
        raise Reject('no_expression_asked')
    text = rest[0].replace('·', '*').replace('∙', '*')
    for name, (v, expr) in defs.items():
        text = text.replace(f'{name}({v})', f'({expr})')
    if re.search(r'[a-wyzA-Z]\(', text):
        raise Reject('function_not_defined')
    value = expand(parse(text.replace('**', '^')))
    return f'{rest[0]} = {fmt_poly(value, X, True)}'


# The guide's labelled answers for 13-18 (appendix p.74): `13) ⇥h(x) +g(x) = x4 -2x3`, its tail on
# the next line when that line starts with a sign (`+3x-2`). Read with the stem rule (flattened
# exponents), and paired by LABEL and value: an entry answers only the item its number names.
LABELLED_RULE = re.compile(r'(\d{1,2})\)\s*(.+?)\s*=\s*([^=]+)')


def labelled_rules(lines: list[str]) -> list[tuple[int, str, object]]:
    out = []
    norm = [nfkc(l).translate(MINUS).replace('\t', ' ').strip() for l in lines]
    for i, line in enumerate(norm):
        m = LABELLED_RULE.fullmatch(line)
        if not m:
            continue
        body = m.group(3)
        j = i + 1
        while j < len(norm) and re.match(r'[+-]\s*\d*\s*[a-z\d]', norm[j]) and not LABELLED_RULE.fullmatch(norm[j]):
            body += ' ' + norm[j]
            j += 1
        try:
            out.append((int(m.group(1)), f'{m.group(1)}) {m.group(2)} = {body}',
                        parse(normalise_stem(body, MAX_EXP['derivative']))))
        except Exception:  # noqa: BLE001 - an unreadable entry verifies nothing
            continue
    return out


def pair_labelled_rules(records: list[dict], lines: list[str]) -> None:
    entries = labelled_rules(lines)
    for r in records:
        key = parse(r['computedAnswer'].split(' = ', 1)[1])
        hits = [e for e in entries if e[0] == r['source']['number'] and simplify(e[2] - key) == 0]
        if len(hits) == 1:
            r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
            r['printedAnswer'] = re.sub(r'\s+', ' ', hits[0][1])


# The unit test's 10-11 (guide p.65) print no label and no left side: the polynomial alone, a whole
# line (`2x4 + 2x3 + x2 -7x + 3`). An item is verified by the one such line its polynomial equals, by
# value, and only where no other item on the page needs that polynomial too. A line without x is
# never one: a bare number is an axis label or a page number.
def poly_lines(lines: list[str]) -> list[tuple[str, object]]:
    out = []
    for raw in lines:
        line = nfkc(raw).translate(MINUS).replace('\t', ' ').strip()
        if not POLY_LINE.fullmatch(line):
            continue
        try:
            out.append((re.sub(r'\s+', ' ', line), parse(normalise_stem(line, MAX_EXP['derivative']))))
        except Exception:  # noqa: BLE001 - an unreadable line verifies nothing
            continue
    return out


def pair_poly_lines(records: list[dict], lines: list[str]) -> None:
    entries = poly_lines(lines)
    keys = {id(r): parse(r['computedAnswer'].split(' = ', 1)[1]) for r in records}
    for r in records:
        key = keys[id(r)]
        hits = [raw for raw, e in entries if simplify(e - key) == 0]
        rivals = [o for o in records if o is not r and simplify(keys[id(o)] - key) == 0]
        if len(hits) == 1 and not rivals:
            r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
            r['printedAnswer'] = hits[0]


# ── inverse functions (student p.40-41, lesson 5.4) ─────────────────────────
# A stem's first line is the function, with its domain after a comma where the book gives one
# (`g(x) = 4 + √(6 - 3x), x ≤ 2`); `∛` is the real cube root. The inverse is the one branch of
# y = f(x) solved for x that undoes f at every sample point of the domain, or it is refused
# (`not_one_to_one`). Its domain, where f's was restricted, is f's range there.
INV = '⁻¹'
DOMAIN_COND = re.compile(r'(.+?),\s*(.+)')


def _real_roots_of(expr):
    """Odd roots as real roots, so ∛(-8) is -2 and not a complex principal value."""
    from sympy import real_root
    return expr.replace(lambda e: e.is_Pow and e.exp.is_Rational and e.exp.q % 2 == 1 and e.exp.p == 1 and e.exp.q > 1,
                        lambda e: real_root(e.base, e.exp.q))


def _domain(cond: str, v):
    from sympy import Interval, S, oo
    c = cond.replace(' ', '')
    if (m := re.fullmatch(r'(-?[\d./]+)≤' + v.name + r'≤(-?[\d./]+)', c)):
        return Interval(Rational(m.group(1)), Rational(m.group(2)))
    if (m := re.fullmatch(v.name + r'([≤≥])(-?[\d./]+)', c)):
        b = Rational(m.group(2))
        return Interval(-oo, b) if m.group(1) == '≤' else Interval(b, oo)
    if (m := re.fullmatch(v.name + r'≠(-?[\d./]+)', c)):
        return S.Reals - {Rational(m.group(1))}
    raise Reject('domain_not_read')


def _fmt_set(dom, v) -> str:
    from sympy import Interval, Union, oo, FiniteSet, Complement
    if isinstance(dom, Interval):
        a, b = dom.start, dom.end
        if a == -oo and b == oo:
            return ''
        if a == -oo:
            return f'{v} ≤ {fmt(b)}' if not dom.right_open else f'{v} < {fmt(b)}'
        if b == oo:
            return f'{v} ≥ {fmt(a)}' if not dom.left_open else f'{v} > {fmt(a)}'
        return f'{fmt(a)} ≤ {v} ≤ {fmt(b)}'
    if isinstance(dom, Union) and len(dom.args) == 2 and all(isinstance(i, Interval) for i in dom.args):
        left, right = sorted(dom.args, key=lambda i: float(i.start) if i.start.is_finite else -1e300)
        if left.start == -oo and right.end == oo and left.end == right.start and left.right_open and right.left_open:
            return f'{v} ≠ {fmt(left.end)}'
    if isinstance(dom, Complement) and isinstance(dom.args[1], FiniteSet) and len(dom.args[1]) == 1:
        return f'{v} ≠ {fmt(next(iter(dom.args[1])))}'
    raise Reject('range_not_written')


def fmt_root_expr(e) -> str:
    """√ and ∛ written with their reach in brackets: `2 + √(x - 4)`, never `2 + √x - 4`."""
    s = str(e).replace('**', '^')
    s = re.sub(r'real_root\(([^,]+), 3\)', r'cbrt(\1)', s)
    s = re.sub(r'\(([^()]+)\)\^\(1/3\)', r'cbrt(\1)', s)
    s = re.sub(r'(\w+)\^\(1/3\)', r'cbrt(\1)', s)
    s = re.sub(r'sqrt\((\w+)\)', r'√\1', s)
    s = s.replace('sqrt(', '√(')
    s = re.sub(r'cbrt\((\w+)\)', r'∛\1', s)
    s = s.replace('cbrt(', '∛(')
    return s.replace('*', '')


def invert(defn: str, natural: bool = False):
    """(name, variable, the inverse's expression, its domain text or '') of a stem line. With
    `natural`, a function with no written domain is taken on its natural one (`√(4 - x)`: x ≤ 4),
    and the inverse's domain is written: f's range there."""
    from sympy import S, Interval, oo, nsimplify
    from sympy.calculus.util import continuous_domain, function_range
    text = defn.replace('∛', 'cbrt')
    m = DOMAIN_COND.fullmatch(text)
    body, cond = (m.group(1), m.group(2)) if m and re.search(r'[≤≥≠]', m.group(2)) else (text, None)
    d = DEF.fullmatch(body.strip())
    if not d:
        raise Reject('not_a_function_definition')
    name, var, right = d.groups()
    right = re.sub(r'cbrt\s*\(?\s*([a-z])\s*\)?', r'(\1)^(1/3)', right)
    f = parse(roots_to_sqrt(right).replace('√(', 'sqrt('))
    v = next((s for s in f.free_symbols if s.name == var), Symbol(var))
    dom = _domain(cond, v) if cond else (continuous_domain(f, v, S.Reals) if natural else S.Reals)
    y = Symbol('y')
    samples = [s for s in (Rational(-3), Rational(-2), Rational(-1, 2), Rational(1, 2), Rational(2), Rational(3), Rational(5))
               if dom.contains(s) == True]  # noqa: E712 - sympy's three-valued contains
    if cond and isinstance(dom, Interval) and dom.start.is_finite and dom.end.is_finite:
        samples = [dom.start, (dom.start + dom.end) / 2, dom.end]
    fr = _real_roots_of(f)
    good = []
    for c in solve(Eq(y, f), v):
        cr = _real_roots_of(c)
        try:
            if all(abs(complex(cr.subs(y, fr.subs(v, s0)).evalf()) - complex(s0)) < 1e-9 for s0 in samples):
                good.append(c)
        except (TypeError, ValueError):
            continue
    inv = _one(good, 'not_one_to_one').subs(y, v)
    domain_text = _fmt_set(function_range(fr, v, dom), v) if cond or natural else ''
    return name, v, simplify(inv), domain_text


def fmt_inverse(inv, v) -> str:
    """An inverse as the book writes one: `x/8`, `(5x + 6)/3` (one fraction, never `5/3x`),
    `∛(x/4)` (a cube root of a rational function under one sign), `2 + √(x - 4)`."""
    from sympy import together, fraction, Pow
    if inv.has(Pow) and any(p.exp == Rational(1, 3) for p in inv.atoms(Pow)):
        inner = simplify(inv ** 3)
        if inner.is_rational_function(v):
            body = fmt_inverse(inner, v)
            return f'∛{body}' if re.fullmatch(r'\w+', body) else f'∛({body})'
    if not inv.is_rational_function(v):
        return fmt_root_expr(inv)
    num, den = fraction(together(expand(inv)))
    top = fmt_poly(expand(num), v, False) if num.is_polynomial(v) else fmt(num)
    if den == 1:
        return top
    top = top if re.fullmatch(r'-?\w+', top) else f'({top})'
    low = fmt(den) if den.is_Atom or isinstance(den, Pow) else f'({fmt_poly(expand(den), v, False) if den.is_polynomial(v) else fmt(den)})'
    return f'{top}/{low}'


def solve_inverse(stem: str, params: dict) -> str:
    from sympy import cancel
    ask = params['ask']
    lines = stem.strip().split('\n')
    if ask == 'pairs':                        # a function given as a set of ordered pairs
        m = re.fullmatch(r'([a-z]) = \{(.+)\}', lines[0])
        pairs = [(Rational(a), Rational(b)) for a, b in re.findall(r'\((-?[\d./]+),\s*(-?[\d./]+)\)', m.group(2))]
        if len({b for _a, b in pairs}) != len(pairs):
            raise Reject('not_one_to_one')
        return f"{m.group(1)}{INV} = {{{', '.join(f'({fmt(b)}, {fmt(a)})' for a, b in pairs)}}}"
    if ask == 'self_inverse':                 # f∘f is x
        m = DOMAIN_COND.fullmatch(lines[0])
        _defs, _rest = comp_defs(m.group(1) if m and re.search(r'[≤≥≠]', m.group(2)) else lines[0])
        (name, (v, f)), = _defs.items()
        if simplify(f.subs(v, f) - v) != 0:
            raise Reject('not_its_own_inverse')
        return f'({name}{RING}{name})({v}) = {v}'
    if ask == 'solve_with_inverse':          # (f∘g)(x) = g⁻¹(k) with a sign condition: `x > 0`
        defs, rest = comp_defs('\n'.join(l for l in lines if DEF.fullmatch(l)))
        m = re.fullmatch(r'\(([a-z])' + RING + r'([a-z])\)\(x\) = ([a-z])' + INV + r'\((-?[\d./]+)\)', lines[-1])
        if not m:
            raise Reject('no_equation')
        outer, inner, inv_of, k = m.groups()
        g_line = next(l for l in lines if l.startswith(f'{inv_of}('))
        _n, gv, ginv, _d = invert(g_line)
        target = simplify(ginv.subs(gv, Rational(k)))
        x = defs[inner][0]
        sols = [s for s in solve(Eq(compose(defs, [outer, inner], x), target), x) if s.is_real and s > 0]
        return f'{x} = {fmt(_one(sols, "solution_not_unique"), True)}'
    name, v, inv, dom = invert(lines[0], bool(params.get('natural_domain')))
    if ask == 'inverse':
        return f'{name}{INV}({v}) = {fmt_inverse(inv, v)}' + (f', {dom}' if dom else '')
    if ask == 'values':                       # the asked line: `f(-2)` or `f⁻¹(9)`
        m = re.fullmatch(r'([a-z])(' + INV + r')?\((-?[\d./]+)\)', lines[-1])
        if not m or m.group(1) != name:
            raise Reject('no_value_asked')
        at = Rational(m.group(3))
        defs, _rest = comp_defs(lines[0])
        f = defs[name][1]
        val = inv.subs(v, at) if m.group(2) else f.subs(defs[name][0], at)
        return f'{lines[-1]} = {fmt(simplify(val), True)}'
    if ask == 'inverse_at':                   # the inverse as a rule, then at a value, with a unit
        at = Rational(params['at'])
        w = Symbol(re.fullmatch(r'[A-Za-z]\((\w)\)', params['as']).group(1))   # n(C): a rule in C
        rule = cancel(inv.subs(v, w))
        return f"{params['as']} = {fmt_inverse(rule, w)}, {params['as'].split('(')[0]}({fmt(at, True)}) = {fmt(simplify(rule.subs(w, at)), True)} {params['unit']}"
    raise Reject('unknown_ask')


# The guide prints an inverse as a line holding `f -1` alone and the next line `(x) = …` (p.54,
# p.78). Read with the stem rule, and refused when the line after continues it (a split fraction,
# `x` over `8`) or when it holds a root: the text layer loses how far `√` reaches (`2+ √x-4`).
INV_HEAD = re.compile(r'(?:^|\t)\s*(?:\d{1,2}\(\s*\t?)?([a-z])\s*-\s*1\s*$')
PAIRS_SET = re.compile(r'([a-z])\s*-\s*1\s*=\s*\{((?:\s*\(\s*-?\d+\s*,\s*-?\d+\s*\)\s*,?)+)\}')


def inverse_entries(lines: list[str]) -> list[tuple[str, tuple]]:
    out = []
    norm = [nfkc(l).translate(MINUS) for l in lines]
    for i, line in enumerate(norm):
        if (m := INV_HEAD.search(line)) and i + 1 < len(norm):
            nxt = norm[i + 1].strip()
            after = norm[i + 2] if i + 2 < len(norm) else ''
            body = re.fullmatch(r'\(x\)\s*=\s*(.+)', nxt)
            if not body or '√' in nxt or '∛' in nxt or CONTINUES.match(after):
                continue
            rule, _sep, cond = body.group(1).partition(',')   # `-x2 + 4, x ≥ 0`: a domain after the rule
            try:
                out.append((f'{m.group(1)} -1 {nxt}', ('rule', m.group(1), parse(normalise_stem(rule.strip(), 9)),
                                                       _cond_key(cond))))
            except Exception:  # noqa: BLE001 - an unreadable entry verifies nothing
                continue
        if (m := PAIRS_SET.search(line)):
            pts = frozenset((Rational(a), Rational(b)) for a, b in re.findall(r'\((-?\d+)\s*,\s*(-?\d+)\)', m.group(2)))
            out.append((m.group(0).strip(), ('pairs', m.group(1), pts)))
    return out + [(raw, ('part',) + p) for raw, p in applied_entries(lines)]


def _cond_key(cond: str) -> str | None:
    """A written domain (`x ≥ 0`) as compared: no spaces; None where none is written."""
    c = re.sub(r'\s+', '', cond)
    return c or None


def inverse_key(key: str) -> tuple | None:
    if (m := re.fullmatch(r'([a-z])' + INV + r' = \{(.+)\}', key)):
        return ('pairs', m.group(1), frozenset((Rational(a), Rational(b)) for a, b in re.findall(r'\((-?[\d./]+), (-?[\d./]+)\)', m.group(2))))
    if (m := re.fullmatch(r'([a-z])' + INV + r'\(x\) = ([^,]+)(?:, (.+))?', key)) and not re.search('[√∛]', key):
        return ('rule', m.group(1), parse(m.group(2)), _cond_key(m.group(3) or ''))
    p = answer_part(key)
    return ('part',) + p if p else None


def pair_inverse(records: list[dict], lines: list[str]) -> None:
    """An item is verified by the one entry its whole key equals (by value); none, or two, and it stays computed."""
    entries = inverse_entries(lines)
    for r in records:
        k = inverse_key(r['computedAnswer'])
        if k is None:
            continue
        hits = [raw for raw, e in entries if e[0] == k[0] and (
            (k[0] == 'rule' and e[1] == k[1] and simplify(e[2] - k[2]) == 0 and e[3] == k[3])
            or (k[0] == 'pairs' and e[1] == k[1] and e[2] == k[2])
            or (k[0] == 'part' and part_matches(k[1:], e[1:])))]
        if len(hits) == 1:
            r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
            r['printedAnswer'] = re.sub(r'\s+', ' ', hits[0]).strip()


# ── division and rational functions (student p.23-24, lesson 5.2) ─────────
# 1-6 divide one polynomial by another; the key is the quotient and the remainder under two fixed
# labels, each a whole line with its maths on the next. 7-9 ask the domain, read off the function AS
# WRITTEN (a factor that cancels still excludes its zero); a domain with no exclusion is the fixed
# label `DOMAIN_ALL_AR`. 10-12 ask the asymptotes, domain and range (`x = c` is the vertical one,
# `y = d` the horizontal one, then the two sets); 13 and 15 the simplest form with its hole.
DIVISION_QUOTIENT_AR = 'ناتج القسمة:'
DIVISION_REMAINDER_AR = 'الباقي:'
DIVISION_LABELS = (DIVISION_QUOTIENT_AR, DIVISION_REMAINDER_AR)
DOMAIN_ALL_AR = 'جميع الأعداد الحقيقية'


def _undefined(expr, v) -> list:
    """Where the function as written divides by zero: the real zeros of every denominator in it."""
    from sympy import preorder_traversal, Pow
    bad = set()
    for node in preorder_traversal(expr):
        if isinstance(node, Pow) and node.exp.is_negative and node.base.has(v):
            for x0 in solve(node.base, v):
                if x0.is_real is False:
                    continue
                if not x0.is_Rational:
                    raise Reject('domain_not_rational')
                bad.add(x0)
    return sorted(bad, key=float)


def _rational_def(line: str):
    d = DEF.fullmatch(line.strip())
    if not d:
        raise Reject('not_a_function_definition')
    name, var, right = d.groups()
    f = parse(right)
    return name, next((s for s in f.free_symbols if s.name == var), Symbol(var)), f


def solve_rational(stem: str, params: dict) -> str:
    from sympy import cancel, div, fraction, limit, oo, S, Poly
    from sympy.calculus.util import function_range
    ask = params['ask']
    lines = stem.strip().split('\n')
    if ask == 'divide':                        # `(x^2 + 5x - 1) ÷ (x - 1)`
        m = re.fullmatch(r'\((.+)\) ÷ \((.+)\)', lines[0])
        if not m:
            raise Reject('not_a_division')
        num, den = parse(m.group(1)), parse(m.group(2))
        v = _one(sorted(num.free_symbols | den.free_symbols, key=str), 'not_one_variable')
        q, r = div(num, den, v)
        return '\n'.join((DIVISION_QUOTIENT_AR, fmt_poly(expand(q), v, True),
                          DIVISION_REMAINDER_AR, fmt_poly(expand(r), v, True)))
    if ask == 'param':                         # the length divides the area: every remainder coefficient is 0
        (_a, v, area), (_l, _v, length) = (_rational_def(l) for l in lines[:2])
        k = Symbol(params['param'])
        _q, r = div(area, length, v)
        sols = solve(Poly(r, v).coeffs(), k, dict=True) if r != 0 else []
        if len(sols) != 1 or k not in sols[0]:
            raise Reject('param_not_unique')
        return f'{k} = {fmt(sols[0][k], True)}'
    name, v, f = _rational_def(lines[0])
    bad = _undefined(f, v)
    if ask == 'domain':
        return fmt_domain(bad) if bad else DOMAIN_ALL_AR
    reduced = cancel(f)
    low = fraction(reduced)[1]
    if ask == 'hole':
        holes = [p for p in bad if low.subs(v, p) != 0]
        if not holes:
            raise Reject('no_hole')
        return f'{name}({v}) = {fmt_rule(reduced, v)}, ' + ', '.join(f'{v} ≠ {fmt(p)}' for p in holes)
    if ask == 'asymptotes':
        vertical = [p for p in bad if low.subs(v, p) == 0]
        ends = {limit(f, v, oo), limit(f, v, -oo)}
        if len(vertical) != 1 or len(ends) != 1 or not next(iter(ends)).is_finite:
            raise Reject('asymptotes_not_one_each')
        y = Symbol('y')
        rng = function_range(f, v, S.Reals - set(bad))
        return '\n'.join((f'{v} = {fmt(vertical[0])}', f'y = {fmt(next(iter(ends)))}', fmt_domain(bad),
                          '{y | ' + _fmt_set(rng, y) + '}'))
    raise Reject('unknown_ask')


# The guide's own words around each answer it prints (p.35, p.74-75), read after NFKC with
# diacritics, tatweel and stray control characters (p.74's sets start with a backspace, never a
# tab) removed. A line is read only in its template; anything else is not an entry.
RATIONAL_NOISE = re.compile(r'[ً-ْٰـ\x00-\x08\x0b-\x1f]')
DIVISION_LINE = re.compile(r'^\s*(.+?) ، والباقي: (.+?) الناتج:\s*$')
ASYMPTOTE_LINE = re.compile(r'(y = -?[\d./]+) ، وخط تقارب أفقي هو\s*(x = -?[\d./]+) (?:له|لهذا الاقتران) خط تقارب رأسي هو')
HOLE_LINE = re.compile(r'([a-z])\(x\) = ([^،؛]+?)\s*يبسط هذا الاقتران إلى')
SET_LINE = re.compile(r'^\s*\{\s*([xy])\s*\|([^{}]+)\}')
# p.65 closes a sentence on the set: `.{x|x ≠ 2} ؛ أي2 المجال: …` (its full stop leads, as RTL text does)
SET_SENTENCE = re.compile(r'^\s*\.\{\s*([xy])\s*\|([^{}]+)\}\s*؛ أي')
# The unit test's division (p.65): the dividend over the divisor equals the quotient plus the
# remainder over the divisor, the two fraction bars flattened to `8x3 + 12x – 5 = 4x2 -6x + 15 + -50`
# with the divisor alone on the next line. Read only when that holds: dividend = quotient · divisor
# + remainder, every part a polynomial in x, the remainder a number.
DIVISION_EQ = re.compile(r'^\s*([-+\s\dx.]+?)\s*=\s*([-+\s\dx.]+?)\s*\+\s*(-?\d+(?:\.\d+)?)\s*$')
POLY_LINE = re.compile(r'\s*[-+]?\s*\d*x[-+\s\dx.]*\s*')
SET_COND = re.compile(r'\s*([xy])\s*([≠<>≤≥])\s*(-?[\d./]+)\s*')


def _conds(text: str, var: str) -> frozenset | None:
    out = []
    for part in text.split(','):
        m = SET_COND.fullmatch(part)
        if not m or m.group(1) != var:
            return None
        out.append((m.group(2), Rational(m.group(3))))
    return frozenset(out)


def _poly_value(text: str):
    # a whole number is read as one only inside its template (`، والباقي: 5`): `normalise_stem`
    # refuses it alone, since the residue of a split fraction looks the same
    t = text.strip()
    return Rational(t) if re.fullmatch(r'-?\d+', t) else parse(normalise_stem(t, 9))


def rational_entries(lines: list[str]) -> list[tuple[str, tuple]]:
    out = []
    clean = [RATIONAL_NOISE.sub('', nfkc(raw)).translate(MINUS) for raw in lines]
    for i, raw in enumerate(lines):
        line = clean[i]
        try:
            if (m := DIVISION_EQ.fullmatch(line)) and i + 1 < len(lines) and POLY_LINE.fullmatch(clean[i + 1]):
                dividend, q, rem, d = (parse(normalise_stem(t.strip(), 9)) for t in (*m.groups(), clean[i + 1]))
                if simplify(dividend - (q * d + rem)) == 0:
                    out.append((f'{raw.strip()} / {lines[i + 1].strip()}', ('division', q, rem, dividend, d)))
            elif (m := DIVISION_LINE.match(line)):
                out.append((raw.strip(), ('division', _poly_value(m.group(2)), _poly_value(m.group(1)))))
            elif (m := ASYMPTOTE_LINE.search(line)):
                out.append((m.group(0), ('asymptotes', Rational(m.group(2)[4:]), Rational(m.group(1)[4:]))))
            elif (m := HOLE_LINE.search(line)):
                rule, _sep, cond = m.group(2).partition(',')
                conds = _conds(cond, 'x')
                if conds:
                    out.append((f'{m.group(1)}(x) = {m.group(2).strip()}', ('hole', m.group(1), _poly_value(rule), conds)))
            elif (m := SET_LINE.match(line) or SET_SENTENCE.match(line)) and (conds := _conds(m.group(2), m.group(1))):
                out.append((m.group(0).strip(), ('set', m.group(1), conds)))
        except Exception:  # noqa: BLE001 - an unreadable entry verifies nothing
            continue
    return out


def rational_key(key: str, stem: str = '') -> list[tuple] | None:
    """The parts of a lesson-5.2 key an entry must hold, each by value; None for a key nothing prints.
    A division's part also carries the dividend and divisor its stem asks about."""
    lines = key.split('\n')
    if lines[0] == DIVISION_QUOTIENT_AR and len(lines) == 4 and lines[2] == DIVISION_REMAINDER_AR:
        m = re.fullmatch(r'\((.+)\) ÷ \((.+)\)', stem.strip())
        if not m:
            return None
        return [('division', parse(lines[1]), parse(lines[3]), parse(m.group(1)), parse(m.group(2)))]
    if (m := re.fullmatch(r'([a-z])\(x\) = ([^,]+), (.+)', lines[0])) and len(lines) == 1:
        return [('hole', m.group(1), parse(m.group(2)), _conds(m.group(3), 'x'))]
    parts = []
    for line in lines:
        if (m := re.fullmatch(r'([xy]) = (-?[\d./]+)', line)):
            parts.append((m.group(1), Rational(m.group(2))))
        elif (m := re.fullmatch(r'\{([xy]) \|(.+)\}', line)) and (conds := _conds(m.group(2), m.group(1))):
            parts.append(('set', m.group(1), conds))
        else:
            return None
    if len(parts) == 4:                       # `x = c`, `y = d`, then the domain and range sets
        (_x, c), (_y, d) = parts[:2]
        return [('asymptotes', c, d)] + parts[2:]
    return parts if len(parts) == 1 and parts[0][0] == 'set' else None


def _same(a: tuple, b: tuple) -> bool:
    if a[0] != b[0]:
        return False
    if a[0] == 'division':
        # an entry that names its dividend and divisor (p.65's) answers only that division
        named = len(a) == len(b) == 5
        return all(simplify(a[i] - b[i]) == 0 for i in ((1, 2, 3, 4) if named else (1, 2)))
    if a[0] == 'hole':
        return a[1] == b[1] and simplify(a[2] - b[2]) == 0 and a[3] == b[3]
    return a == b


def pair_rational(records: list[dict], lines: list[str]) -> None:
    """An item is verified when EVERY part of its key equals exactly one printed entry, and no other
    item on the page needs an equal part more often than the page prints it."""
    entries = rational_entries(lines)
    keys = {id(r): rational_key(r['computedAnswer'], r.get('stem', '')) for r in records}
    for r in records:
        parts = keys[id(r)]
        if not parts:
            continue
        found = []
        for part in parts:
            hits = [raw for raw, e in entries if _same(part, e)]
            needed = sum(1 for k in keys.values() if k for p in k if _same(part, p))
            if not hits or len(hits) < needed or (needed == 1 and len(hits) != 1):
                break
            found.append(hits[0])
        else:
            r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
            r['printedAnswer'] = ' | '.join(re.sub(r'\s+', ' ', h).strip() for h in found)


# ── vectors (student p.86-87, lesson 7.1) ────────────────────────────────────
# A vector is written as the book writes it, `〈2, -6〉` (U+3008/9; the guide's U+2329/A become
# these under NFKC), and a vector named by two points without an arrow (`AB`), since plain text
# cannot draw one over two letters. Its key names it: `AB = 〈2, -6〉`, `|AB| = 2√10`.
# A key verifies only from an entry that NAMES or PAIRS its value: the guide's `〈2 , -6〉 |u| = 2 √10`
# (a vector and its magnitude on one line), `b = ±3`, «إذن، إحداثيا B هما: (3, 5)، أو (3, -1)».
# A bare vector (`〈-2, 4〉`) is never an entry, like a bare number: on p.86 the guide also prints
# the answers to the figure items, so `〈-2, 4〉` and `〈2, -4〉` stand there twice each.
# Each point of a stem has a line of its own, and a leg reads `E 248 m`: in a right-to-left paragraph
# `A(2, 5), B(4, -1)` prints as «B(4, −1) ,A(2, 5)» and `E: 248 m` as «248 m :E» (checked in Chromium).
VEC = re.compile(r'〈\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*〉')
NAMED_POINT = re.compile(r'([A-Z])\(\s*(-?[\d./]+|[a-z])\s*,\s*(-?[\d./]+|[a-z])\s*\)')
# compass letters, as the page's own rose prints them (a stem is Latin maths, never Arabic words)
DIRECTIONS = {'E': (1, 0), 'W': (-1, 0), 'N': (0, 1), 'S': (0, -1)}


def fmt_vec(v) -> str:
    return f'〈{fmt(v[0])}, {fmt(v[1])}〉'


def _magnitude(v):
    return sqrt(v[0] ** 2 + v[1] ** 2)


def _vec_line(stem: str, name: str) -> tuple:
    """`v = 〈4, b〉` -> the two components as written (a letter stays a symbol)."""
    m = re.search(re.escape(name) + r'\s*=\s*〈\s*([^,〈〉]+?)\s*,\s*([^,〈〉]+?)\s*〉', stem)
    if not m:
        raise Reject('no_vector')
    return parse(m.group(1)), parse(m.group(2))


def _number_after(stem: str, label: str) -> tuple:
    """`|F| = 350 N` -> (350, 'N'); `θ = 63°` -> (63, '°')."""
    m = re.search(re.escape(label) + r'\s*=\s*(√?)(\d+(?:\.\d+)?)\s*(°|[A-Za-z/]+)?', stem)
    if not m:
        raise Reject('no_' + label.strip('|'))
    value = parse(m.group(2))
    return (sqrt(value) if m.group(1) else value), m.group(3) or ''


_TERM = re.compile(r'\s*([+-])?\s*(\d+(?:\.\d+)?(?:/\d+)?)?\s*([a-z])\s*')


def _combine(expr: str, defs: dict) -> tuple:
    """`4d - 3e` over the written vectors -> the sum. A later term needs its sign, a name must be defined."""
    total, pos, used = [Integer(0), Integer(0)], 0, set()
    while pos < len(expr):
        m = _TERM.match(expr, pos)
        if not m or m.end() == pos or (pos > 0 and not m.group(1)):
            raise Reject('expression_not_read')
        if m.group(3) not in defs:
            raise Reject('vector_not_defined')
        k = parse(m.group(2)) if m.group(2) else Integer(1)
        k = -k if m.group(1) == '-' else k
        total[0] += k * defs[m.group(3)][0]
        total[1] += k * defs[m.group(3)][1]
        used.add(m.group(3))
        pos = m.end()
    if not used:
        raise Reject('no_vector_in_expression')
    return (total[0], total[1]), used


# Lesson 7.3, the scalar (dot) product (student p.100-101). A stem is Latin maths and nothing else: `a • b` asks
# for the product, `θ` for the angle, `a ⊥ b` / `a ∥ b` is the condition an unknown must meet. The verdict of
# item 10 is the only Arabic a key may hold, one of two whole lines.
PERP_LABELS = {True: 'متعامدان', False: 'غير متعامدين'}
_DOT_DEF = re.compile(r'([a-z]) = 〈\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*〉')


def _dot_defs(stem: str) -> tuple[dict, list[str]]:
    """The `a = 〈x, y〉` lines of a stem, and what is left (the asks)."""
    defs, wanted = {}, []
    for line in stem.strip().split('\n'):
        line = line.strip()
        m = _DOT_DEF.fullmatch(line)
        if not m:
            wanted.append(line)
        elif m.group(1) in defs:
            raise Reject('vector_defined_twice')
        else:
            defs[m.group(1)] = (parse(m.group(2)), parse(m.group(3)))
    return defs, wanted


def _dot(u, v):
    return u[0] * v[0] + u[1] * v[1]


def _angle_deg(u, v) -> tuple:
    """(degrees, exact): the angle between two non-zero vectors. A zero dot product is exactly 90."""
    nu, nv = _magnitude(u), _magnitude(v)
    if nu == 0 or nv == 0:
        raise Reject('zero_vector_has_no_angle')
    d = _dot(u, v)
    if d == 0:
        return Integer(90), True
    c = max(-1.0, min(1.0, float(d / (nu * nv))))
    return math.degrees(math.acos(c)), False


def _theta(label: str, angle: tuple, places: int = 1) -> str:
    deg, exact = angle
    return f'{label} = {fmt(deg)}°' if exact else f'{label} ≈ {deg:.{places}f}°'


def _two_vectors(stem: str, asks: list[str]) -> tuple:
    """Two written vectors whose stem asks exactly `asks` (`{dot}` stands for `a • b`, in definition order)."""
    defs, wanted = _dot_defs(stem)
    if len(defs) != 2:
        raise Reject('two_vectors_needed')
    (n1, u), (n2, v) = defs.items()
    if wanted != [a.format(dot=f'{n1} • {n2}') for a in asks]:
        raise Reject('ask_not_read')
    return n1, u, n2, v


def solve_vector(stem: str, params: dict) -> str:
    from sympy import cos, pi, sin
    ask = params['ask']
    pts = {n: (parse(a), parse(b)) for n, a, b in NAMED_POINT.findall(stem)}
    if ask == 'from_points':                # AB from its start A and end B, then |AB|
        (s, a), (e, b) = list(pts.items())
        v = (b[0] - a[0], b[1] - a[1])
        return f'{s}{e} = {fmt_vec(v)}\n|{s}{e}| = {fmt(simplify(_magnitude(v)))}'
    if ask == 'magnitude':                  # |v| of a written vector
        name = params['name']
        return f'|{name}| = {fmt(simplify(_magnitude(_vec_line(stem, name))))}'
    if ask == 'named':                      # a vector between named points; O is the origin, `mid` a midpoint
        pts['O'] = (Integer(0), Integer(0))
        if 'mid' in params:
            m, p, q = params['mid']
            pts[m] = ((pts[p][0] + pts[q][0]) / 2, (pts[p][1] + pts[q][1]) / 2)
        want = stem.strip().split('\n')[-1].strip()
        if len(want) != 2 or any(c not in pts for c in want):
            raise Reject('vector_not_named')
        a, b = pts[want[0]], pts[want[1]]
        return f'{want} = {fmt_vec((b[0] - a[0], b[1] - a[1]))}'
    if ask == 'components':                 # the horizontal and vertical components as written
        name, unit = params['name'], params.get('unit', '')
        (vx, ux), (vy, uy) = _number_after(stem, f'{name}x'), _number_after(stem, f'{name}y')
        if ux != uy:
            raise Reject('components_in_two_units')
        return f'{name} = {fmt_vec((vx, vy))} {ux}'.rstrip()
    if ask == 'legs':                       # straight legs in compass directions, added
        total = [Integer(0), Integer(0)]
        units = set()
        for line in stem.strip().split('\n'):
            m = re.fullmatch(r'\s*(\S+) (\d+(?:\.\d+)?) ([a-z]+)\s*', line)
            if not m or m.group(1) not in DIRECTIONS:
                raise Reject('leg_not_read')
            dx, dy = DIRECTIONS[m.group(1)]
            total[0] += dx * parse(m.group(2))
            total[1] += dy * parse(m.group(2))
            units.add(m.group(3))
        if len(units) != 1:
            raise Reject('legs_in_two_units')
        unit = units.pop()
        if params.get('distance'):           # and how far the end is from the start
            return f'{fmt_vec(total)} {unit}\n|v| = {fmt(simplify(_magnitude(total)))} {unit}'
        return f'{fmt_vec(total)} {unit}'
    if ask == 'polar':                      # |v| and the angle with the positive x axis
        name = params['name']
        r, unit = _number_after(stem, f'|{name}|')
        deg, mark = _number_after(stem, 'θ')
        if mark != '°':
            raise Reject('angle_not_in_degrees')
        exact = (simplify(r * cos(deg * pi / 180)), simplify(r * sin(deg * pi / 180)))
        tail = f' {unit}' if unit else ''
        if all(c.is_Rational for c in exact):
            return f'{name} = {fmt_vec(exact)}{tail}'
        approx = ', '.join(f'{float(c):.2f}' for c in exact)
        return f'{name} = 〈{fmt(r)} cos {fmt(deg)}°, {fmt(r)} sin {fmt(deg)}°〉 ≈ 〈{approx}〉{tail}'
    if ask == 'end_from_length':            # the end point's unknown coordinate, from |AB|
        (s, a), (e, b) = list(pts.items())
        length, _u = _number_after(stem, f'|{s}{e}|')
        unknown = next(iter((set(b[0].free_symbols) | set(b[1].free_symbols))), None)
        if unknown is None:
            raise Reject('no_unknown')
        sols = sorted((x for x in solve(Eq((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, length ** 2), unknown)
                       if x.is_real), key=float)
        if not sols:
            raise Reject('no_real_point')
        return '\n'.join(f'{e}({fmt(b[0].subs(unknown, x))}, {fmt(b[1].subs(unknown, x))})' for x in sols)
    if ask == 'ops':                        # `a = 〈x, y〉` lines, then expressions on them (`3c + b`, `|4d - 3e|`)
        defs, wanted = {}, []
        for line in stem.strip().split('\n'):
            m = re.fullmatch(r'([a-z]) = 〈\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*〉', line.strip())
            if m:
                defs[m.group(1)] = (parse(m.group(2)), parse(m.group(3)))
            else:
                wanted.append(line.strip())
        if not wanted:
            raise Reject('no_expression')
        out, used = [], set()
        for w in wanted:
            bars = len(w) > 2 and w[0] == '|' and w[-1] == '|'
            v, names = _combine(w[1:-1] if bars else w, defs)
            used |= names
            out.append(f'{w} = {fmt(simplify(_magnitude(v)))}' if bars else f'{w} = {fmt_vec(v)}')
        if used != set(defs):                # a stem keeps only the vectors its expressions use
            raise Reject('vector_not_used')
        return '\n'.join(out)
    if ask == 'vector_equation':            # `〈7, -5〉 = 〈3x - y, y - x^2〉`: the unknowns, over the reals
        m = re.fullmatch(r'〈\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*〉\s*=\s*〈([^,〈〉]+),([^,〈〉]+)〉', stem.strip())
        if not m:
            raise Reject('equation_not_read')
        vx, vy = parse('x'), parse('y')
        sols = [r for r in solve([Eq(parse(m.group(3)), parse(m.group(1))), Eq(parse(m.group(4)), parse(m.group(2)))],
                                 (vx, vy), dict=True) if all(r.get(v) is not None and r[v].is_real for v in (vx, vy))]
        if not sols:
            raise Reject('no_real_solution')
        sols.sort(key=lambda r: (float(r[vx]), float(r[vy])))
        return '\n'.join(f'x = {fmt(r[vx])}, y = {fmt(r[vy])}' for r in sols)
    if ask == 'component_from_length':      # the unknown component, from |v|
        name = params['name']
        v = _vec_line(stem, name)
        length, _u = _number_after(stem, f'|{name}|')
        unknown = next(iter(set(v[0].free_symbols) | set(v[1].free_symbols)), None)
        if unknown is None:
            raise Reject('no_unknown')
        sols = sorted((x for x in solve(Eq(v[0] ** 2 + v[1] ** 2, length ** 2), unknown) if x.is_real), key=float)
        if not sols:
            raise Reject('no_real_component')
        return ', '.join(f'{unknown} = {fmt(x)}' for x in sols)
    if ask == 'dot':                        # a • b of two written vectors
        n1, u, n2, v = _two_vectors(stem, ['{dot}'])
        return f'{n1} • {n2} = {fmt(_dot(u, v))}'
    if ask == 'angle':                      # the angle between two written vectors, to a tenth
        _n1, u, _n2, v = _two_vectors(stem, ['θ'])
        return _theta('θ', _angle_deg(u, v))
    if ask == 'dot_angle':                  # a • b, then the angle between them
        n1, u, n2, v = _two_vectors(stem, ['{dot}', 'θ'])
        return f'{n1} • {n2} = {fmt(_dot(u, v))}\n{_theta("θ", _angle_deg(u, v))}'
    if ask == 'perpendicular':              # a • b, and whether it is zero
        defs, wanted = _dot_defs(stem)
        if len(defs) != 2 or wanted:
            raise Reject('two_vectors_needed')
        (n1, u), (n2, v) = defs.items()
        d = _dot(u, v)
        return f'{n1} • {n2} = {fmt(d)}\n{PERP_LABELS[d == 0]}'
    if ask == 'dot_mag':                    # a • b from |a|, |b| and the angle between them
        names = re.findall(r'^\|([a-z])\|\s*=', stem, re.M)
        if len(names) != 2 or names[0] == names[1]:
            raise Reject('two_magnitudes_needed')
        (r1, u1), (r2, u2) = (_number_after(stem, f'|{n}|') for n in names)
        deg, mark = _number_after(stem, 'θ')
        if u1 or u2 or mark != '°':
            raise Reject('angle_not_in_degrees')
        value = simplify(r1 * r2 * sym_cos(deg * sym_pi / 180))
        head = f'{names[0]} • {names[1]} = {fmt(r1)} × {fmt(r2)} × cos {fmt(deg)}°'
        return f'{head} = {fmt(value)}' if value.is_Rational else f'{head} ≈ {float(value):.2f}'
    if ask == 'dot_param':                  # the unknown that makes two vectors perpendicular (⊥) or parallel (∥)
        cond = re.fullmatch(r'([a-z]) ([⊥∥]) ([a-z])', stem.strip().split('\n')[-1].strip())
        if not cond:
            raise Reject('condition_not_read')
        u, v = _vec_line(stem, cond.group(1)), _vec_line(stem, cond.group(3))
        unknowns = set(u[0].free_symbols) | set(u[1].free_symbols) | set(v[0].free_symbols) | set(v[1].free_symbols)
        if len(unknowns) != 1:
            raise Reject('one_unknown_needed')
        (unknown,) = unknowns
        sols = [r for r in solve(_dot(u, v) if cond.group(2) == '⊥' else u[0] * v[1] - u[1] * v[0], unknown)
                if r.is_real]
        if len(sols) != 1:
            raise Reject('not_one_value')
        return f'{unknown} = {fmt(sols[0])}'
    if ask in ('work', 'work_angle'):       # W = |F| |d| cos θ, in joules (newtons and metres; a km is converted)
        force, fu = _number_after(stem, '|F|')
        dist, du = _number_after(stem, '|d|')
        if fu != 'N' or du not in ('m', 'km') or (ask == 'work' and du != 'm'):
            raise Reject('units_not_newtons_and_metres')
        if ask == 'work':
            deg, mark = _number_after(stem, 'θ')
            if mark != '°':
                raise Reject('angle_not_in_degrees')
            w = simplify(force * dist * sym_cos(deg * sym_pi / 180))
            head = f'W = {fmt(force)} × {fmt(dist)} × cos {fmt(deg)}°'
            return f'{head} = {fmt(w)} J' if w.is_Rational else f'{head} ≈ {float(w):.1f} J'
        done, wu = _number_after(stem, 'W')
        c = done / (force * dist * (1000 if du == 'km' else 1))
        if wu != 'J' or not -1 <= c <= 1:
            raise Reject('no_such_angle')
        return f'θ ≈ {math.degrees(math.acos(float(c))):.{params.get("places", 1)}f}°'
    if ask == 'triangle':                   # an isosceles triangle from its vertices: sides, then every angle
        if len(pts) != 3:
            raise Reject('three_vertices_needed')
        (A, a), (B, b), (C, c) = pts.items()
        edge = lambda p, q: (q[0] - p[0], q[1] - p[1])
        if edge(a, b)[0] * edge(a, c)[1] - edge(a, b)[1] * edge(a, c)[0] == 0:
            raise Reject('vertices_in_a_line')
        sides = [(A + B, edge(a, b)), (B + C, edge(b, c)), (A + C, edge(a, c))]
        if len({simplify(_dot(v, v)) for _n, v in sides}) == 3:
            raise Reject('not_isosceles')
        lines = [f'|{n}| = {fmt(simplify(_magnitude(v)))}' for n, v in sides]
        for name, p, q, r in ((A, a, b, c), (B, b, a, c), (C, c, a, b)):
            lines.append(_theta(name, _angle_deg(edge(p, q), edge(p, r))))
        return '\n'.join(lines)
    raise Reject('unknown_vector_ask')


VEC_MAG_LINE = re.compile(r'^\s*〈\s*(-?[\d./]+)\s*,\s*(-?[\d./]+)\s*〉\s*\|[a-z]\|\s*=\s*([\d√ ./]+?)\s*$')
PLUS_MINUS = re.compile(r'(?<![A-Za-z])([a-z])\s*=\s*±\s*(\d+(?:\.\d+)?)\s*$')
POINTS_SENTENCE = re.compile(r'^\s*\.?\s*\((-?\d+)\s*,\s*(-?\d+)\)\s*،\s*أو\s*\((-?\d+)\s*,\s*(-?\d+)\)\s*هما:\s*([A-Z])\s*إذن، إحداثيا\s*$')


def _radical(text: str):
    """`2 √10` -> 2*sqrt(10); `√145` -> sqrt(145); `0` -> 0. Anything else is unreadable."""
    t = text.replace(' ', '')
    m = re.fullmatch(r'(\d*)√(\d+)', t)
    if m:
        return (Integer(m.group(1)) if m.group(1) else Integer(1)) * sqrt(Integer(m.group(2)))
    if re.fullmatch(r'\d+', t):
        return Integer(t)
    raise ValueError(text)


def vector_entries(lines: list[str]) -> list[tuple[str, tuple]]:
    """The guide's entries that name or pair a value; a bare vector or number is never one.

    A stacked fraction is joined only in the one layout p.86 prints for item 6:
    `〈4, 1` / `3 〉 |u| = √145` / `3` is `〈4, 1/3〉 |u| = √145/3`.
    """
    norm = [nfkc(l).translate(MINUS).strip() for l in lines]
    out = []
    i = 0
    while i < len(norm):
        line = norm[i]
        stacked = re.fullmatch(r'〈\s*(-?\d+)\s*,\s*(-?\d+)', line)
        if stacked and i + 2 < len(norm):
            nxt = re.fullmatch(r'(\d+)\s*〉\s*(\|[a-z]\|\s*=\s*√\d+)', norm[i + 1])
            den = re.fullmatch(r'\d+', norm[i + 2])
            if nxt and den:
                line = f'〈{stacked.group(1)}, {stacked.group(2)}/{nxt.group(1)}〉 {nxt.group(2)}'
                raw = ' / '.join(norm[i:i + 3])
                m = VEC_MAG_LINE.match(line)
                if m:
                    out.append((raw, ('vec_mag', (Rational(m.group(1)), Rational(m.group(2))),
                                      _radical(m.group(3)) / Integer(den.group(0)))))
                i += 3
                continue
        if (m := VEC_MAG_LINE.match(line)):
            try:
                out.append((line, ('vec_mag', (Rational(m.group(1)), Rational(m.group(2))), _radical(m.group(3)))))
            except ValueError:
                pass
        if (m := PLUS_MINUS.search(line)):
            k = Rational(m.group(2))
            out.append((m.group(0).strip(), ('values', m.group(1), frozenset({k, -k}))))
        if (m := POINTS_SENTENCE.match(line)):
            pts = frozenset({(Integer(m.group(1)), Integer(m.group(2))), (Integer(m.group(3)), Integer(m.group(4)))})
            out.append((line, ('points', m.group(5), pts)))
        i += 1
    return out


def vector_key(key: str) -> tuple | None:
    """The part of a key an entry can equal; None for a key the guide can only print bare."""
    if (m := re.fullmatch(r'([A-Za-z]+) = 〈(-?[\d./]+), (-?[\d./]+)〉\n\|\1\| = (.+)', key)):
        return ('vec_mag', (Rational(m.group(2)), Rational(m.group(3))), parse(re.sub(r'√(\d+)', r'sqrt(\1)', m.group(4))))
    lines = key.split('\n')
    pts = [NAMED_POINT.fullmatch(l) for l in lines]
    if all(pts) and len({p.group(1) for p in pts}) == 1:
        return ('points', pts[0].group(1), frozenset((Rational(p.group(2)), Rational(p.group(3))) for p in pts))
    vals = [re.fullmatch(r'([a-z]) = (-?[\d./]+)', p) for p in key.split(', ')]
    if all(vals) and len({v.group(1) for v in vals}) == 1:
        return ('values', vals[0].group(1), frozenset(Rational(v.group(2)) for v in vals))
    return None


def pair_vector(records: list[dict], lines: list[str]) -> None:
    """Verified by the one entry its whole key equals by value; none, or two, and it stays computed."""
    entries = vector_entries(lines)
    for r in records:
        k = vector_key(r['computedAnswer'])
        if k is None:
            continue
        hits = [raw for raw, e in entries if e[0] == k[0] and (
            (k[0] == 'vec_mag' and e[1] == k[1] and simplify(e[2] - k[2]) == 0)
            or (k[0] in ('points', 'values') and e[1] == k[1] and e[2] == k[2]))]
        if len(hits) == 1:
            r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
            r['printedAnswer'] = re.sub(r'\s+', ' ', hits[0]).strip()


DOT_VERDICT = re.compile(r'([a-z]) \. ([a-z]) = (-?\d+)\s*$')
DOT_VALUE = re.compile(r'(?:^|[,،]\s*)([a-z])\s*=\s*(-?\d+(?:/\d+)?)\s*$')
DOT_ANGLE = re.compile(r'θ\s*=\s*cos\s*-1\s*\(\s*(\d+)\s*/\s*(\d+)\s*\)\s*≈\s*(\d+\.(\d+))°')


def dot_entries(lines: list[str]) -> list[tuple[str, tuple]]:
    """The guide's lines that name or work out a value; a bare number or angle is never one.

    A verdict is a line holding both `a . e = 1` and the words «غير متعامدين» (or «متعامدان»); a value is a
    line that ends in `b = -8`; an angle is `θ = cos -1 (46 ÷ 408000) ≈ 89.9935°` (the guide splits it over two
    lines) and only when the arithmetic of that line holds to the digits it prints.
    """
    norm = [nfkc(l).translate(MINUS).strip() for l in lines]
    out = []
    for i, line in enumerate(norm):
        if (m := DOT_VERDICT.search(line)) and 'متعامد' in line:
            out.append((line, ('verdict', (m.group(1), m.group(2)), Rational(m.group(3)), 'غير متعامد' not in line)))
        elif (m := DOT_VALUE.search(line)):
            out.append((line, ('values', m.group(1), frozenset({Rational(m.group(2))}))))
        joined = f'{line} {norm[i + 1]}' if i + 1 < len(norm) else line
        if (m := DOT_ANGLE.search(joined)) and re.search(r'θ\s*=\s*cos\s*-1\s*$|θ\s*=\s*cos\s*-1\s*\(', line):
            n, d, printed, places = int(m.group(1)), int(m.group(2)), m.group(3), len(m.group(4))
            if d and n <= d and f'{math.degrees(math.acos(n / d)):.{places}f}' == printed:
                out.append((m.group(0), ('angle', printed)))
    return out


def dot_key(key: str) -> tuple | None:
    """The part of a key an entry can equal; None for a key the guide can only print bare."""
    lines = key.split('\n')
    if len(lines) == 2 and (m := re.fullmatch(r'([a-z]) • ([a-z]) = (-?\d+)', lines[0])) \
            and lines[1] in PERP_LABELS.values():
        return ('verdict', (m.group(1), m.group(2)), Rational(m.group(3)), lines[1] == PERP_LABELS[True])
    if (m := re.fullmatch(r'([a-z]) = (-?\d+(?:/\d+)?)', key)):
        return ('values', m.group(1), frozenset({Rational(m.group(2))}))
    if (m := re.fullmatch(r'θ ≈ (\d+\.\d{4})°', key)):
        return ('angle', m.group(1))
    return None


def pair_dot(records: list[dict], lines: list[str]) -> None:
    """Verified by the one entry its whole key equals; none, or two, and it stays computed."""
    entries = dot_entries(lines)
    for r in records:
        k = dot_key(r['computedAnswer'])
        if k is None:
            continue
        hits = [raw for raw, e in entries if e == k]
        if len(hits) == 1:
            r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
            r['printedAnswer'] = re.sub(r'\s+', ' ', hits[0]).strip()


def join_continued(text: str) -> str:
    """Join a line that starts with + or − onto the line before it: an expression the text
    layer broke (student p.77 item 23, `2x3 -4x2` over `+2x+1`). Only for the rows that ask
    (`params['join']`): a line starting with a digit, like a split fraction's `5 x3`, stays."""
    return re.sub(r'\n[ \t]*(?=[+\-−–])', ' ', text)


EXTREMA_POINT = re.compile(r'([a-z])\((.+)\) = (.+)')


def extrema_set(key: str) -> set | None:
    """A max/min key as {(kind, x, value)}, exact; None if it is not a key of this family."""
    if key == EXTREMA_NONE_AR:
        return set()
    out, kind = set(), None
    for line in key.split('\n'):
        if line in (EXTREMA_MAX_AR, EXTREMA_MIN_AR):
            kind = 'max' if line == EXTREMA_MAX_AR else 'min'
        elif line in (EXTREMA_NO_MAX_AR, EXTREMA_NO_MIN_AR):
            kind = None
        elif kind and (m := EXTREMA_POINT.fullmatch(line)):
            out.add((kind, simplify(parse(m.group(2).replace('√', 'sqrt'))),
                     simplify(parse(m.group(3).replace('√', 'sqrt')))))
        else:
            return None
    return out


# The s2 guide prints a unit-test max/min answer on a line ending in its item number:
# «لا توجد قيم عظمى وقيم صغرى. ⇥)20», «: صغرى.(2.5, -0.25) ⇥)22». Only that line is read. A line
# whose points cannot all be read (p.112's `3 , 1.296) )23`, a fragment of a split fraction)
# reads as None and verifies nothing; a line that holds part of an answer verifies nothing either,
# because the item is verified only when the line's set EQUALS the computed one.
PRINTED_NONE_AR = 'لا توجد قيم عظمى وقيم صغرى'
PRINTED_POINT = re.compile(r'(عظمى|صغرى)\s*\.?\s*\(([^()]*)\)')


def printed_extrema(text: str) -> dict[int, tuple[str, set | None]]:
    out: dict[int, tuple[str, set | None]] = {}
    for line in (nfkc(l) for l in text.split('\n')):
        label = PRINTED_LABEL.search(line)
        if not label:
            continue
        raw = re.sub(r'\s+', ' ', line).strip()
        body = line[:label.start()]
        if body.strip().strip('.: ').strip() == PRINTED_NONE_AR:
            out[int(label.group(1))] = (raw, set())
            continue
        found, rest = set(), PRINTED_POINT.sub('', body)
        try:
            for kind, pair in PRINTED_POINT.findall(body):
                a, b = pair.translate(MINUS).split(',')
                found.add(('max' if kind == 'عظمى' else 'min', simplify(parse(a)), simplify(parse(b))))
        except Exception:  # noqa: BLE001 - an unreadable printed point verifies nothing
            found = set()
        # anything left beyond punctuation means the line holds more than whole points
        out[int(label.group(1))] = (raw, found if found and not re.search(r'[^\s.:،]', rest) else None)
    return out


def pair_extrema(records: list[dict], printed: dict[int, tuple[str, set | None]]) -> None:
    """Verify a record when its own labelled line holds exactly its computed answer."""
    for r in records:
        raw, found = printed.get(r['source']['number'], ('', None))
        if found is not None and found == extrema_set(r['computedAnswer']):
            r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
            r['printedAnswer'] = raw


# ── the s2 guide's printed derivatives ───────────────────────────────────────
# The guide reproduces a student page and prints the answers on it, in its own order
# and sometimes with the item number after them («f '(x) = 8x 7 )15»). An entry is
# `name '(x) = value`; several can share a line. The value is read with the stem's own
# exponent rule, and an entry whose value cannot be read cleanly, or that ends a line
# whose next line is a bare number (a fraction split over lines), is skipped - it can
# then verify nothing. A printed answer verifies an item only when the name, the value
# (by SymPy) and any printed number all agree; nothing is paired by position.
PRINTED_DERIVATIVE = re.compile(r"(?<![A-Za-z])([a-z])\s*'\s*\(x\)\s*=\s*")
PRINTED_LABEL = re.compile(r'\s*\)\s*(\d{1,2})\s*$')


# A line shaped like this continues the entry on the line before, which is then cut off and
# not read: a bare number (a fraction's denominator), an operator then a space (`3x 2` over
# `- 12`), or a number then a space and a term (`1` over `3 x2`). Narrower than "starts with a
# sign or digit" on purpose: guide p.102 prints the NEXT answer on the next line (`-26.8`,
# a signed number with no space; `4⇥التدريب`, a section number), and those are not continuations.
CONTINUES = re.compile(r'\s*(?:\d+\s*$|[-+*/^]\s|\d+ +[A-Za-z(√])')


def printed_derivatives(text: str) -> list[tuple[str, str, int | None, str]]:
    """[(name, value as the stem rule reads it, printed item number or None, the entry as printed)].

    Fails closed on three layouts: an entry that ends a line the next line continues; a tab
    inside a value (the text layer separates columns with tabs, so `2x ⇥3` is two columns,
    never 2x³ - the exponent gaps it flattens are spaces); and, on a page where some entry is
    labelled with its item number, every unlabelled entry (it answers some other question).
    """
    lines = [nfkc(l).translate(MINUS) for l in text.split('\n')]
    out = []
    for i, line in enumerate(lines):
        heads = list(PRINTED_DERIVATIVE.finditer(line))
        for k, h in enumerate(heads):
            end = heads[k + 1].start() if k + 1 < len(heads) else len(line)
            raw = re.sub(r'\s+', ' ', line[h.start():end]).strip()
            value = line[h.end():end]
            label = PRINTED_LABEL.search(value)
            if label:
                value = value[:label.start()]
            value = value.strip()
            last = k + 1 == len(heads)
            if not value or '\t' in value or (last and i + 1 < len(lines) and CONTINUES.match(lines[i + 1])):
                continue
            try:
                value = value if re.fullmatch(r'-?\d+', value) else normalise_stem(value, MAX_EXP['derivative'])
                parse(value)
            except Exception:  # noqa: BLE001 - an unreadable printed entry verifies nothing
                continue
            out.append((h.group(1), value, int(label.group(1)) if label else None, raw))
    if any(e[2] is not None for e in out):
        out = [e for e in out if e[2] is not None]
    return out


def derivative_matches(entry: tuple, record: dict) -> bool:
    name, value, label = entry[:3]
    if label is not None and label != record['source']['number']:
        return False
    computed_name, computed_value = record['computedAnswer'].split("'(x) = ")
    return name == computed_name and simplify(parse(value) - parse(computed_value)) == 0


def pair_derivatives(records: list[dict], entries: list[tuple]) -> None:
    """Verify each record against one printed entry, in item order, each entry once.

    Labelled entries are tried first, so an unlabelled one is never spent on an item whose
    own labelled entry is on the page."""
    free = sorted(entries, key=lambda e: e[2] is None)
    for r in sorted(records, key=lambda r: r['source']['number']):
        hit = next((e for e in free if derivative_matches(e, r)), None)
        if hit is None:
            continue
        free.remove(hit)
        r['status'], r['verificationSource'] = assign_state(r['computedAnswer'], r['computedAnswer'], False)
        r['printedAnswer'] = hit[3]


OPT = re.compile(r'([a-d])\)\s*(\([^()]*\))')


def solve_mcq_pair(body: str) -> tuple[str, list[str], int]:
    """(stem, options, index of the single option satisfying both equations)."""
    cut = re.search(r'^a\)', body, re.M)
    if not cut:
        raise Reject('no_options')
    stem = normalise_stem(body[:cut.start()], MAX_EXP['mcq_pair'])
    found = OPT.findall(body[cut.start():])
    if [k for k, _ in found] != ['a', 'b', 'c', 'd']:
        raise Reject('options_not_a_to_d')
    options = [re.sub(r'\s+', ' ', v.translate(MINUS)) for _, v in found]
    lines = stem.split('\n')
    if len(lines) != 2:
        raise Reject('not_two_equations')
    sides = [eq_sides(l) for l in lines]
    hits = []
    for i, option in enumerate(options):
        a, b = (parse(p) for p in option.strip('()').split(','))
        if all(simplify((l - r).subs({X: a, Y: b})) == 0 for l, r in sides):
            hits.append(i)
    if len(hits) != 1:
        raise Reject('key_not_unique')
    return stem, options, hits[0]


# ── states ───────────────────────────────────────────────────────────────────
def assign_state(computed: str | None, printed: str | None, judged: bool) -> tuple[str, str]:
    """(status, verificationSource). `judged`: the verifier has a topic for this item.

    `verified` needs the book's printed answer AND agreement; SymPy alone is
    `computed`. No family in the table has a printed answer today, so this is
    pinned by test rather than exercised by data.
    """
    if computed is None:
        return 'quarantined', 'none'
    if printed is None:
        return 'computed', 'sympy'
    if printed == computed:
        return 'verified', 'sympy+book'
    return ('quarantined', 'none') if judged else ('book-key', 'book')


def tier_for(number: int, first: int, last: int) -> str:
    third = (last - first + 1) / 3
    pos = number - first
    return 'easy' if pos < third else 'medium' if pos < 2 * third else 'hard'


# ── build ────────────────────────────────────────────────────────────────────
def row_kind(e: 'Entry', n: int) -> tuple[str, str, str]:
    """(kind, tier, tier source) of an item: a unit-test row's items are medium by default; a
    lesson's exercises take their tier from their place in the lesson's run."""
    if e.unit_test:
        return 'unit-test', 'medium', 'default'
    return 'exercise', tier_for(n, e.first, e.last), 'position'


def build_all() -> tuple[dict[str, list[dict]], list[dict], dict]:
    """(items by source, quarantined, the pairing facts `report.json` also carries)."""
    by_source: dict[str, list[dict]] = {}
    rejects: list[dict] = []
    open_items: dict[tuple[str, int], list[dict]] = {}     # unit_open records waiting for their printed answers
    derivative_items: dict[int, list[dict]] = {}           # s2 guide page -> derivative records it answers
    extrema_items: dict[int, list[dict]] = {}              # s2 guide page -> max/min records it answers
    # (s2 guide page, read its prose) -> word-problem records it answers
    applied_items: dict[tuple[int, bool], list[dict]] = {}
    sequence_items: dict[int, list[dict]] = {}             # s2 guide page -> sequence records it answers
    composition_items: dict[tuple[int, bool], list[dict]] = {}   # (s2 guide page, read its prose) -> records
    bare_ok: set[int] = set()                              # records whose row lets a bare number answer them
    labelled_items: dict[int, list[dict]] = {}             # s2 guide page -> records its `n) … = …` lines answer
    poly_line_items: dict[int, list[dict]] = {}            # s2 guide page -> records its bare polynomial lines answer
    inverse_items: dict[int, list[dict]] = {}              # s2 guide page -> inverse records it answers
    vector_items: dict[int, list[dict]] = {}               # s2 guide page -> lesson-7.1 records it answers
    dot_items: dict[int, list[dict]] = {}                  # s2 guide page -> lesson-7.3 records it answers
    row_notes: list[tuple[dict, str]] = []                  # a note a row carries itself (`params['note']`)
    rational_items: dict[tuple, list[dict]] = {}           # s2 guide pages -> lesson-5.2 records they answer
    for e in TABLE:
        lesson_id = curriculum_lesson_id(e.semester, e.unit, e.lesson)
        if lesson_id is None:
            raise SystemExit(f'table row {e.source} u{e.unit} l{e.lesson} has no curriculum lesson')
        if e.family in ('mcq_pair', 'unit_open', 'reading'):
            text = page_text(e.source, e.page)
            if e.family == 'reading' and 'choices' in e.params:
                blocks = split_choices(text, e.params['choices'])
            elif e.family == 'reading':
                blocks = split_readings(text, e.items)
            else:
                blocks = (split_questions if e.family == 'mcq_pair' else split_unit_open)(text)
            page, book_page = e.page, int(text.split('\n', 1)[0].strip())
        else:
            page = e.page or exercise_page(e.source, e.unit, e.lesson)
            blocks, book_page = split_items(page_text(e.source, page), e.first), page
        for n in e.items:
            base = {
                # A unit-test row of a book whose lessons are numbered in the same book (the
                # student book) takes a `t`: its item 15 is not the lesson's practice item 15.
                'id': f'bi-{e.source}-u{e.unit}l{e.lesson}-{"t" if e.unit_test else ""}{n}',
                'lessonId': lesson_id,
                'source': {'sourceId': e.source, 'page': page, 'bookPage': book_page, 'unit': e.unit, 'number': n},
            }
            try:
                # A figure row's question is a picture, not a text block: its data is checked
                # on the page by `require_on_page` instead (item 29's number has no marker).
                if e.family not in ('figure', 'applied', 'sequence', 'composition', 'classify', 'poly_ops', 'inverse', 'rational', 'vector') and n not in blocks:
                    raise Reject('item_not_found')
                if e.family not in ('figure', 'applied', 'sequence', 'composition', 'classify', 'poly_ops', 'inverse', 'rational', 'vector') and isinstance(blocks[n], Reject):
                    raise blocks[n]
                if e.family == 'mcq_pair':
                    stem, options, key = solve_mcq_pair(blocks[n])
                    computed, kind, tier, tier_source = options[key], 'unit-test-mcq', 'medium', 'default'
                    extra = {'options': options}
                elif e.family == 'reading':
                    reading = None
                    if e.source == SB2:   # never fall back to guide p.47's READINGS for another page
                        reading = SB2_READINGS.get((e.page, n))
                        if reading is None:
                            raise Reject('no_reading')
                    stem, options, key = solve_reading(n, blocks[n], e.params['check'], reading,
                                                       bool(e.params.get('defs_first')))
                    computed, kind, tier, tier_source = options[key], 'unit-test-mcq', 'medium', 'default'
                    extra = {'options': options}
                elif e.family == 'unit_open':
                    stem = normalise_stem(blocks[n], MAX_EXP[e.family])
                    computed = (solve_param_no_solution(stem, e.params['param']) if 'param' in e.params
                                else solve_system(stem, e.allow_none))
                    kind, tier, tier_source = 'unit-test', 'medium', 'default'
                    extra = {}
                elif e.family == 'figure':
                    require_on_page(page_text(e.source, page), e.params['on_page'])
                    stem = e.params['stem']
                    computed = solve_figure(e.params['curve'], e.visual, e.params)
                    kind, tier, tier_source = 'unit-test', 'medium', 'default'
                    extra = {'visual': e.visual}
                elif e.family in ('inverse', 'rational'):
                    require_on_page(page_text(e.source, page), e.params['on_page'])
                    stem = e.params['stem']
                    computed = (solve_inverse if e.family == 'inverse' else solve_rational)(stem, e.params)
                    kind, tier, tier_source = row_kind(e, n)
                    extra = {}
                elif e.family in ('classify', 'poly_ops'):
                    require_on_page(page_text(e.source, page), e.params['on_page'])
                    stem = e.params['stem']
                    computed = solve_classify(stem) if e.family == 'classify' else solve_poly_ops(stem, e.params)
                    kind, tier, tier_source = row_kind(e, n)
                    extra = {}
                elif e.family == 'composition':
                    require_on_page(page_text(e.source, page), e.params['on_page'])
                    stem = e.params['stem']
                    computed = solve_composition(stem, e.params)
                    kind, tier, tier_source = row_kind(e, n)
                    extra = {}
                elif e.family == 'sequence':
                    require_on_page(page_text(e.source, page), e.params['on_page'])
                    stem = e.params['stem']
                    computed = solve_sequence(stem, e.params)
                    kind, tier, tier_source = row_kind(e, n)
                    extra = {}
                elif e.family == 'vector':
                    require_on_page(page_text(e.source, page), e.params['on_page'])
                    for other, frags in e.params.get('also_on', ()):   # a problem the exercise sends back to its lesson page
                        require_on_page(page_text(e.source, other), frags)
                    stem = e.params['stem']
                    computed = solve_vector(stem, e.params)
                    kind, tier, tier_source = row_kind(e, n)
                    extra = {}
                elif e.family == 'applied':
                    require_on_page(page_text(e.source, page), e.params['on_page'])
                    stem = e.params['stem']
                    computed = solve_applied(stem, e.params)
                    kind, tier, tier_source = row_kind(e, n)
                    extra = {}
                else:
                    lead = lead_math(blocks[n])
                    stem = normalise_stem(join_continued(lead) if e.params.get('join') else lead, MAX_EXP[e.family])
                    computed = {
                        'system': lambda: solve_system(stem),
                        'derivative': lambda: solve_derivative(stem),
                        'derivative_at': lambda: solve_derivative_at(stem, e.params['point']),
                        'extrema': lambda: solve_extrema(stem),
                    }[e.family]()
                    kind, tier, tier_source = row_kind(e, n)
                    extra = {}
                status, how = assign_state(computed, None, False)
                record = {
                    **base, 'kind': kind, 'instruction': e.instruction_ar, 'stem': stem, **extra,
                    'printedAnswer': None, 'computedAnswer': computed, 'check': None,
                    'tier': tier, 'tierSource': tier_source, 'status': status, 'verificationSource': how,
                }
                by_source.setdefault(e.source, []).append(record)
                if e.family == 'unit_open':
                    open_items.setdefault((e.source, e.page), []).append(record)
                if e.family == 'vector' and e.params.get('note'):
                    row_notes.append((record, e.params['note']))
                if e.answers is not None and e.family == 'applied' and e.params.get('pair') == 'derivative':
                    derivative_items.setdefault(e.answers, []).append(record)   # an f'(x) key: the derivative reader
                elif e.answers is not None and e.family == 'vector':
                    (dot_items if e.params.get('pair') == 'dot' else vector_items).setdefault(
                        e.answers, []).append(record)
                elif e.answers is not None and e.family == 'inverse':
                    inverse_items.setdefault(e.answers, []).append(record)
                elif e.answers is not None and e.family == 'rational':
                    rational_items.setdefault((e.answers, *e.params.get('more_answers', ())), []).append(record)
                elif e.answers is not None and e.family == 'poly_ops':
                    (poly_line_items if e.params.get('pair') == 'line' else labelled_items).setdefault(
                        e.answers, []).append(record)
                elif e.answers is not None and e.family == 'composition':
                    composition_items.setdefault((e.answers, bool(e.params.get('prose'))), []).append(record)
                    if e.params.get('bare'):
                        bare_ok.add(id(record))
                elif e.answers is not None and e.family == 'sequence':
                    sequence_items.setdefault(e.answers, []).append(record)
                elif e.answers is not None and e.family == 'applied':
                    applied_items.setdefault((e.answers, bool(e.params.get('prose'))), []).append(record)
                elif e.answers is not None:
                    {'derivative': derivative_items}.get(
                        e.family, extrema_items).setdefault(e.answers, []).append(record)
            except Reject as r:
                rejects.append({**base, 'family': e.family, 'reason': str(r)})
            except Exception as ex:  # noqa: BLE001 - any parse/solve failure quarantines; nothing is guessed
                rejects.append({**base, 'family': e.family, 'reason': f'{type(ex).__name__}: {ex}'[:120]})
    unmatched: list[str] = []
    notes: dict[str, str] = {}
    for pages, records in rational_items.items():
        pair_rational(records, [l for pg in pages for l in page_text(G2, pg).split('\n')])
        for rec in records:
            if rec['status'] == 'computed':
                notes[rec['id']] = f'no readable entries on guide p.{"-".join(map(str, pages))} hold every part of the computed answer'
    for page, records in vector_items.items():
        pair_vector(records, page_text(G2, page).split('\n'))
        for rec in records:
            if rec['status'] == 'computed' and vector_key(rec['computedAnswer']) is None:
                notes[rec['id']] = f'guide p.{page} prints this answer only bare (no name, no pair), which is never an entry'
            elif rec['status'] == 'computed':
                notes[rec['id']] = f'no entry on guide p.{page} names or pairs the computed answer'
    for page, records in dot_items.items():
        pair_dot(records, page_text(G2, page).split('\n'))
        for rec in records:
            if rec['status'] == 'computed' and dot_key(rec['computedAnswer']) is None:
                notes[rec['id']] = f'guide p.{page} prints this answer only bare (no name, no pair), which is never an entry'
            elif rec['status'] == 'computed':
                notes[rec['id']] = f'no entry on guide p.{page} names or works out the computed answer'
    for rec, text in row_notes:
        if rec['status'] == 'computed':
            notes[rec['id']] = text
    for page, records in inverse_items.items():
        pair_inverse(records, page_text(G2, page).split('\n'))
        for rec in records:
            if rec['status'] == 'computed':
                notes[rec['id']] = f'no readable entry on guide p.{page} equals the computed answer'
    for page, records in labelled_items.items():
        pair_labelled_rules(records, page_text(G2, page).split('\n'))
        for rec in records:
            if rec['status'] == 'computed':
                notes[rec['id']] = f'no line labelled {rec["source"]["number"]}) on guide p.{page} holds the computed polynomial'
    for page, records in poly_line_items.items():
        pair_poly_lines(records, page_text(G2, page).split('\n'))
        for rec in records:
            if rec['status'] == 'computed':
                notes[rec['id']] = f'no single whole line on guide p.{page} holds the computed polynomial'
    for (page, prose), records in composition_items.items():
        pair_composition(records, page_text(G2, page).split('\n'), bare_ok, prose)
        for rec in records:
            if rec['status'] == 'computed':
                notes[rec['id']] = f'no printed entries on guide p.{page} hold every part of the computed answer'
    for page, records in sequence_items.items():
        pair_sequence(records, page_text(G2, page).split('\n'))
        for rec in records:
            if rec['status'] == 'computed' and sequence_key(rec['computedAnswer']) is None:
                notes[rec['id']] = f'guide p.{page} prints a term or a count only as a bare number, which is never an entry'
            elif rec['status'] == 'computed':
                notes[rec['id']] = f'no list, labelled list or T(n) on guide p.{page} equals the computed answer'
    for (page, prose), records in applied_items.items():
        pair_applied(records, page_text(G2, page).split('\n'), prose)
        for rec in records:
            if rec['status'] == 'computed':
                notes[rec['id']] = f'no printed entries on guide p.{page} hold every part of the computed answer'
    for page, records in extrema_items.items():
        pair_extrema(records, printed_extrema(page_text(G2, page)))
        for rec in records:
            if rec['status'] == 'computed':
                notes[rec['id']] = f'its line on guide p.{page} does not hold exactly the computed answer'
    for page, records in derivative_items.items():
        pair_derivatives(records, printed_derivatives(page_text(G2, page)))
        for rec in records:
            if rec['status'] == 'computed':
                notes[rec['id']] = f'no printed answer on guide p.{page} has this name and value'
    for (source, page), records in open_items.items():
        try:
            entries, _ignored = printed_entries(page_text(source, page))
        except Reject as r:
            entries = []
            for rec in records:
                notes[rec['id']] = f'{r}: no printed answer could be read from the page'
        left = pair_printed(records, entries)
        unmatched += left
        for rec in records:
            if rec['status'] == 'computed' and rec['id'] not in notes:
                notes[rec['id']] = ('the guide prints answers on this page and none equals the computed '
                                    'answer; see unmatchedPrinted' if entries else 'no printed answer found')
    return by_source, rejects, {'unmatchedPrinted': unmatched, 'notes': dict(sorted(notes.items()))}


def build() -> tuple[dict[str, list[dict]], list[dict]]:
    by_source, rejects, _extras = build_all()
    return by_source, rejects


def _order(rec: dict) -> tuple:
    s = rec['source']
    return (s['sourceId'], s['unit'], rec['lessonId'], s['number'])


def main() -> int:
    by_source, rejects, extras = build_all()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    counts: dict[str, int] = {}
    for source, items in by_source.items():
        items.sort(key=_order)
        (OUT_DIR / f'{source}.json').write_text(
            json.dumps({'sourceId': source, 'items': items}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        for r in items:
            counts[r['status']] = counts.get(r['status'], 0) + 1
    counts['quarantined'] = counts.get('quarantined', 0) + len(rejects)
    rejects.sort(key=_order)
    (OUT_DIR / 'report.json').write_text(
        json.dumps({'counts': counts, **extras, 'quarantined': rejects}, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(counts))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
