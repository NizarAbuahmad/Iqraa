#!/usr/bin/env python3
"""Grade 10 maths exercise-book questions read from the PAGE IMAGES.

Run:  python3 scripts/read_book_items.py

`extract_book_items.py` reads the text layer, which flattens exponents and
fractions and drops figures, so whole lessons had no book question. These rows
were typed from the rendered pages of the exercise books (the PDFs are not in the
repo). A row holds only what the page asks; every answer is calculated here from
the same numbers, so the status is `computed`: nothing has checked the reading
against a printed key. Items that need the page's figure are not included, except
where words fix the figure completely.
"""
from __future__ import annotations

import json
import math
import re
from pathlib import Path

from sympy import (Poly, Rational, Symbol, acos, asin, atan, atan2, cos, deg, factor_list, pi, sin, solve,
                   sqrt, sympify, tan)

OUT = Path(__file__).resolve().parents[1] / 'lib/curriculum/src/data/book-items/g10-math-read.json'
x, y, t = Symbol('x', real=True), Symbol('y', real=True), Symbol('t', real=True)
S1, S2 = 'math-s1-exercise-book', 'math-s2-exercise-book'
QUADRANTS = ('الربع الأول', 'الربع الثاني', 'الربع الثالث', 'الربع الرابع')
NO_SOLUTION = 'لا يوجد حل'

# Items worded almost like an earlier one of the same lesson (`stemSimilarity` > 0.85 in the API):
# a paper may not hold both, so they are left out. (lesson, number)
NEAR_DUPLICATES = {
    ('u2_l1', 3), ('u3_l1', 6), ('u3_l1', 7), ('u3_l1', 8), ('u3_l2', 8), ('u3_l2', 20), ('u3_l2', 21), ('u3_l2', 22), ('u3_l2', 27),
    ('u3_l2', 28), ('u3_l2', 30), ('u3_l3', 3), ('u3_l4', 4), ('u3_l4', 5), ('u3_l4', 10), ('u3_l4', 23), ('u4_l2', 10),
    ('u8_l4', 2), ('u8_l4', 5), ('u8_l5', 10),
}

# Not questions by their ending, but their line only restated (or, u1_l5 18, gave away) the sentence.
SENTENCE_ONLY = {('u1_l5', 18), ('u8_l4', 1), ('u8_l5', 11)} | {('u2_l1', k) for k in (1, 2, 3, 4, 5, 6, 8)} | {
    ('u2_l2', k) for k in range(1, 8)}

ITEMS: list[dict] = []


def add(lesson: str, source: str, page: int, unit: int, number: int, instruction: str, stem: str, answer: str,
        visual: dict | None = None) -> None:
    if (lesson, number) in NEAR_DUPLICATES:
        return
    # A word problem already states its numbers: no line under it repeating them.
    # «العلاقة الآتية» announces a formula the sentence does not hold, so that line stays.
    if (instruction.endswith('؟') and 'العلاقة الآتية' not in instruction) or (lesson, number) in SENTENCE_ONLY:
        stem = ''
    ITEMS.append({
        'id': f'book-math-g10-{source[5:7]}-read-u{unit}p{page}-{number}',
        'lessonId': f'kbl-math-{source[5:7]}-nccd-{lesson}',
        # the exercise books' PDF page and printed page are the same number
        'source': {'sourceId': source, 'page': page, 'bookPage': page, 'unit': unit, 'number': number},
        'kind': 'exercise', 'instruction': instruction, 'stem': stem, 'printedAnswer': None,
        'computedAnswer': answer, 'check': None, 'tier': 'medium', 'tierSource': 'default',
        'status': 'computed', 'verificationSource': 'sympy',
        **({'visual': visual} if visual else {}),
    })


def n(value, places: int = 1) -> str:
    """A number as a key prints it: whole when whole, else rounded."""
    r = round(float(value), places)
    return str(int(r)) if r == int(r) else str(r)


def exact(v) -> str:
    text = re.sub(r'sqrt\((\d+)\)', r'√\1', str(v))
    text = re.sub(r'(\d+)\*\*\(1/5\)', r'⁵√\1', text).replace('*', '')
    assert '(1/' not in text and 'sqrt' not in text, text
    return text


def parse(s: str):
    return sympify(s.replace('^', '**'), locals={'x': x, 'y': y, 't': t}, rational=True)


# ── unit 1, lesson 1: special equations (p.10) ──────────────────────────────
def equations() -> None:
    rows = {
        1: ('24x^3 + 18x^2 = 0', '24*x**3+18*x**2'), 2: ('x^3 - 2x^2 - 24x = 0', 'x**3-2*x**2-24*x'),
        3: ('3x^5 = 192x^3', '3*x**5-192*x**3'), 4: ('2x^3 - 20x^2 + 5x - 50 = 0', '2*x**3-20*x**2+5*x-50'),
        5: ('x^3 - 5x^2 + 6x = 30', 'x**3-5*x**2+6*x-30'), 6: ('16x^3 + 32x^2 - x - 2 = 0', '16*x**3+32*x**2-x-2'),
        7: ('x^3 + 512 = 0', 'x**3+512'), 8: ('3x^9 - 192x^6 = 0', '3*x**9-192*x**6'),
        9: ('3x + 1 = x^2 + 3x^3', '3*x**3+x**2-3*x-1'), 10: ('2x^5 + 2x^4 - 144x^3 = 0', '2*x**5+2*x**4-144*x**3'),
        11: ('x^4 - 3x^2 - 28 = 0', 'x**4-3*x**2-28'), 12: ('16x^4 - 81 = 0', '16*x**4-81'),
        13: ('4x^12 - 32x^7 + 48x^2 = 0', '4*x**12-32*x**7+48*x**2'), 14: ('4x^3 - 7x^2 - 16x + 28 = 0', '4*x**3-7*x**2-16*x+28'),
        15: ('4x^4 - 25 = 0', '4*x**4-25'),
    }
    for number, (stem, expr) in rows.items():
        roots: set = set()
        for factor, _ in factor_list(parse(expr))[1]:
            roots |= set(solve(factor, x))
        answer = ', '.join(f'x = {exact(r)}' for r in sorted(roots, key=float)) if roots else NO_SOLUTION
        add('u1_l5', S1, 10, 1, number, 'أحل المعادلة الآتية', stem, answer)
    side = [r for r in solve(x * (x - 1) * (x + 4) - 12, x) if r.is_real and r > 1]
    (a,) = side
    add('u1_l5', S1, 10, 1, 18,
        'حوض أسماك على شكل متوازي مستطيلات أبعاده x و x - 1 و x + 4 بالديسيمتر، وحجمه 12 dm³. أجد أبعاده',
        'x(x - 1)(x + 4) = 12', f'{n(a)} dm, {n(a - 1)} dm, {n(a + 4)} dm')


# ── unit 2, lesson 4: equation of a circle (p.22) ───────────────────────────
def standard(h, k, r2) -> str:
    side = lambda v, c: f'{v}^2' if c == 0 else f'({v} {"-" if c > 0 else "+"} {abs(c)})^2'
    return f'{side("x", h)} + {side("y", k)} = {r2}'


def circles() -> None:
    write = 'أكتب بالصورة القياسية معادلة الدائرة'
    for number, h, k, r in ((1, 2, -4, 6), (2, -3, -1, 4)):
        add('u2_l4', S1, 22, 2, number, f'{write} المعطى مركزها ونصف قطرها', f'({h}, {k}), r = {r}', standard(h, k, r * r))
    for number, (h, k), (a, b) in ((3, (2, 0), (5, 10)), (4, (7, 3), (3, -1))):
        add('u2_l4', S1, 22, 2, number, f'{write} التي مركزها C وتمر بالنقطة P',
            f'C({h}, {k}), P({a}, {b})', standard(h, k, (a - h) ** 2 + (b - k) ** 2))
    for number, names, (a, b), (c, d) in ((5, ('A', 'B'), (11, -4), (5, 6)), (6, ('S', 'T'), (4, 12), (6, -8))):
        h, k = Rational(a + c, 2), Rational(b + d, 2)
        add('u2_l4', S1, 22, 2, number, f'{write} التي تمثل النقطتان الآتيتان نهايتي قطر فيها',
            f'{names[0]}({a}, {b}), {names[1]}({c}, {d})', standard(h, k, (a - h) ** 2 + (b - k) ** 2))
    find = 'أجد إحداثيي المركز وطول نصف القطر للدائرة الآتية'
    for number, stem, expr in (
            (7, '(x + 6)^2 + (y - 3)^2 = 169', '(x+6)**2+(y-3)**2-169'),
            (8, '3x^2 + 3y^2 + 12x - 36y - 72 = 0', '3*x**2+3*y**2+12*x-36*y-72'),
            (9, 'x^2 + (y - 7)^2 = 225', 'x**2+(y-7)**2-225'),
            (10, '2x^2 + 2y^2 - 20x - 16y + 10 = 0', '2*x**2+2*y**2-20*x-16*y+10')):
        p = Poly(parse(expr), x, y)
        lead = p.coeff_monomial(x**2)
        d, e, f = (p.coeff_monomial(m) / lead for m in (x, y, 1))
        h, k = -d / 2, -e / 2
        add('u2_l4', S1, 22, 2, number, find, stem, f'({h}, {k}), r = {exact(sqrt(h**2 + k**2 - f))}')
    length = sqrt((8 + 5) ** 2 + (7 - 3) ** 2 - 41)
    add('u2_l4', S1, 22, 2, 11, 'أجد طول المماس المرسوم من النقطة T للدائرة المعطاة معادلتها',
        'T(8, 7), (x + 5)^2 + (y - 3)^2 = 41', exact(length))
    pts = ((-5, -2), (7, -8), (3, -16))
    h, k = Symbol('h'), Symbol('k')
    dist = [(a - h) ** 2 + (b - k) ** 2 for a, b in pts]
    s = solve([dist[0] - dist[1], dist[0] - dist[2]], [h, k])
    add('u2_l4', S1, 22, 2, 12,
        'تمثل النقاط A و B و C مواقع 3 أبراج اتصالات. أجد موقع البرج الرابع الذي يبعد المسافة نفسها عن الأبراج الثلاثة، ثم أكتب معادلة الدائرة التي تقع عليها',
        'A(-5, -2), B(7, -8), C(3, -16)', f'({s[h]}, {s[k]})\n{standard(s[h], s[k], dist[0].subs(s))}')


# ── unit 3: trigonometry ────────────────────────────────────────────────────
def quadrant(angle: int) -> str:
    return QUADRANTS[angle // 90]


def ratios_from_point() -> None:
    for number, px, py in ((9, Rational(0), Rational(-1)), (10, Rational(1), Rational(0)),
                           (11, Rational(8, 17), Rational(-15, 17)), (12, Rational(-60, 61), Rational(-11, 61))):
        assert px**2 + py**2 == 1
        tangent = f'tan θ = {py / px}' if px else 'tan θ غير معرف'
        add('u3_l1', S1, 30, 3, number, 'أجد النسب المثلثية الأساسية للزاوية θ التي يقطع ضلع انتهائها دائرة الوحدة في النقطة',
            f'P({px}, {py})', f'sin θ = {py}, cos θ = {px}\n{tangent}')
    for number, stem, s, c in (
            (17, 'cos θ = -1/12, 90° < θ < 180°', sqrt(143) / 12, Rational(-1, 12)),
            (18, 'tan θ = -2, -1 < sin θ < 0', -2 * sqrt(5) / 5, sqrt(5) / 5),
            (19, 'sin θ = 0.6, tan θ < 0', Rational(3, 5), Rational(-4, 5)),
            (20, 'cos θ = 0.45, 270° < θ < 360°', -sqrt(1 - Rational(9, 20) ** 2), Rational(9, 20))):
        assert (s**2 + c**2 - 1).simplify() == 0
        keys = {17: ('sin', 'tan'), 18: ('sin', 'cos'), 19: ('cos', 'tan'), 20: ('sin', 'tan')}[number]
        values = {'sin': s, 'cos': c, 'tan': (s / c).simplify()}
        add('u3_l1', S1, 30, 3, number, 'أجد النسبتين المثلثيتين الأساسيتين الباقيتين', stem,
            ', '.join(f'{k} θ = {n(values[k], 3)}' for k in keys))
    for number, angle in ((5, 245), (6, 275), (7, 130), (8, 26)):
        add('u3_l1', S1, 30, 3, number, 'أحدد الربع الذي يقع فيه ضلع انتهاء الزاوية الآتية إذا رسمت في الوضع القياسي',
            f'{angle}°', quadrant(angle))


def reference(a: int) -> int:
    return a if a < 90 else 180 - a if a < 180 else a - 180 if a < 270 else 360 - a


def one_turn() -> None:
    page = lambda number, instruction, stem, answer: add('u3_l2', S1, 31, 3, number, instruction, stem, answer)
    for number, a in ((1, 117), (2, 250), (3, 215), (4, 300)):
        page(number, 'أجد الزاوية المرجعية للزاوية الآتية', f'{a}°', f'{reference(a)}°')
    for number, f, a in ((5, sin, 170), (6, tan, 230), (7, cos, 250), (8, tan, 310)):
        page(number, 'أجد قيمة ما يأتي باستعمال الآلة الحاسبة وأقرب إجابتي إلى أقرب ثلاث منازل عشرية',
             f'{f.__name__} {a}°', n(f(a * pi / 180), 3))
    for number, f, a in ((9, cos, 135), (10, sin, 240), (11, tan, 315), (12, sin, 210)):
        page(number, 'أجد القيمة الدقيقة لما يأتي من دون استعمال الآلة الحاسبة', f'{f.__name__} {a}°', exact(f(a * pi / 180)))
    r = lambda f, a: f(a * pi / 180)
    for number, stem, value in (
            (13, 'sin 40° + sin 130° + sin 220° + sin 310°', sum(r(sin, a) for a in (40, 130, 220, 310))),
            (14, 'sin 60° - sin 120° + sin 180° - sin 240° + sin 300° - sin 360°',
             r(sin, 60) - r(sin, 120) + r(sin, 180) - r(sin, 240) + r(sin, 300) - r(sin, 360))):
        page(number, 'أجد قيمة ما يأتي', stem, n(float(value), 3))
    for number, a in ((15, 80), (16, 146), (17, 215), (18, 306)):
        other = (180 - a) % 360
        page(number, 'أجد زاوية أخرى بين 0° و 360° لها نسبة الجيب نفسها للزاوية', f'{a}°', f'{other}°')
    for number, a in ((19, 10), (20, 125), (21, 208), (22, 311)):
        page(number, 'أجد زاوية أخرى بين 0° و 360° لها نسبة جيب التمام نفسها للزاوية', f'{a}°', f'{360 - a}°')
    for number, stem, f, v in (
            (23, 'sin θ = 0.75', sin, Rational(3, 4)), (24, 'cos θ = 0.65', cos, Rational(13, 20)),
            (25, 'tan θ = -1', tan, -1), (26, 'sin θ = -0.87', sin, Rational(-87, 100)),
            (27, 'sin θ = 0.812', sin, Rational(812, 1000)), (28, 'tan θ = -2/3', tan, Rational(-2, 3)),
            (29, 'cos θ = -0.25', cos, Rational(-1, 4)), (30, 'tan θ = 5', tan, 5)):
        page(number, 'أجد قيمة θ (أو قيمها) حيث 0° ≤ θ ≤ 360° مقرباً إجابتي إلى أقرب عشر درجة', stem,
             ', '.join(f'θ = {n(a)}°' for a in angles(f, v)))
    page(31, 'يعطى ارتفاع راكب دولاب مدينة الألعاب h بالأمتار بعد x دقيقة من بدء الدوران بالعلاقة الآتية. أجد ارتفاعه بعد 7.5 دقائق',
         'h = 14.5 - 12.5 cos(36x)', f'h = {n(14.5 - 12.5 * float(r(cos, 270)))} m')
    page(32, 'يقدر عدد ساعات النهار y في إحدى المدن حسب رقم اليوم d من السنة بالعلاقة الآتية. ما عدد ساعات النهار في اليوم رقم 213؟',
         'y = 3 sin(d - 81) + 12', f'y ≈ {n(3 * float(r(sin, 213 - 81)) + 12, 2)}')


def angles(f, value) -> list[float]:
    """Every angle in [0°, 360°] with f(angle) = value."""
    if f is sin:
        if abs(value) > 1:
            return []
        a = float(deg(asin(value)))
        found = [a, 180 - a]
    elif f is cos:
        if abs(value) > 1:
            return []
        a = float(deg(acos(value)))
        found = [a, -a]
    else:
        a = float(deg(atan(value)))
        found = [a, a + 180]
    out = {round(v % 360, 6) for v in found}
    if 0.0 in out:
        out.add(360.0)
    return sorted(out)


def graphs() -> None:
    for number, f, lo, hi in ((1, 'sin', 90, 180), (2, 'cos', 0, 180), (3, 'tan', 0, 180)):
        fn = {'sin': sin, 'cos': cos, 'tan': tan}[f]
        cuts = [lo] + [c for c in (90, 180, 270) if lo < c < hi] + [hi]
        lines = []
        for a, b in zip(cuts, cuts[1:]):
            sign = float(fn(Rational(a + b, 2) * pi / 180))
            lines.append(f'{f} x {">" if sign > 0 else "<"} 0: {a}° < x < {b}°')
        add('u3_l3', S1, 32, 3, number,
            'أرسم منحنى الاقتران في الفترة المعطاة محدداً الفترة التي يكون فيها موجباً والفترة التي يكون فيها سالباً',
            f'y = {f} x, {lo}° ≤ x ≤ {hi}°', '\n'.join(lines))


def trig_equations() -> None:
    """Each factor of the equation is a polynomial in one of sin, cos, tan."""
    s, c, T = Symbol('s'), Symbol('c'), Symbol('T')
    funcs = {s: sin, c: cos, T: tan}
    rows = {
        1: ('sin x = 1/3', s - Rational(1, 3)), 2: ('tan x = √3', T - sqrt(3)), 3: ('cos x = -√3/3', c + sqrt(3) / 3),
        4: ('cos x = -1/2', c + Rational(1, 2)), 5: ('tan x = -1/√3', T + 1 / sqrt(3)), 6: ('2 sin x + 3 = 1', 2 * s + 2),
        7: ('√2 cos x + 1 = 2', sqrt(2) * c - 1), 8: ('√3 tan x + 4 = 1', sqrt(3) * T + 3),
        9: ('3 tan x + 2 = 7 - 2 tan x', 5 * T - 5), 10: ('5 - 3 sin x = sin x + 1', 4 - 4 * s),
        11: ('2(3 sin x + 1) + 2 = 4 sin x + 5', 2 * s - 1), 12: ('3(2 - cos x) + 4 = 5 cos x + 2', 8 - 8 * c),
        15: ('4 sin x cos x + 3 sin x = 0', s * (4 * c + 3)), 16: ('2 cos x sin x = cos x', c * (2 * s - 1)),
        17: ('4 sin^2 x = 1', 4 * s**2 - 1), 18: ('tan^2 x - 9 = 0', T**2 - 9),
        19: ('2 cos^2 x - 3 cos x + 1 = 0', 2 * c**2 - 3 * c + 1), 20: ('3 sin^2 x + 5 sin x + 2 = 0', 3 * s**2 + 5 * s + 2),
        21: ('2 tan^2 θ - 5 tan θ - 3 = 0', 2 * T**2 - 5 * T - 3), 22: ('6 sin^2 x + 7 sin x - 3 = 0', 6 * s**2 + 7 * s - 3),
        23: ('9 cos^2 x - 9 cos x + 2 = 0', 9 * c**2 - 9 * c + 2), 24: ('tan^2 θ + 4 tan θ - 12 = 0', T**2 + 4 * T - 12),
    }
    ask = 'أحل المعادلة المثلثية الآتية في الفترة [0°, 360°] مقرباً إجابتي إلى أقرب عشر درجة'
    for number, (stem, expr) in rows.items():
        found: set[float] = set()
        for factor in expr.as_ordered_factors() if expr.is_Mul else [expr]:
            if not factor.free_symbols:
                continue
            (symbol,) = factor.free_symbols
            for root in solve(factor, symbol):
                found |= set(angles(funcs[symbol], root))
        name = 'θ' if 'θ' in stem else 'x'
        add('u3_l4', S1, 33, 3, number, ask, stem, ', '.join(f'{name} = {n(a)}°' for a in sorted(found)))
    # a multiple of x in a restricted open interval
    for number, stem, f, value, k, top in (
            (13, '3 + 2 cos(3x) = 1, 0° < x < 120°', cos, -1, 3, 120),
            (14, '5 + 2 tan(4x) = 7, 0° < x < 90°', tan, 1, 4, 90)):
        found = sorted({a / k for a in angles(f, value) if 0 < a / k < top})
        add('u3_l4', S1, 33, 3, number, ask.replace(' في الفترة [0°, 360°]', ' في الفترة المعطاة'), stem,
            ', '.join(f'x = {n(a)}°' for a in found))
    add('u3_l4', S1, 33, 3, 25,
        'يرتكز سلم طوله 5 m على أرض أفقية وحائط رأسي، ويبعد أسفله 1.5 m عن الحائط. ما ارتفاع رأسه عن الأرض؟ وما قياس الزاوية التي يصنعها مع الأرض؟',
        'L = 5 m, d = 1.5 m', f'h ≈ {n(sqrt(25 - Rational(9, 4)), 2)} m, θ ≈ {n(deg(acos(Rational(3, 10))))}°')
    add('u3_l4', S1, 33, 3, 26,
        'رصد سامر قمة سارية علم ارتفاعها 12 m من نقطة على الأرض تبعد 30 m عن قاعدتها. إذا كان طول سامر 1.75 m، فما قياس الزاوية التي ينظر بها إلى القمة؟',
        'H = 12 m, d = 30 m, h = 1.75 m', f'θ ≈ {n(deg(atan(Rational(1025, 3000))))}°')


# ── unit 4: applications of triangles ───────────────────────────────────────
def bearing(east, north) -> str:
    return f'{round(float(deg(atan2(east, north))) % 360):03d}°'


def bearings() -> None:
    page = lambda number, instruction, stem, answer: add('u4_l1', S1, 39, 4, number, instruction, stem, answer)
    for number, a, b, given in ((3, 'A', 'B', 154), (4, 'P', 'Q', 235)):
        page(number, f'إذا كان اتجاه النقطة {a} من النقطة {b} هو {given:03d}°، فما اتجاه النقطة {b} من النقطة {a}؟',
             f'{given:03d}°', f'{(given + 180) % 360:03d}°')
    rad = lambda d: d * pi / 180
    for number, who, first, d1, d2 in ((7, 'أقلعت طائرة من المطار', 50, 16, 37), (8, 'أبحرت سفينة من الميناء P', 120, 40, 100)):
        turned = first - 90
        east = d1 * sin(rad(first)) + d2 * sin(rad(turned))
        north = d1 * cos(rad(first)) + d2 * cos(rad(turned))
        page(number, f'{who} في اتجاه {first:03d}°، وبعد أن قطعت مسافة {d1} km دارت بزاوية 90° يساراً وقطعت مسافة {d2} km. ما اتجاهها الآن من نقطة الانطلاق؟',
             f'{first:03d}°, d1 = {d1} km, d2 = {d2} km', bearing(east, north))


def law_of_sines(known: dict) -> list[dict]:
    """Every triangle with the given sides and angles (two for the ambiguous case)."""
    rad = lambda d: float(d) * 3.141592653589793 / 180
    import math
    sides = {k: v for k, v in known.items() if k.islower()}
    angs = {k: v for k, v in known.items() if k.isupper()}
    if len(angs) == 2:
        (third,) = set('ABC') - set(angs)
        angs[third] = 180 - sum(angs.values())
        (side,) = sides
        ratio = sides[side] / math.sin(rad(angs[side.upper()]))
        return [{**angs, **{k: ratio * math.sin(rad(angs[k.upper()])) for k in 'abc'}}]
    (A,) = angs
    other = next(k for k in sides if k.upper() != A)
    ratio = sides[A.lower()] / math.sin(rad(angs[A]))
    value = sides[other] / ratio
    if value > 1:
        return []
    first = math.degrees(math.asin(value))
    out = []
    for angle in (first, 180 - first):
        rest = 180 - angs[A] - angle
        if rest > 1e-9:
            (third,) = set('ABC') - {A, other.upper()}
            full = {A: angs[A], other.upper(): angle, third: rest}
            out.append({**full, **{k: ratio * math.sin(rad(full[k.upper()])) for k in 'abc'}})
    return out


def missing(known: dict, triangle: dict) -> str:
    return ', '.join(f'{k} ≈ {n(triangle[k])}{"°" if k.isupper() else ""}' for k in 'ABCabc' if k not in known)


def given(known: dict) -> str:
    return ', '.join(f'{k} = {v}{"°" if k.isupper() else ""}' for k, v in known.items())


def sines() -> None:
    for number, known in ((5, {'a': 3, 'b': 2, 'A': 50}), (6, {'A': 40, 'B': 20, 'a': 2}), (7, {'a': 2, 'c': 1, 'A': 120}),
                          (8, {'A': 70, 'B': 60, 'c': 4}), (9, {'b': 4, 'c': 6, 'B': 20}), (10, {'A': 40, 'B': 40, 'c': 2})):
        add('u4_l2', S1, 40, 4, number, 'أجد القياسات المجهولة في المثلث ABC', given(known),
            '\n'.join(missing(known, tri) for tri in law_of_sines(known)))
    import math
    d = math.radians
    # kite: two observers on opposite sides of the point under it
    height = 900 / (1 / math.tan(d(35)) + 1 / math.tan(d(40)))
    add('u4_l2', S1, 40, 4, 11,
        'رصدت زينة وهناء طائرة ورقية فوق الخط الواصل بينهما. زاوية الارتفاع من موقع زينة 35° ومن موقع هناء 40°، والمسافة بينهما 900 m. ما ارتفاع الطائرة؟',
        '35°, 40°, d = 900 m', f'h ≈ {n(height)} m')
    plane = 7 / (1 / math.tan(d(44)) + 1 / math.tan(d(37)))
    add('u4_l2', S1, 40, 4, 12,
        'رصد طيار القاربين A و B عندما مرت طائرته فوق الخط الواصل بينهما. زاوية انخفاض الأول 44° والثاني 37°، والمسافة بينهما 7 km. ما ارتفاع الطائرة عن سطح البحر؟',
        '44°, 37°, AB = 7 km', f'h ≈ {n(plane, 2)} km')


def cosines() -> None:
    import math
    d, ac = math.radians, lambda v: math.degrees(math.acos(v))
    third = lambda p, q, angle: math.sqrt(p * p + q * q - 2 * p * q * math.cos(d(angle)))
    for number, known in ((10, {'a': 3, 'b': 4, 'C': 40}), (11, {'a': 2, 'c': 1, 'B': 10}), (12, {'b': 1, 'c': 3, 'A': 80}),
                          (13, {'a': 4, 'b': 5, 'c': 3}), (14, {'a': 5, 'b': 8, 'c': 9}), (15, {'a': 9, 'b': 7, 'c': 10})):
        full = dict(known)
        angle = next((k for k in full if k.isupper()), None)
        if angle:
            full[angle.lower()] = third(*(full[k] for k in full if k.islower()), full[angle])
        a, b, c = full['a'], full['b'], full['c']
        full.setdefault('A', ac((b * b + c * c - a * a) / (2 * b * c)))
        full.setdefault('B', ac((a * a + c * c - b * b) / (2 * a * c)))
        full.setdefault('C', ac((a * a + b * b - c * c) / (2 * a * b)))
        add('u4_l3', S1, 41, 4, number, 'أجد القياسات المجهولة في المثلث ABC', given(known), missing(known, full))
    add('u4_l3', S1, 41, 4, 16,
        'انطلق قاربان من الرصيف نفسه في وقت واحد: الأول باتجاه 060° وسرعة 7 km/h، والثاني باتجاه 123° وسرعة 29 km/h. ما المسافة بينهما بعد ساعتين؟',
        '060°, 7 km/h, 123°, 29 km/h, t = 2 h', f'd ≈ {n(third(14, 58, 63))} km')
    add('u4_l3', S1, 41, 4, 17,
        'أبحرت السفينتان X و Y من الميناء نفسه عند التاسعة صباحاً: X باتجاه 075° وسرعة 20 km/h، و Y باتجاه 130° وسرعة 25 km/h. ما المسافة بينهما عند الحادية عشرة صباحاً؟',
        '075°, 20 km/h, 130°, 25 km/h', f'd ≈ {n(third(40, 50, 55))} km')


def areas() -> None:
    import math
    d = math.radians
    page = lambda number, instruction, stem, answer: add('u4_l4', S1, 42, 4, number, instruction, stem, answer)
    find = 'أجد مساحة المثلث الآتي'
    sas = lambda p, q, a: p * q * math.sin(d(a)) / 2
    page(1, find, 'AB = 8 cm, AC = 11 cm, m∠CAB = 67°', f'≈ {n(sas(8, 11, 67))} cm^2')
    page(2, find, 'PQ = 30 cm, PR = 22 cm, m∠QPR = 120°', f'≈ {n(sas(30, 22, 120))} cm^2')
    for number, stem, a, b, c in ((3, 'XY = 12 cm, XZ = 15 cm, YZ = 10 cm', 12, 15, 10),
                                  (4, 'LM = 25 cm, LN = 14 cm, MN = 18 cm', 25, 14, 18)):
        s = (a + b + c) / 2
        page(number, find, stem, f'≈ {n(math.sqrt(s * (s - a) * (s - b) * (s - c)))} cm^2')
    page(5, 'مساحة المثلث ABC تساوي 84 cm^2. أجد طول AC', 'BC = 15 cm, m∠BCA = 120°',
         f'AC ≈ {n(2 * 84 / (15 * math.sin(d(120))))} cm')
    page(6, 'مساحة المثلث DEF تساوي 100 cm^2. أجد طول EF', 'DE = 14 cm, m∠DEF = 64°',
         f'EF ≈ {n(2 * 100 / (14 * math.sin(d(64))))} cm')
    # 7: angle R = 75, angle Q = 60, side PQ (opposite R)
    qr = 12 * math.sin(d(180 - 135)) / math.sin(d(75))
    page(7, find + ' PQR', 'm∠QRP = 75°, m∠PQR = 60°, PQ = 12 cm', f'≈ {n(sas(12, qr, 60))} cm^2')
    # 8: angle E = 63, angle F = 45, side EF between them
    eg = 46 * math.sin(d(45)) / math.sin(d(180 - 108))
    page(8, find + ' EFG', 'm∠GEF = 63°, m∠EFG = 45°, EF = 46 cm', f'≈ {n(sas(46, eg, 63))} cm^2')


def three_dimensions() -> None:
    import math
    west, south = 25 / math.tan(math.radians(31)), 25 / math.tan(math.radians(17))
    add('u4_l5', S1, 43, 4, 5,
        'رصد رجلان على الأرض من قمة برج رأسي ارتفاعه 25 m: زاوية انخفاض الأول الواقف غرب البرج 31°، والثاني الواقف جنوبه 17°. ما المسافة بين الرجلين؟',
        'h = 25 m, 31°, 17°', f'd ≈ {n(math.hypot(west, south))} m')


# ── unit 8: probability ─────────────────────────────────────────────────────
def probability() -> None:
    A = {v for v in range(1, 11) if v > 4}
    B = {v for v in range(1, 11) if v % 3 == 0}
    less = set(range(1, 11)) - A
    low = 'في تجربة اختيار عدد عشوائياً من الأعداد من 1 إلى 10، أجد احتمال اختيار عدد أقل من 4'
    less = {v for v in range(1, 11) if v < 4}
    for number, joined, event in ((1, 'ويقبل', less & B), (2, 'أو يقبل', less | B)):
        add('u8_l4', S2, 50, 8, number, f'{low} {joined} القسمة على 3', f'1, 2, 3, ..., 10', str(Rational(len(event), 10)))
    pa, pb, neither = Rational(1, 2), Rational(3, 5), Rational(3, 10)
    both = pa + pb - (1 - neither)
    given_ = "P(A) = 0.5, P(B) = 0.6, P(A' ∩ B') = 0.3"
    for number, name, value in ((4, 'P(A ∩ B)', both), (5, "P(A ∩ B')", pa - both), (6, "P(B ∪ A')", pb + (1 - pa) - (pb - both))):
        add('u8_l4', S2, 50, 8, number, f'إذا كان A و B حادثين في تجربة عشوائية، أجد {name}', given_, n(value, 3))
    pa, pb, union = Rational(1, 2), Rational(7, 10), Rational(4, 5)
    both = pa + pb - union
    stem = 'P(A) = 0.5, P(B) = 0.7, P(A ∪ B) = 0.8'
    for number, name, value in ((8, 'P(A ∩ B)', both), (9, 'P(B | A)', both / pa), (10, 'P(A | B)', both / pb)):
        add('u8_l5', S2, 51, 8, number, f'أجد {name}', stem, str(value))
    rolls = [(a, b) for a in range(1, 7) for b in range(1, 7) if 5 in (a, b)]
    add('u8_l5', S2, 51, 8, 11,
        'ألقي حجر نرد منتظم مرتين متتاليتين، وجمع الرقمان الظاهران. أجد احتمال أن يكون المجموع 8 إذا ظهر الرقم 5 مرة واحدة على الأقل',
        'P(a + b = 8 | 5)', str(Rational(sum(a + b == 8 for a, b in rolls), len(rolls))))


# ── unit 2, lessons 1-2: chords, tangents, arcs and sectors (pp.19-20) ─────
# The page's figure is put in words only where the words fix it completely. Left out: lesson 1 item 7,
# lesson 2 items 8-9 (the figure or the sentence reads two ways). Lesson 3's are figure questions, redrawn.
# Since 2027-01-02 the tangent items (lesson 1: 4-6) and the sector items (lesson 2: 1-7) carry a drawing too, to scale
# from the numbers the question gives. Lesson 1 items 1-2 (perpendiculars from the centre) and 8, and lesson 4, have none yet.
def cm(value) -> str:
    return f'{n(value, 2)} cm'


def tangent_figure(centre: str, outside: str, radius, distance) -> dict:
    """Two tangents from `outside` to a circle of centre `centre`, to scale: the tangent points sit where the
    tangent length and the distance to the centre put them (cos of half the angle at the centre is r / d)."""
    half = round(math.degrees(math.acos(float(radius) / float(distance))))
    assert abs(1 / math.cos(math.radians(half)) - float(distance) / float(radius)) < 0.05, (half, radius, distance)
    return circle_figure(
        {'A': half, 'B': 360 - half}, f'{outside}A {outside}B {centre}A {centre}B {centre}{outside}',
        [('A', centre, outside, 90)], center=centre,
        outside=[{'label': outside, 'meet': [['A'], ['B']]}])


def circle_properties() -> None:
    chords = 'N مركز دائرة، وJK وLM وتران فيها طول كل منهما 24 cm، وNP وNQ العمودان من N عليهما، وNP = 9 cm. '
    add('u2_l1', S1, 19, 2, 1, chords + 'أجد طول NQ', '', 'NQ = 9 cm')
    add('u2_l1', S1, 19, 2, 2, chords + 'أجد طول نصف قطر الدائرة', '', f'r = {cm(sqrt(12**2 + 9**2))}')
    first = 'SA وSB مماسان من النقطة S لدائرة مركزها Q وطول نصف قطرها 10 cm، وSB = 3x + 12، وSA = 7x - 4. '
    root = solve((3 * x + 12) - (7 * x - 4), x)[0]
    far = sqrt((3 * root + 12)**2 + 10**2)
    add('u2_l1', S1, 19, 2, 3, first + 'أجد قيمة x', '', f'x = {root}', tangent_figure('Q', 'S', 10, far))
    add('u2_l1', S1, 19, 2, 4, first + 'أجد طول QS', '', f'QS = {cm(far)}', tangent_figure('Q', 'S', 10, far))
    second = 'MA وMB مماسان من النقطة M لدائرة مركزها N، وMA = 5x - 25، وMB = 2x + 8، وMN = 34 cm. '
    root = solve((5 * x - 25) - (2 * x + 8), x)[0]
    radius = sqrt(34**2 - (2 * root + 8)**2)
    add('u2_l1', S1, 19, 2, 5, second + 'أجد قيمة x', '', f'x = {root}', tangent_figure('N', 'M', radius, 34))
    add('u2_l1', S1, 19, 2, 6, second + 'أجد طول نصف قطر الدائرة', '', f'r = {cm(radius)}', tangent_figure('N', 'M', radius, 34))
    half, rise, r = 120, 45, Symbol('r')
    radius = solve(half**2 + (r - rise)**2 - r**2, r)[0]
    add('u2_l1', S1, 19, 2, 8,
        'نافذة على شكل مستطيل طوله 240 cm، يعلوه قوس من دائرة، وارتفاع منتصف القوس عن منتصف الضلع العلوي للمستطيل 45 cm. '
        'أجد طول نصف قطر الدائرة التي كان القوس جزءاً منها', '', f'r = {cm(radius)}')


def sector_figure(theta, asked: bool = False) -> dict:
    """The sector's two radii and its angle at the centre: the printed measure, or «؟» when the angle is the question
    (then it is drawn at the keyed value, printed nowhere)."""
    return circle_figure({'A': 20, 'B': 20 + round(float(theta))}, 'OA OB',
                         [('O', 'A', 'B', '?' if asked else int(theta))], centre=True)


def sectors() -> None:
    def pair(theta, radius) -> str:
        arc, area = Rational(theta, 180) * radius, Rational(theta, 360) * radius**2
        return (f'l = {exact(arc)}π ≈ {n(arc * pi, 2)} cm\n'
                f'A = {n(area, 3)}π ≈ {n(area * pi, 2)} cm^2')

    both = 'أجد طول القوس ومساحة القطاع إذا كان قياس زاوية القطاع'
    add('u2_l2', S1, 20, 2, 1, f'{both} 120°، وطول نصف قطر الدائرة 21 cm', '', pair(120, 21), sector_figure(120))
    add('u2_l2', S1, 20, 2, 2, f'{both} 135°، وطول قطر الدائرة 14 cm', '', pair(135, 7), sector_figure(135))
    add('u2_l2', S1, 20, 2, 3, 'إذا كانت مساحة قطاع دائري 35 cm^2، وكان قياس زاوية القطاع 72°، فما طول نصف قطر الدائرة؟',
        '', f'r ≈ {cm(sqrt(35 * 360 / (72 * pi)))}', sector_figure(72))
    add('u2_l2', S1, 20, 2, 4, 'إذا كانت مساحة قطاع دائري 60 cm^2، وكان قياس زاوية القطاع 45°، فما طول قطر الدائرة؟',
        '', f'd ≈ {cm(2 * sqrt(60 * 360 / (45 * pi)))}', sector_figure(45))
    for number, radius, gap in ((5, 20, 115), (6, 14, 80)):
        add('u2_l2', S1, 20, 2, number,
            f'أجد محيط القطاع الدائري الأكبر AOB في دائرة مركزها O وطول نصف قطرها {radius} cm، حيث قياس الزاوية AOB الصغرى {gap}°',
            '', f'P ≈ {cm(2 * radius + Rational(360 - gap, 360) * 2 * pi * radius)}', sector_figure(gap))
    add('u2_l2', S1, 20, 2, 7, 'قطاع دائري طول نصف قطره 15 cm ومساحته 200 cm^2. ما قياس زاويته θ؟', '',
        f'θ ≈ {n(200 * 360 / (pi * 15**2), 2)}°', sector_figure(200 * 360 / (pi * 15**2), asked=True))


# ── unit 2, lesson 3: angles in a circle (p.21). Every item is a figure, redrawn to scale (`lib/figure`, kind
# `circle`): the printed measures fix the drawing, and the stem says them in words too. Points are on whole degrees.
def circle_figure(points: dict, segments: str, angles: list, **more) -> dict:
    """`segments` is «AB AC …»; an angle is (at, from, to, measure) with a number printed or a letter asked."""
    return {
        'kind': 'circle', **({'center': 'O'} if more.pop('centre', False) else {}),
        'points': [{'label': k, 'deg': v} for k, v in points.items()], **more,
        'segments': [list(pair) for pair in segments.split()],
        'angles': [{'at': a, 'from': f, 'to': t, ('given' if isinstance(m, int) else 'unknown'): m}
                   for a, f, t, m in angles],
    }


def keyed(**values) -> str:
    return '\n'.join(f'{name} = {value}°' for name, value in values.items())


def inscribed_angles() -> None:
    def item(number: int, sentence: str, answer: str, figure: dict) -> None:
        add('u2_l3', S1, 21, 2, number, sentence, '', answer, figure)

    # 1: OCB is equilateral, so the angle at B is 60°; the angle in the semicircle at C is 90°.
    item(1, 'في الشكل، O مركز الدائرة وAB قطر فيها، وOC = CB = OB. ما قيمة x؟', keyed(x=90 - 60),
         circle_figure({'A': 200, 'B': 20, 'C': 80}, 'AB AC CB OC', [('A', 'C', 'B', 'x')], centre=True,
                       ticks=[['O', 'C'], ['C', 'B'], ['O', 'B']]))
    # 2: an isosceles triangle on a diameter.
    item(2, 'المثلث ABC مرسوم داخل دائرة، ضلعه AB قطر فيها، وضلعاه AC وCB متساويان. أجد قيمة x', keyed(x=(180 - 90) // 2),
         circle_figure({'A': 163, 'B': 343, 'C': 73}, 'AB AC CB', [('A', 'C', 'B', 'x')], centre=True,
                       ticks=[['A', 'C'], ['C', 'B']]))
    # 3: B lies across the chord AC from O, so the central angle is 360° − 2∠ABC.
    central = 360 - 2 * (180 - 44 - 23)
    item(3, 'A وB وC على دائرة مركزها O، وقياس BAC يساوي 44° وقياس BCA يساوي 23°. أجد قيمتي x وy من الشكل',
         keyed(x=central, y=(180 - central) // 2),
         circle_figure({'A': 157, 'B': 111, 'C': 23}, 'AB BC AC OA OC',
                       [('A', 'B', 'C', 44), ('C', 'B', 'A', 23), ('O', 'A', 'C', 'x'), ('A', 'O', 'C', 'y')], centre=True))
    # 4: ABCD is cyclic, so ∠DCE = ∠DAB; AE and BE close at E.
    dab, bac, adb, dce = 78, 59, 51, 78
    y = dab - bac
    abc = 180 - bac - adb
    item(4, 'الرباعي ABCD دائري، ويلتقي امتدادا AD وBC في E، وقياسات BAC وADB وDCE على الترتيب 59° و51° و78°. أجد x وy',
         keyed(x=180 - dce - abc, y=y),
         circle_figure({'A': 93, 'B': 195, 'C': 313, 'D': 351}, 'AB AE AC BD BE CD',
                       [('A', 'B', 'C', bac), ('D', 'A', 'B', adb), ('C', 'D', 'E', dce), ('E', 'A', 'B', 'x'),
                        ('B', 'D', 'C', 'y')], outside=[{'label': 'E', 'meet': [['A', 'D'], ['B', 'C']]}]))
    # 5
    bae, dbc, acd = 76, 14, 38
    abc = acd + dbc
    item(5, 'في الشكل رباعي دائري ABCD، وE نقطة تقاطع AD مع BC. إذا كان BAD = 76° وDBC = 14° وACD = 38°، فما x وما y؟',
         keyed(x=180 - bae - acd, y=abc),
         circle_figure({'A': 70, 'B': 202, 'C': 326, 'D': 354}, 'AB AE AC BD BE CD',
                       [('A', 'B', 'E', bae), ('B', 'D', 'C', dbc), ('C', 'A', 'D', acd), ('D', 'A', 'B', 'x'),
                        ('D', 'C', 'E', 'y')], outside=[{'label': 'E', 'meet': [['A', 'D'], ['B', 'C']]}]))
    # 6
    item(6, 'AB قطر في دائرة مركزها O، والنقطتان C وD على الدائرة في جهتين مختلفتين منه، حيث AC = CB وBAD = 42°. أجد x وy',
         keyed(x=90 - 42, y=(180 - 90) // 2),
         circle_figure({'A': 180, 'B': 0, 'C': 90, 'D': 276}, 'AB AC CB AD DB',
                       [('A', 'B', 'D', 42), ('B', 'A', 'D', 'x'), ('B', 'A', 'C', 'y')], centre=True,
                       ticks=[['A', 'C'], ['C', 'B']]))
    # 7: the angle between a tangent and a chord equals the angle in the other segment.
    base = 75
    item(7, 'للدائرة مماس عند الرأس A للمثلث ABC المرسوم داخلها، وAB = AC، وقياس ABC يساوي 75°. أجد a وb وc وd',
         keyed(a=base, b=base, c=base, d=180 - 2 * base),
         circle_figure({'A': 90, 'B': 240, 'C': 300}, 'AB AC BC',
                       [('B', 'A', 'C', base), ('C', 'A', 'B', 'a'), ('A', 'A-', 'C', 'b'), ('A', 'A+', 'B', 'c'),
                        ('A', 'B', 'C', 'd')], tangents=['A'], ticks=[['A', 'B'], ['A', 'C']]))
    # 8: tangents from P are equal, so the base angles of PAC are (180° − 106°) / 2.
    half = (180 - 106) // 2
    item(8, 'AB قطر في الدائرة، وPA وPC مماسان لها من النقطة P، وقياس APC يساوي 106°. أجد قيمتي a وb',
         keyed(a=half, b=half),
         circle_figure({'A': 265, 'B': 85, 'C': 339}, 'AB BC AC AP CP',
                       [('P', 'A', 'C', 106), ('C', 'A', 'P', 'a'), ('B', 'A', 'C', 'b')],
                       outside=[{'label': 'P', 'meet': [['A'], ['C']]}]))
    # 9 and 10: the angle at the centre is twice the angle at B; D is opposite B.
    item(9, 'تقع A وB وC وD على دائرة مركزها O، وقياس ABC يساوي 75° وقياس DAC يساوي 31°. أجد قياس OCA وقياس DCA',
         keyed(OCA=(180 - 2 * 75) // 2, DCA=180 - (180 - 75) - 31),
         circle_figure({'A': 270, 'B': 4, 'C': 120, 'D': 182}, 'CB BA CA CD DA OC OA',
                       [('B', 'A', 'C', 75), ('A', 'D', 'C', 31)], centre=True))
    centre_angle = 180 - 2 * 18
    item(10, 'إذا كانت A وB وC وD على دائرة مركزها O، وكان OCA = 18° وCAB = 31°، فما قياس OAC وقياس BCA؟',
         keyed(OAC=18, BCA=180 - (360 - centre_angle) // 2 - 31),
         circle_figure({'A': 275, 'B': 357, 'C': 59, 'D': 170}, 'CD DA CA CB BA OC OA',
                       [('C', 'O', 'A', 18), ('A', 'C', 'B', 31)], centre=True))


# ── unit 8, lessons 1-3: statistics (pp.47-49). Items that need a drawn or printed graph are left out ──
def interpolate(edges: list[int], freqs: list[int], position) -> float:
    """The value at a cumulative position, on straight lines between the class ends."""
    total = 0
    for low, high, f in zip(edges, edges[1:], freqs):
        if total + f >= position:
            return low + (position - total) / f * (high - low)
        total += f
    raise ValueError(position)


def median_iqr(edges: list[int], freqs: list[int]) -> tuple[float, float]:
    total = sum(freqs)
    q1, q2, q3 = (interpolate(edges, freqs, Rational(k * total, 4)) for k in (1, 2, 3))
    return q2, q3 - q1


def grouped(mids: list, freqs: list[int]) -> tuple:
    mean = Rational(sum(m * f for m, f in zip(mids, freqs)), sum(freqs))
    return mean, sum(f * (m - mean)**2 for m, f in zip(mids, freqs)) / sum(freqs)


def statistics() -> None:
    heights = [123, 125, 127, 128, 129, 129, 133, 135, 137, 140, 143, 145]
    masses = [41, 48, 47.5, 52, 49.5, 55, 55, 55.5, 61, 65.5, 60, 68]
    hm, mm = sum(heights) / 12, sum(masses) / 12
    assert sum((h - hm) * (m - mm) for h, m in zip(heights, masses)) > 0
    add('u8_l1', S2, 47, 8, 4, 'يبين الجدول كتل 12 طالبة وأطوالهن. أرسم شكل الانتشار، واصفاً الارتباط بين الكتلة والطول',
        f'h (cm): {", ".join(map(str, heights))}\nm (kg): {", ".join(map(str, masses))}', 'ارتباط موجب')

    edges = list(range(0, 500, 50))
    freqs = [6, 9, 15, 25, 31, 37, 32, 17, 5]
    news = 'نشر موقع إخباري 177 خبراً في أحد الأيام، ورُصد عدد الأشخاص x الذين قرؤوا كل خبر، والتكرار f هو عدد الأخبار. '
    classes = ', '.join(f'{a}-{b}' for a, b in zip(edges, edges[1:]))
    table = f'x: {classes}\nf: {", ".join(map(str, freqs))}'
    running = [sum(freqs[:i + 1]) for i in range(len(freqs))]
    add('u8_l2', S2, 48, 8, 4, news + 'أكمل جدول التكرار التراكمي', table,
        f'x: < {", < ".join(map(str, edges[1:]))}\nf: {", ".join(map(str, running))}')
    med, iqr = median_iqr(edges, freqs)
    add('u8_l2', S2, 48, 8, 6, news + 'أقدّر وسيط البيانات والمدى الربيعي', table,
        f'Median ≈ {n(med)}\nIQR ≈ {n(iqr)}')
    below = freqs[0] + Rational(60 - 50, 50) * freqs[1]
    add('u8_l2', S2, 48, 8, 7, news + 'إذا حذف القائمون على الموقع الأخبار التي قرأها أقل من 60 شخصاً، فأقدّر عدد الأخبار المحذوفة',
        table, f'≈ {n(below, 0)}')
    edges = [0, 4, 8, 12, 16, 20]
    groups = {'A': [5, 9, 23, 28, 17], 'B': [6, 10, 19, 25, 22]}
    keys = []
    for name, f in groups.items():
        med, iqr = median_iqr(edges, f)
        keys.append(f'{name}: Median ≈ {n(med)}, IQR ≈ {n(iqr)}')
    add('u8_l2', S2, 48, 8, 9,
        'خضعت مجموعتان A للفتيان وB للفتيات لاختبار حساب ذهني، وx عدد الإجابات الصحيحة. أقدّر وسيط البيانات والمدى الربيعي لكل منهما',
        'x: 0-4, 4-8, 8-12, 12-16, 16-20\n' + '\n'.join(f'{g}: {", ".join(map(str, f))}' for g, f in groups.items()),
        '\n'.join(keys))

    mean, variance = grouped([27, 32, 37, 42, 47, 52, 57], [2, 4, 7, 10, 8, 6, 3])
    add('u8_l3', S2, 49, 8, 2,
        'يبين الجدول توزيعاً تكرارياً لأطوال t (cm) لبعض النباتات على مدار أسبوع في تجربة زراعية. أقدّر الوسط الحسابي والتباين',
        't: 25-29, 30-34, 35-39, 40-44, 45-49, 50-54, 55-59\nf: 2, 4, 7, 10, 8, 6, 3',
        f'μ = {n(mean, 2)}\nσ^2 = {n(variance, 2)}')
    mids = [Rational(a + b, 2) for a, b in zip(range(0, 25, 5), range(5, 30, 5))]
    mean, variance = grouped(mids, [4, 9, 20, 7, 5])
    wait = 'يبين الجدول توزيع مدة الانتظار t (min) لعدد من مراجعي دائرة حكومية. '
    table = 't: 0-5, 5-10, 10-15, 15-20, 20-25\nf: 4, 9, 20, 7, 5'
    add('u8_l3', S2, 49, 8, 3, wait + 'أقدّر الوسط الحسابي', table, f'μ = {n(mean, 2)}')
    add('u8_l3', S2, 49, 8, 4, wait + 'أقدّر التباين والانحراف المعياري', table,
        f'σ^2 ≈ {n(variance, 2)}\nσ ≈ {n(sqrt(variance), 2)}')


def build() -> dict:
    ITEMS.clear()
    for part in (equations, circles, ratios_from_point, one_turn, graphs, trig_equations, bearings, sines, cosines,
                 areas, three_dimensions, circle_properties, sectors, inscribed_angles,
                 probability, statistics):
        part()
    return {'items': ITEMS}


if __name__ == '__main__':
    OUT.write_text(json.dumps(build(), ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(ITEMS), 'items')
