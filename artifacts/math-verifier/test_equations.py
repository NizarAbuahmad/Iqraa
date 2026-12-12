"""
Equation-verification regression tests.

Run:  PYTHONIOENCODING=utf-8 python -X utf8 test_equations.py

These pin the behaviour that decides whether the classroom screen may claim
"تم التحقق من الإجابة رياضيًا". Every case uses the answer formatting the
question bank actually produces — Arabic "أو", ±, √, and non-x variables —
because a parse failure on real data would silently downgrade a correct
answer to the unverified label.
"""
from __future__ import annotations

import sys

from verify_core import (
    UnsafeExpressionError,
    assert_safe_expr_text,
    parse_solution_set,
    relate_answer_key,
    solve_equation,
    verify_item,
)

# (topic, question, answer, expected_verified, label)
CASES: list[tuple[str, str, str, bool, str]] = [
    # ── linear ──
    ("equation_linear", "2x + 5 = 17", "x = 6", True, "linear"),
    ("equation_linear", "2x + 5 = 17", "x = 5", False, "linear wrong"),
    ("equation_linear", "3x - 4 = 11", "x = 5", True, "linear negative term"),
    ("equation_linear", "x/2 = 9", "x = 18", True, "linear division"),
    # ── quadratic ──
    ("equation_quadratic", "x^2 - 5x + 6 = 0", "x = 2 أو x = 3", True, "two roots, Arabic 'or'"),
    ("equation_quadratic", "x^2 - 5x + 6 = 0", "x = 3 أو x = 2", True, "root order irrelevant"),
    ("equation_quadratic", "x^2 - 5x + 6 = 0", "x = 2", False, "missing a root"),
    ("equation_quadratic", "x^2 = 49", "x = ±7", True, "plus-minus"),
    ("equation_quadratic", "x^2 = 49", "x = 7 فقط", False, "positive root only"),
    ("equation_quadratic", "x^2 - 4x + 1 = 0", "x = 2 ± √3", True, "surd roots"),
    ("equation_quadratic", "x^2 - 4x + 1 = 0", "x = 2 ± √5", False, "wrong surd"),
    ("equation_quadratic", "x^2 - 9 = 0", "x = ±3", True, "plus-minus simple"),
    # ── exponential (variable is not x) ──
    ("equation_exponential", "2^n = 16", "n = 4", True, "exponential"),
    ("equation_exponential", "2^n = 16", "n = 8", False, "exponential wrong"),
    # ── exponentials whose real root sits beside a complex branch ──
    # SymPy solves over C, so 4^x = 64 returns [3, (log(8) + I*pi)/log(2)].
    # Set comparison used to fail on size alone and the correct key lost its
    # badge. Matching the real subset is enough; a wrong root still is not.
    ("equation_exponential", "4^x = 64", "x = 3", True, "real root beside complex branch"),
    ("equation_exponential", "9^x = 27", "x = 3/2", True, "fractional real root"),
    ("equation_exponential", "4^x = 64", "x = 4", False, "wrong root not rescued"),
    ("equation_exponential", "4^x = 64", "x = 2", False, "wrong root not rescued (2)"),
    # ── typographic notation in a derivative key ──
    ("derivative_polynomial", "x^3-4x", "3x² − 4", True, "superscript and typographic minus"),
    ("derivative_polynomial", "x^3-4x", "3x² − 5", False, "typography does not excuse a wrong key"),
    # ── fail closed ──
    ("equation_linear", "2x + y = 7", "x = 2 ، y = 3", False, "system refused"),
    ("equation_linear", "2x + 5 = 17", "ست", False, "prose answer refused"),
    # ── derivative evaluated at a point ──
    # The payload carries the point after '@'. Asking for the derivative
    # itself and asking for its value at a point are different questions, and
    # the second used to be scored against the answer to the first.
    ("derivative_at_point", "x^4@2", "32", True, "value at a point"),
    ("derivative_at_point", "x^4@2", "4x^3", False, "the derivative, not its value"),
    ("derivative_at_point", "3x^2 - 5x@1", "1", True, "point evaluation, several terms"),
    ("derivative_at_point", "x^3@-2", "12", True, "negative point"),
    ("derivative_at_point", "x^4", "32", False, "no point in the payload"),
    # ── circles ──
    # Two unknowns, so solve_equation refuses the equation outright — but the
    # centre and the radius are both exactly computable from it.
    ("circle_center", "(x-4)^2+(y+1)^2=9", "(4, -1)", True, "centre, standard form"),
    ("circle_center", "(x-4)^2+(y+1)^2=9", "(-4, 1)", False, "centre, signs flipped"),
    ("circle_center", "x^2+y^2=25", "(0, 0)", True, "centre at the origin"),
    ("circle_center", "x^2+y^2-6x+4y-12=0", "(3, -2)", True, "centre, general form"),
    ("circle_center", "(x-4)^2+(y+1)^2=9", "صحيح", False, "verdict is not a point"),
    ("circle_center", "(x-4)^2+(y+1)^2=9", "4", False, "one coordinate is not a point"),
    ("circle_radius", "(x-5)^2+(y-1)^2=81", "9", True, "radius, standard form"),
    ("circle_radius", "(x-5)^2+(y-1)^2=81", "81", False, "r² mistaken for r"),
    ("circle_radius", "x^2+y^2-6x+4y-12=0", "5", True, "radius, general form"),
    ("circle_radius", "x^2+y^2=10", "sqrt(10)", True, "irrational radius"),
    ("circle_radius", "4x^2+9y^2=36", "3", False, "an ellipse is not a circle"),
    ("circle_radius", "(x-1)^2+(y-5)^2=0", "0", False, "a point is not a circle"),
    ("circle_radius", "x^2+y^2+4=0", "2", False, "no real circle"),
    # ── superscripts beyond ² and ³ ──
    ("derivative_polynomial", "x^4", "4x³", True, "superscript in the key"),
    ("derivative_polynomial", "x^5", "5x⁴", True, "⁴ in the key parses"),
]


# (topic, question, answer, expected_relation, label)
#
# These pin the promise that lets generation DROP a question: only 'distinct'
# is evidence against a key. Anything the verifier cannot decide or cannot
# parse must surface as 'indeterminate'/'error'/'unsupported_topic', because
# the caller deletes a teacher's question on 'distinct' alone.
KEY_CASES: list[tuple[str, str, str, str, str]] = [
    # ── a list of one equation's solutions, written with a comma ──
    # A model writes "x = 1, 3" far more often than "x = 1 or x = 3". It used to
    # come back 'error: multi-variable answer' and the key was never verified.
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "x = 1, 3", "equivalent", "comma list, labelled"),
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "x = 3, 1", "equivalent", "comma list, order is free"),
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "1, 3", "equivalent", "comma list, bare values"),
    # The Arabic comma is Arabic script, so the Arabic gate refuses the answer
    # before it is parsed: «answer_not_latin» means "cannot judge", never "wrong".
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "x = 1 ، 3", "error", "Arabic comma is refused by the Arabic gate"),
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "x = 1, x = 3", "equivalent", "comma list, repeated label"),
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "x = 1, 3 or 3", "distinct", "comma list mixed with 'or' still compared"),
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "x = 1, 4", "distinct", "comma list with a wrong value"),
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "x = 1", "distinct", "comma list missing a root"),
    ("equation_quadratic", "x^2 - 5x + 6 = 2x - 3", "x = (7 + sqrt(13))/2, (7 - sqrt(13))/2", "equivalent", "comma list of surds"),
    # …and everything that is NOT clearly a list of one equation's solutions
    # stays refused rather than guessed at.
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "x = 1, y = 3", "error", "two variables is a system"),
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "(1, 3)", "error", "a point is not a solution list"),
    ("equation_quadratic", "x^2 - 4x + 3 = 0", "x = 1,3", "error", "no space after the comma is ambiguous"),
    ("equation_linear", "x + 1 = 1001", "x = 1,000", "error", "a thousands separator is not a list"),
    ("equation_linear", "2x = 5", "x = 2,5", "error", "a decimal comma is not a list"),
    # ── the key is right, in several spellings a model actually writes ──
    ("derivative_polynomial", "x**3 - 4x", "3x^2 - 4", "equivalent", "derivative key, caret form"),
    ("derivative_polynomial", "x**3 - 4x", "3*x**2 - 4", "equivalent", "derivative key, python form"),
    ("derivative_polynomial", "x**3 - 4x", "-4 + 3x^2", "equivalent", "derivative key, reordered"),
    ("derivative_polynomial", "x**4", "4x³", "equivalent", "derivative key, superscript"),
    ("derivative_polynomial", "x**2", "x + x", "equivalent", "2x written as x + x"),
    ("derivative_at_point", "x^4@2", "32", "equivalent", "derivative at a point"),
    ("equation_quadratic", "x^2 = 49", "x = ±7", "equivalent", "quadratic solution set"),
    ("circle_center", "(x-4)^2 + (y+1)^2 = 9", "(4, -1)", "equivalent", "circle centre"),
    # ── the key is wrong: the only verdict that may drop a question ──
    ("derivative_polynomial", "x**3 - 4x", "3x^2 + 4", "distinct", "sign-flipped derivative key"),
    ("derivative_at_point", "x^4@2", "16", "distinct", "wrong value at the point"),
    ("equation_quadratic", "x^2 = 49", "x = 7", "distinct", "half a solution set"),
    ("circle_center", "(x-4)^2 + (y+1)^2 = 9", "(4, 1)", "distinct", "sign-flipped centre"),
    # ── not decidable: must never read as a wrong key ──
    ("derivative_polynomial", "x**2", "!!not an expression!!", "error", "unparseable key"),
    ("derivative_polynomial", "((((", "2x", "error", "unparseable question"),
    ("equation_quadratic", "x^2 = 49", "الإجابة سبعة", "error", "prose key, not a set"),
    ("derivative_polynomial", "x**2", "الإجابة اثنان", "error", "prose key on a derivative"),
    ("circle_center", "(x-4)^2 + (y+1)^2 = 9", "المركز أربعة", "error", "prose key on a centre"),
    # Arabic that a real solution set legitimately carries must still verify:
    # the gate rejects prose, not the language.
    ("equation_quadratic", "x^2 - 5x + 6 = 0", "x = 2 أو x = 3", "equivalent", "set spelled with أو"),
    ("equation_linear", "2x + 5 = 13", "x = 4 فقط", "equivalent", "set spelled with فقط"),
    ("trigonometry_identity", "sin(x)", "cos(x)", "unsupported_topic", "topic with no solver"),
    # ── `evaluate`: a closed expression, compared to the number the lesson shows.
    # Every wrong key below is one the 2026-11-01 review of 50 generated lesson
    # explanations actually found (5 cm for 10/√3, a mean of 4.8 for 5.2, a Q2 of
    # 20 for 20.9); a pass here means the check would have caught it.
    ("evaluate", "10*sin(30°)/sin(60°)", "5.77", "equivalent", "law of sines, rounded to 2 dp"),
    ("evaluate", "10*sin(30°)/sin(60°)", "5.7735", "equivalent", "law of sines, 4 dp"),
    ("evaluate", "10*sin(30 deg)/sin(60 deg)", "5.8", "equivalent", "law of sines, rounded to 1 dp"),
    ("evaluate", "10*sin(30°)/sin(60°)", "5.7", "equivalent", "a truncated value is still that value"),
    ("evaluate", "10*sin(30°)/sin(60°)", "6", "equivalent", "rounded to a whole number"),
    ("evaluate", "10*sin(30°)/sin(60°)", "5", "distinct", "5 cm was keyed for 5.77 cm"),
    ("evaluate", "10*sin(30°)/sin(60°)", "5.2", "distinct", "wrong at the first decimal"),
    ("evaluate", "10*sin(30°)/sin(60°)", "10*sqrt(3)/3", "equivalent", "exact surd form"),
    ("evaluate", "10*sin(30°)/sin(60°)", "10*sqrt(3)/2", "distinct", "wrong surd"),
    ("evaluate", "(1*1 + 4*4 + 5*7)/10", "5.2", "equivalent", "grouped mean"),
    ("evaluate", "(1*1 + 4*4 + 5*7)/10", "4.8", "distinct", "the grouped mean keyed as 4.8"),
    ("evaluate", "19.5 + (10 - 8)/7*5", "20.9", "equivalent", "ogive median, 1 dp"),
    ("evaluate", "19.5 + (10 - 8)/7*5", "20", "distinct", "the median keyed as the class limit"),
    ("evaluate", "2*86", "172", "equivalent", "an integer key"),
    ("evaluate", "10/3", "3.33", "equivalent", "repeating decimal"),
    ("evaluate", "10/3", "3.34", "distinct", "off in the last place by rounding the wrong way"),
    ("evaluate", "-7/2", "-3.5", "equivalent", "negative"),
    ("evaluate", "1/2*12*7*sin(45°)", "21*sqrt(2)", "equivalent", "triangle area, exact"),
    ("evaluate", "1/2*12*7*sin(45°)", "29.7", "equivalent", "triangle area, 1 dp"),
    ("evaluate", "x + 1", "2", "error", "an unknown is not a value to compare"),
    ("evaluate", "(1*1", "3", "error", "unparseable question"),
    ("evaluate", "10/3", "الإجابة ثلاثة", "error", "prose key"),
    ("evaluate", "10/3", "3.3 cm", "error", "a unit left on the key is not judged"),
    # ── `system_solutions`: simultaneous equations in x and y, solutions as points.
    ("system_solutions", "y = x^2 + 6x; y = -x^2 + 24x", "(0, 0), (9, 135)", "equivalent", "two parabolas"),
    ("system_solutions", "y = x^2 + 6x; y = -x^2 + 24x", "(9, 135), (0, 0)", "equivalent", "order does not matter"),
    ("system_solutions", "y = x^2 + 6x; y = -x^2 + 24x", "(0, 0) و (9, 135)", "equivalent", "Arabic 'and' between points"),
    ("system_solutions", "y = x^2 + 6x; y = -x^2 + 24x", "(0, 0), (9, 63)", "distinct", "(9, 63) was keyed for (9, 135)"),
    ("system_solutions", "y = x^2 + 6x; y = -x^2 + 24x", "(0, 0)", "distinct", "a missing solution"),
    ("system_solutions", "y = x - 1; y = x^2 - 3x + 1", "(2 + sqrt(2), 1 + sqrt(2)), (2 - sqrt(2), 1 - sqrt(2))", "equivalent", "surd solutions"),
    ("system_solutions", "y = x - 1; y = x^2 - 3x + 1", "(1, 0), (3, 2)", "distinct", "points that satisfy neither equation"),
    ("system_solutions", "x + y = 5; x - y = 1", "(3, 2)", "equivalent", "a linear system"),
    ("system_solutions", "y = x^2; y = x^2 + 1", "(0, 0)", "error", "no real solution: nothing to compare with"),
    ("system_solutions", "y = x", "(1, 1)", "error", "one equation is not a system"),
    ("system_solutions", "y = x^2 + 6x; y = -x^2 + 24x", "الحل نقطتا التقاطع", "error", "prose key"),
    ("system_solutions", "((", "(1, 1)", "error", "unparseable question"),
]


# Resource guards (verify_core._assert_cheap). These pass the character and name
# gate and are plainly maths, but each runs until the service's 2 s timeout
# kills its single worker. They must be refused before SymPy computes them...
EXHAUSTING = [
    "9**9**9**9", "9^9^9^9", "10**10**8", "9** 9 **9", "9**(9**9)", "x^y^z",
    "(10**9)**(10**9)", "9**99999", "2^123456", "factorial(999999999)",
    "factorial(factorial(9))", "factorial(3+4)",
]
# ...while every shape a Grade-10 key actually uses must still get through.
ORDINARY = [
    "x^2 - 5x + 6", "x**2*y**2", "x^2y^2", "x^2 y^2", "(x+1)^2 + (x-1)^2",
    "2^10", "10^6", "(x^2)^3", "(2x)^3", "x**-1", "2^n", "sqrt(2)^2",
    "factorial(5)", "factorial(n)", "x^(1/2)", "3x^2 + 2x - 1", "12500",
]


def main() -> int:
    failures = 0

    for topic, question, answer, expected, label in CASES:
        result = verify_item(topic, question, answer)
        if result["verified"] != expected:
            failures += 1
            print(
                f"FAIL  {label}: expected verified={expected}, got "
                f"{result['verified']} (computed={result['computed_answer']}, "
                f"error={result['error']})"
            )

    for topic, question, answer, expected_relation, label in KEY_CASES:
        result = relate_answer_key(topic, question, answer)
        if result["relation"] != expected_relation:
            failures += 1
            print(
                f"FAIL  {label}: expected relation={expected_relation}, got "
                f"{result['relation']} (computed={result['computed_answer']}, "
                f"error={result['error']})"
            )

    # A distractor that is secretly the right answer must be rejected — the
    # class would otherwise see two correct options.
    sneaky = verify_item(
        "equation_quadratic",
        "x^2 = 49",
        "x = ±7",
        [{"value": "x = 7 أو x = -7"}, {"value": "x = 14"}],
    )
    if sneaky["verified"] or not sneaky["rejected"]:
        failures += 1
        print(f"FAIL  secretly-correct distractor not rejected: {sneaky}")

    # Genuinely wrong distractors must NOT block a correct item.
    clean = verify_item(
        "equation_quadratic", "x^2 = 49", "x = ±7",
        [{"value": "x = 7"}, {"value": "x = 14"}],
    )
    if not clean["verified"]:
        failures += 1
        print(f"FAIL  good distractors wrongly rejected: {clean}")

    # Unit checks on the parsing helpers.
    if len(parse_solution_set("x = 2 ± √3")) != 2:
        failures += 1
        print("FAIL  parse_solution_set did not expand ±")
    if len(solve_equation("x^2 - 5x + 6 = 0")) != 2:
        failures += 1
        print("FAIL  solve_equation did not return both roots")

    # Distractors arrive exactly as a teacher reads them on screen. Parsing
    # only the answer made every derivative multiple-choice item fail its
    # distractor check with parse_or_compare_error and lose its badge.
    typographic = verify_item(
        "derivative_polynomial", "x^3-4x", "3x^2 - 4",
        [{"value": "3x²"}, {"value": "x² − 4"}, {"value": "3x − 4"}],
    )
    if not typographic["verified"]:
        failures += 1
        print(f"FAIL  typographic distractors wrongly rejected: {typographic}")

    # …and that leniency must not let a secretly-correct one through.
    disguised = verify_item(
        "derivative_polynomial", "x^3-4x", "3x^2 - 4",
        [{"value": "3x² − 4"}, {"value": "x"}],
    )
    if disguised["verified"] or not disguised["rejected"]:
        failures += 1
        print(f"FAIL  disguised correct distractor not rejected: {disguised}")

    # A circle distractor that names the same centre in a different notation
    # is secretly correct and must be rejected, exactly as for equations.
    same_point = verify_item(
        "circle_center",
        "(x-4)^2+(y+1)^2=9",
        "(4, -1)",
        [{"value": "4، -1"}, {"value": "(-4, 1)"}],
    )
    if same_point["verified"] or not same_point["rejected"]:
        failures += 1
        print(f"FAIL  duplicate centre distractor not rejected: {same_point}")

    # A distractor that is not a coordinate pair at all is plainly not this
    # answer, and must not cost the item its badge.
    prose_distractor = verify_item(
        "circle_center",
        "(x-4)^2+(y+1)^2=9",
        "(4, -1)",
        [{"value": "لا يمكن تحديده"}, {"value": "(0, 0)"}],
    )
    if not prose_distractor["verified"]:
        failures += 1
        print(f"FAIL  unparseable distractor blocked a correct centre: {prose_distractor}")

    # The evidence shown to the class must be the set the key matched, not the
    # complex branches SymPy carried along.
    shown = verify_item("equation_exponential", "4^x = 64", "x = 3")
    if shown["computed_answer"] != "3":
        failures += 1
        print(f"FAIL  complex branch leaked into the classroom evidence: {shown}")

    # The whole reason relate_answer_key exists: verify_item collapses an
    # undecidable comparison into answer_mismatch (expr_equiv turns
    # .equals() → None into False), which as a key verdict would delete a
    # correct question. The key path must never inherit that.
    unparseable = relate_answer_key("derivative_polynomial", "x**2", "@@@")
    if unparseable["relation"] == "distinct":
        failures += 1
        print(f"FAIL  an unparseable key was reported as a wrong key: {unparseable}")

    # `parse_expr` is eval-based. Before the input gate, this string ran
    # `os.getpid()` on the service and came back `verified: True`. It must
    # now be refused before SymPy sees it — and refused as a parse failure,
    # never executed and never reported as a *wrong* key.
    injected = "__import__('os').getpid()"
    executed = verify_item("derivative_polynomial", injected, "0")
    if executed["verified"] or "verify_error" not in (executed["error"] or ""):
        failures += 1
        print(f"FAIL  injected code was not refused: {executed}")
    injected_key = relate_answer_key("derivative_polynomial", "x**2", injected)
    if injected_key["relation"] != "error":
        failures += 1
        print(f"FAIL  injected key was not refused as an error: {injected_key}")
    attribute = verify_item("equation_linear", "x.real = 3", "x = 3")
    if attribute["verified"]:
        failures += 1
        print(f"FAIL  attribute access reached the parser: {attribute}")

    for text in EXHAUSTING:
        try:
            assert_safe_expr_text(text)
        except UnsafeExpressionError:
            continue
        failures += 1
        print(f"FAIL  an exhausting expression passed the gate: {text}")
    for text in ORDINARY:
        try:
            assert_safe_expr_text(text)
        except UnsafeExpressionError as exc:
            failures += 1
            print(f"FAIL  an ordinary expression was refused ({exc}): {text}")

    total = len(CASES) + len(KEY_CASES) + 13 + len(EXHAUSTING) + len(ORDINARY)
    print(f"{total - failures}/{total} checks passed")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
