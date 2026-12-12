"""Pure SymPy verify/compute helpers (no FastAPI). Latin x only."""
from __future__ import annotations

import re
from typing import Any, Callable

from sympy import Eq, Symbol, Tuple, diff, simplify, solve, sqrt
from sympy.parsing.sympy_parser import (
    convert_xor,
    implicit_multiplication_application,
    parse_expr,
    standard_transformations,
)

TRANSFORMATIONS = standard_transformations + (
    implicit_multiplication_application,
    convert_xor,
)


# ── Input gate ───────────────────────────────────────────────────────────────
# `parse_expr` is eval-based: whatever reaches it runs as Python. A request
# string such as `__import__('os').system(...)` therefore executed on this
# service — which is deployed reachable from the internet, and which the API
# forwards any signed-in account's text to. Every parse now goes through
# `safe_parse_expr`, which refuses anything that is not plainly maths before
# SymPy sees it. Refusal raises, and every caller already turns an exception
# into a fail-closed verdict (parse/solve/verify_error) — never "wrong", so a
# refused key costs an item its badge, not its place in the paper.

MAX_EXPR_LENGTH = 400

# Digits, Latin letters, arithmetic, grouping, relations, and the typographic
# characters the normalisers accept (± √ π are rewritten before parsing but
# may still appear in a distractor). No quotes, brackets, braces, `@`, `#`,
# `;`, `:` or backslash — nothing an expression needs and everything an
# injection does.
_EXPR_CHARS = re.compile(r"^[0-9A-Za-z+\-*/^().,=<>|!\s±√π]*$")
_IDENT = re.compile(r"[A-Za-z_][A-Za-z_0-9]*")
# `.` followed by a name is attribute access, never a decimal point.
_ATTRIBUTE = re.compile(r"\.\s*[A-Za-z_]")
_ALLOWED_NAMES = frozenset({
    "sqrt", "cbrt", "root", "sin", "cos", "tan", "sec", "csc", "cot",
    "asin", "acos", "atan", "arcsin", "arccos", "arctan",
    "sinh", "cosh", "tanh", "ln", "log", "exp", "abs", "Abs",
    "pi", "E", "I", "oo", "floor", "ceiling", "factorial",
})


class UnsafeExpressionError(ValueError):
    """The text is not maths this service is willing to hand to `parse_expr`."""


# ── Resource guards ──────────────────────────────────────────────────────────
# The character and name checks above stop code execution; they do not stop an
# expression that is plainly maths and takes forever. `parse_expr(..., evaluate=
# True)` computes as it parses, so `9**9**9**9`, `10**10**8` or
# `factorial(999999999)` pass every check above and then run until the 2 s
# timeout in app.py kills the (single) worker — which must re-import SymPy
# before the next request is served. Anyone able to POST here could therefore
# keep verification down with a request a second. These three rules refuse the
# shapes that do it, before SymPy runs. A Grade-10 key has none of them.
#
# A power tower: two power operators with nothing but operands between them
# (`a**b**c`, `a^b^c`). `x**2*y**2` and `(x+1)**2 + (x-1)**2` have an operator
# of another kind between their powers and are not matched.
_POW = r"(?:\*\*|\^)"
# One whole operand: a number or a name — not `2y`, which is `2*y` (so `x^2y^2`
# is x²·y², not a tower). Opening parentheses are allowed before it, to catch
# `9**(9**9)` as well as `9**9**9`.
_ATOM = r"(?:\d+(?:\.\d+)?|[A-Za-z_]\w*)"
_POWER_TOWER = re.compile(rf"{_POW}\s*\(*\s*{_ATOM}\s*{_POW}")
# An exponent written as a long integer: `9**99999`, `2^123456`.
_BIG_EXPONENT = re.compile(rf"{_POW}\s*\(?\s*\d{{5,}}")
# `factorial(` followed by whatever precedes the next parenthesis.
_FACTORIAL_CALL = re.compile(r"\bfactorial\s*\(\s*([^()]*)")
_FACTORIAL_OK = re.compile(r"\s*(?:\d{1,3}|[A-Za-z])\s*")


def _assert_cheap(text: str) -> None:
    if _POWER_TOWER.search(text):
        raise UnsafeExpressionError("stacked powers are not supported")
    if _BIG_EXPONENT.search(text):
        raise UnsafeExpressionError("exponent too large")
    for arg in _FACTORIAL_CALL.findall(text):
        # A short integer or a single variable. `factorial(factorial(9))`
        # leaves the word `factorial` here, which fails this match.
        if not _FACTORIAL_OK.fullmatch(arg):
            raise UnsafeExpressionError("factorial argument must be a small integer")


def assert_safe_expr_text(text: str) -> None:
    if len(text) > MAX_EXPR_LENGTH:
        raise UnsafeExpressionError("expression too long")
    if not _EXPR_CHARS.match(text):
        raise UnsafeExpressionError("unsupported characters")
    if "__" in text or _ATTRIBUTE.search(text):
        raise UnsafeExpressionError("attribute access is not an expression")
    _assert_cheap(text)
    for ident in _IDENT.findall(text):
        if ident in _ALLOWED_NAMES:
            continue
        # Variables: x, y, n, t, and the implicit products of them (`xy`).
        # Anything longer than a couple of letters is a Python name, not a
        # symbol a Grade-10 key would use.
        if len(ident) <= 2 and ident.isalpha():
            continue
        raise UnsafeExpressionError(f"unknown name: {ident}")


def safe_parse_expr(text: str, **kwargs: Any) -> Any:
    """`parse_expr`, behind the gate above. The only way text reaches SymPy."""
    assert_safe_expr_text(text)
    return parse_expr(text, transformations=TRANSFORMATIONS, **kwargs)


# Typographic characters a teacher-facing option or key can carry. Only the
# character swaps belong here — the word-level rewrites in
# _normalise_answer_text ("أو" → ";") are for solution SETS and would break an
# expression parse.
_SUPERSCRIPTS = "\u2070\u00b9\u00b2\u00b3\u2074\u2075\u2076\u2077\u2078\u2079"

_EXPR_TYPOGRAPHY = (
    ("−", "-"), ("–", "-"), ("—", "-"),
    ("×", "*"), ("÷", "/"),
)


def normalise_expr_text(expr: str) -> str:
    """
    Typographic maths → parseable ASCII, for expression comparison.

    Distractors reach us exactly as a teacher reads them on screen — `3x²`,
    `x² − 4` — while the answer has already been latinised upstream. Parsing
    only the answer meant every derivative multiple-choice item failed its
    distractor check with parse_or_compare_error and lost its badge, even
    though the key itself had just been proved correct.
    """
    out = expr.strip()
    for src, dst in _EXPR_TYPOGRAPHY:
        out = out.replace(src, dst)
    # Every superscript digit, not only ² and ³. A distractor written `x⁴`
    # used to reach the parser with the character intact, where it is a
    # syntax error — so the item was rejected as bad_distractors and lost a
    # badge its key had already earned.
    return re.sub(
        f"[{_SUPERSCRIPTS}]+",
        lambda m: "**" + "".join(str(_SUPERSCRIPTS.index(c)) for c in m.group()),
        out,
    )


def parse_latin(expr: str) -> Any:
    x = Symbol("x")
    return safe_parse_expr(
        normalise_expr_text(expr),
        local_dict={"x": x},
        evaluate=True,
    )


def expr_equiv(a: str, b: str) -> bool:
    """Fail-closed equivalence: .equals() → None becomes False."""
    ea, eb = parse_latin(a), parse_latin(b)
    if simplify(ea - eb) == 0:
        return True
    return bool(ea.equals(eb))


def _relation(a: str, b: str) -> str:
    """
    Three-way compare for distractor safety.
    Returns: 'equivalent' | 'distinct' | 'indeterminate' | 'error'
    """
    try:
        ea, eb = parse_latin(a), parse_latin(b)
        if simplify(ea - eb) == 0:
            return "equivalent"
        eq = ea.equals(eb)
        if eq is True:
            return "equivalent"
        if eq is None:
            return "indeterminate"
        return "distinct"
    except Exception:  # noqa: BLE001
        return "error"


def check_distractors(answer: str, distractors: list[dict]) -> dict[str, Any]:
    """
    Distractors must be confirmed WRONG and pairwise distinct.
    Fail-closed: equivalent or indeterminate → reject.
    """
    rejected: list[dict[str, str]] = []
    values: list[str] = []

    for d in distractors or []:
        if not isinstance(d, dict):
            rejected.append({"value": str(d), "reason": "invalid_distractor"})
            continue
        value = str(d.get("value", "")).strip()
        if not value:
            rejected.append({"value": "", "reason": "empty_distractor"})
            continue

        rel = _relation(answer, value)
        if rel == "equivalent":
            rejected.append({"value": value, "reason": "equivalent_to_answer"})
        elif rel == "indeterminate":
            rejected.append({"value": value, "reason": "equivalence_indeterminate"})
        elif rel == "error":
            rejected.append({"value": value, "reason": "parse_or_compare_error"})
        else:
            values.append(value)

    # Pairwise duplicate distractors
    for i, vi in enumerate(values):
        for vj in values[i + 1 :]:
            rel = _relation(vi, vj)
            if rel in ("equivalent", "indeterminate", "error"):
                reason = (
                    "duplicate_distractor"
                    if rel == "equivalent"
                    else f"distractor_pair_{rel}"
                )
                rejected.append({"value": vj, "reason": reason})

    return {"ok": len(rejected) == 0, "rejected": rejected}


def _diff_x(question: str) -> Any:
    return diff(parse_latin(question), Symbol("x"))


# ── Equations ────────────────────────────────────────────────────────────────
# Equations cannot use expression equivalence: the question has an '=' and the
# answer is a SOLUTION SET ("x = 2 أو x = 3", "x = ±7"). These helpers solve
# symbolically and compare sets, so ordering and phrasing never matter.

def _parse_any(expr: str) -> Any:
    """Parse without pinning the variable — equations may use n, y, t…"""
    return safe_parse_expr(expr.strip(), evaluate=True)


def _normalise_answer_text(answer: str) -> str:
    """Arabic/typographic notation → SymPy-parseable ASCII."""
    out = answer.strip()
    # √3 must become sqrt(3), not sqrt3 — the latter parses as a symbol and
    # silently fails a correct surd answer like "x = 2 ± √3".
    out = re.sub(r"√\s*(\d+(?:\.\d+)?|[A-Za-z]\w*)", r"sqrt(\1)", out)
    out = out.replace("√", "sqrt")
    for src, dst in (
        ("−", "-"), ("–", "-"), ("—", "-"),
        ("×", "*"), ("÷", "/"),
        ("²", "**2"), ("³", "**3"),
        (" أو ", ";"), ("أو", ";"),
        (" or ", ";"),
        ("فقط", ""),
    ):
        out = out.replace(src, dst)
    return out.strip()


def solve_equation(question: str) -> list[Any]:
    """
    Solve a single-variable equation given as 'lhs = rhs'.
    Raises ValueError when the shape is unsupported, so callers fail closed.
    """
    text = _normalise_answer_text(question)
    if text.count("=") != 1:
        raise ValueError("expected exactly one '='")
    lhs_s, rhs_s = text.split("=")
    lhs, rhs = _parse_any(lhs_s), _parse_any(rhs_s)
    symbols = sorted((lhs - rhs).free_symbols, key=lambda s: s.name)
    if len(symbols) != 1:
        raise ValueError(f"expected one unknown, found {len(symbols)}")
    sols = solve(Eq(lhs, rhs), symbols[0], dict=False)
    if not sols:
        raise ValueError("no solution found")
    return list(sols)


def _split_value_list(text: str) -> str:
    """
    Read a comma between values as a separator, when it can only mean that.

    'x = 1, 3' and '1, 3' list the solutions of ONE equation; 'x = 2, y = 3' is a
    system and must stay refused, because set comparison against one equation's
    roots would be meaningless. Measured 2026-10-12: every correct two-root key a
    model wrote in the comma form came back 'multi-variable answer' and was never
    verified, although 'x = 1 or x = 3' was accepted.

    Fail closed everywhere the comma is not clearly a separator:
      - inside brackets — '(3, -4)' is a point, not a list of values;
      - not followed by a space — '1,000' and '2,5' are numbers with a thousands
        separator or a decimal comma, and splitting them would turn a correct
        key into a wrong one;
      - labels naming more than one variable — 'x = 2, y = 3'.
    Returns the text with the commas turned into ';', the separator the rest of
    the parser already understands for 'or'.
    """
    pieces: list[str] = []
    names: set[str] = set()
    for segment in text.split(";"):
        depth = 0
        current = ""
        for i, ch in enumerate(segment):
            if ch in "([{":
                depth += 1
            elif ch in ")]}":
                depth -= 1
            if ch == ",":
                if depth != 0:
                    raise ValueError("multi-variable answer")
                if segment[i + 1:i + 2] != " ":
                    raise ValueError("ambiguous comma")
                pieces.append(current)
                current = ""
            else:
                current += ch
        pieces.append(current)
    for piece in pieces:
        if "=" in piece:
            names.add(piece.split("=")[0].strip())
    if len(names) > 1:
        raise ValueError("multi-variable answer")
    return ";".join(pieces)


def parse_solution_set(answer: str) -> list[Any]:
    """
    Turn a teacher-facing answer into a set of values.
    Handles: 'x = 6' · 'x = 2 أو x = 3' · 'x = 1, 3' · 'x = ±7' · 'x = 2 ± √3' · 'n = 4'.
    Raises ValueError on multi-variable answers (systems) — a different check.
    """
    text = _normalise_answer_text(answer).replace("،", ",")
    if "," in text:
        text = _split_value_list(text)

    values: list[Any] = []
    for part in (p for p in text.split(";") if p.strip()):
        body = part.split("=")[-1].strip()  # drop any 'x =' prefix
        if not body:
            continue
        if "±" in body:
            plus, minus = body.replace("±", "+"), body.replace("±", "-")
            values.extend([_parse_any(plus), _parse_any(minus)])
        else:
            values.append(_parse_any(body))
    if not values:
        raise ValueError("no values parsed")
    return values


def real_solutions(values: list[Any]) -> list[Any]:
    """
    The real subset of a solution list.

    SymPy solves over the complex field, so a Grade-10 exponential like
    4^x = 64 comes back as [3, (log(8) + I*pi)/log(2)] — one intended root
    plus a complex branch. Set comparison then failed on size alone and the
    item degraded to the 'bank' label despite the key being right. Keep the
    full set too: matching either one is enough, and neither can turn a wrong
    answer into a verified one, since both require exact set equality against
    a genuine solution set.
    """
    out: list[Any] = []
    for v in values:
        try:
            if v.is_real:
                out.append(v)
        except AttributeError:
            continue
    return out


def solution_sets_match(expected: list[Any], claimed: list[Any]) -> bool:
    """Fail-closed set equality up to symbolic simplification."""
    if len(expected) != len(claimed):
        return False
    remaining = list(claimed)
    for e in expected:
        hit = None
        for i, c in enumerate(remaining):
            try:
                if simplify(e - c) == 0:
                    hit = i
                    break
            except Exception:  # noqa: BLE001
                continue
        if hit is None:
            return False
        remaining.pop(hit)
    return not remaining


# ── Derivative evaluated at a point ──────────────────────────────────────────
# «ما قيمة مشتقة f(x) = x⁴ عند x = 2؟» → 32. The classifier used to extract
# only `x^4` and hand it to the plain derivative solver, which computed 4x³ and
# rejected the key 32 — a correct answer reported as a wrong one. The payload
# carries the point after an '@', a character no expression can contain, so the
# two halves can never be confused for one expression.

def _diff_at_point(payload: str) -> Any:
    expr_s, _, point_s = payload.partition("@")
    if not point_s.strip():
        raise ValueError("expected 'expression@point'")
    derivative = diff(parse_latin(expr_s), Symbol("x"))
    return simplify(derivative.subs(Symbol("x"), parse_latin(point_s)))


# ── Circles in standard form ─────────────────────────────────────────────────
# (x - h)² + (y - k)² = r². Two unknowns, so solve_equation refuses it and the
# item degraded to 'bank'; centre and radius are nonetheless exactly computable.

def _circle(payload: str) -> tuple[Any, Any, Any]:
    """(x-h)² + (y-k)² = r² → (h, k, r). Raises when it is not that shape."""
    text = normalise_expr_text(payload)
    if text.count("=") != 1:
        raise ValueError("expected exactly one '='")
    lhs_s, rhs_s = text.split("=")
    x, y = Symbol("x"), Symbol("y")
    lhs = safe_parse_expr(lhs_s, local_dict={"x": x, "y": y})
    rhs = safe_parse_expr(rhs_s, local_dict={"x": x, "y": y})
    poly = (lhs - rhs).expand()
    if poly.free_symbols != {x, y}:
        raise ValueError("expected exactly the unknowns x and y")
    # Match a*x² + a*y² + b*x + c*y + d with equal square coefficients — the
    # only family that is a circle. An ellipse or hyperbola must not qualify.
    ax, ay = poly.coeff(x, 2), poly.coeff(y, 2)
    if ax == 0 or ax != ay:
        raise ValueError("not a circle")
    if poly.coeff(x, 1).has(y) or poly.coeff(y, 1).has(x):
        raise ValueError("cross term present")
    b, c = poly.coeff(x, 1) / ax, poly.coeff(y, 1) / ay
    d = simplify(poly.subs({x: 0, y: 0}) / ax)
    h, k = simplify(-b / 2), simplify(-c / 2)
    r_squared = simplify(h**2 + k**2 - d)
    # A degenerate "circle" of radius 0 or an imaginary one is not a question
    # with a centre and a radius, so it never qualifies.
    if not r_squared.is_positive:
        raise ValueError("non-positive radius")
    return h, k, simplify(sqrt(r_squared))


def _circle_center(payload: str) -> Any:
    h, k, _ = _circle(payload)
    return Tuple(h, k)


def _circle_radius(payload: str) -> Any:
    return _circle(payload)[2]


# Topic-pluggable solvers — add a topic later = one entry here.
SOLVERS: dict[str, Callable[[str], Any]] = {
    "derivative_polynomial": _diff_x,
    # Stub registry entry (same diff solver) for fractional / negative exponents.
    "derivative_frac_neg_exp": _diff_x,
    "derivative_at_point": _diff_at_point,
    "circle_radius": _circle_radius,
    "circle_center": _circle_center,
}

# Topics whose answer is an ordered PAIR, not an expression. «(4, -1)» cannot
# go through expr_equiv — subtracting two tuples raises — so these compare
# coordinate by coordinate.
POINT_TOPICS: frozenset[str] = frozenset({"circle_center"})

# Topics compared as SOLUTION SETS rather than by expression equivalence.
EQUATION_TOPICS: frozenset[str] = frozenset(
    {"equation_linear", "equation_quadratic", "equation_exponential"}
)


def _verify_equation(
    question: str,
    answer: str,
    distractors: list[dict] | None = None,
) -> dict[str, Any]:
    """
    Solve the equation and compare SOLUTION SETS.

    Distractors are checked as sets too: a distractor whose set equals the
    real solution set is secretly correct and must be rejected, exactly as
    expression-equivalence does for derivatives.
    """
    try:
        expected = solve_equation(question)
    except Exception as exc:  # noqa: BLE001
        return {
            "verified": False,
            "computed_answer": None,
            "error": f"solve_error: {type(exc).__name__}: {exc}",
            "rejected": [],
        }

    pretty = ", ".join(str(v) for v in expected)

    try:
        claimed = parse_solution_set(answer)
    except Exception as exc:  # noqa: BLE001
        return {
            "verified": False,
            "computed_answer": pretty,
            "error": f"answer_parse_error: {type(exc).__name__}: {exc}",
            "rejected": [],
        }

    reals = real_solutions(expected)
    matched_reals = bool(reals) and solution_sets_match(reals, claimed)
    if not (solution_sets_match(expected, claimed) or matched_reals):
        return {
            "verified": False,
            "computed_answer": pretty,
            "error": "answer_mismatch",
            "rejected": [],
        }

    rejected: list[dict[str, str]] = []
    for d in distractors or []:
        value = str((d or {}).get("value", "")).strip()
        if not value:
            rejected.append({"value": "", "reason": "empty_distractor"})
            continue
        try:
            parsed = parse_solution_set(value)
            # Widened acceptance above must widen rejection here too, or a
            # distractor equal to the real-root set would slip through as a
            # legitimate wrong option while being secretly correct.
            if solution_sets_match(expected, parsed) or (
                reals and solution_sets_match(reals, parsed)
            ):
                rejected.append({"value": value, "reason": "equivalent_to_answer"})
        except Exception:  # noqa: BLE001
            # Unparseable distractor is fine: it is plainly not the answer,
            # and students only ever see it as text.
            continue
    if rejected:
        return {
            "verified": False,
            "computed_answer": pretty,
            "error": "bad_distractors",
            "rejected": rejected,
        }

    # Report the set the claim actually matched. Echoing the complex branches
    # back would put "3, (log(8) + I*pi)/log(2)" on a Grade-10 classroom wall
    # as the verifier's own working.
    shown = ", ".join(str(v) for v in reals) if matched_reals else pretty
    return {"verified": True, "computed_answer": shown, "error": None, "rejected": []}


def parse_point(text: str) -> tuple[Any, ...]:
    """
    «(4, -1)» → (4, -1). Also accepts the Arabic comma and a bare `4, -1`.

    Raises on anything that is not an ordered pair, so a key like «صحيح» or
    «المركز (4,-1) ونصف القطر 3» fails closed rather than half-matching.
    """
    body = normalise_expr_text(text).replace("،", ",").strip()
    if body.startswith("(") and body.endswith(")"):
        body = body[1:-1]
    parts = [pp.strip() for pp in body.split(",")]
    if len(parts) != 2 or not all(parts):
        raise ValueError("expected an ordered pair")
    return tuple(
        safe_parse_expr(pp, evaluate=True) for pp in parts
    )


def points_match(expected: tuple[Any, ...], claimed: tuple[Any, ...]) -> bool:
    """Fail-closed coordinate-wise equality, up to symbolic simplification."""
    if len(expected) != len(claimed):
        return False
    for e, c in zip(expected, claimed):
        try:
            if simplify(e - c) != 0:
                return False
        except Exception:  # noqa: BLE001
            return False
    return True


def _verify_point(
    solver: Callable[[str], Any],
    question: str,
    answer: str,
    distractors: list[dict] | None = None,
) -> dict[str, Any]:
    """Verify a topic whose answer is an ordered pair, e.g. a circle's centre."""
    expected = solver(question)
    pretty = f"({expected[0]}, {expected[1]})"
    try:
        claimed = parse_point(answer)
    except Exception as exc:  # noqa: BLE001
        return {
            "verified": False,
            "computed_answer": pretty,
            "error": f"answer_parse_error: {type(exc).__name__}: {exc}",
            "rejected": [],
        }
    if not points_match(tuple(expected), claimed):
        return {
            "verified": False,
            "computed_answer": pretty,
            "error": "answer_mismatch",
            "rejected": [],
        }

    rejected: list[dict[str, str]] = []
    for d in distractors or []:
        value = str((d or {}).get("value", "")).strip()
        if not value:
            rejected.append({"value": "", "reason": "empty_distractor"})
            continue
        try:
            if points_match(tuple(expected), parse_point(value)):
                rejected.append({"value": value, "reason": "equivalent_to_answer"})
        except Exception:  # noqa: BLE001
            # Not a coordinate pair at all, so plainly not this answer. Same
            # judgement the equation path makes, and the opposite of the
            # expression path, which cannot tell "unparseable" from "equal".
            continue
    if rejected:
        return {
            "verified": False,
            "computed_answer": pretty,
            "error": "bad_distractors",
            "rejected": rejected,
        }
    return {"verified": True, "computed_answer": pretty, "error": None, "rejected": []}


def verify_item(
    topic: str,
    question: str,
    answer: str,
    distractors: list[dict] | None = None,
) -> dict[str, Any]:
    """Dispatch by topic; verified only if answer matches and distractors (if any) are ok."""
    if topic in EQUATION_TOPICS:
        return _verify_equation(question, answer, distractors)

    solver = SOLVERS.get(topic)
    if solver is None:
        return {
            "verified": False,
            "computed_answer": None,
            "error": "unsupported_topic",
            "rejected": [],
        }
    try:
        if topic in POINT_TOPICS:
            return _verify_point(solver, question, answer, distractors)
        expected = str(solver(question))
        if not expr_equiv(expected, answer):
            return {
                "verified": False,
                "computed_answer": expected,
                "error": "answer_mismatch",
                "rejected": [],
            }
        if distractors is not None:
            # Compare distractors against the proposed answer (≡ expected after answer check).
            dcheck = check_distractors(answer, distractors)
            if not dcheck["ok"]:
                return {
                    "verified": False,
                    "computed_answer": expected,
                    "error": "bad_distractors",
                    "rejected": dcheck["rejected"],
                }
        return {
            "verified": True,
            "computed_answer": expected,
            "error": None,
            "rejected": [],
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "verified": False,
            "computed_answer": None,
            "error": f"verify_error: {type(exc).__name__}: {exc}",
            "rejected": [],
        }


def compute_derivative(question: str) -> dict[str, Any]:
    try:
        computed = _diff_x(question)
        return {"ok": True, "computed_answer": str(computed), "error": None}
    except Exception as exc:  # noqa: BLE001
        return {
            "ok": False,
            "computed_answer": None,
            "error": f"compute_error: {type(exc).__name__}: {exc}",
        }


def verify_derivative(
    question: str,
    answer: str,
    distractors: list[dict] | None = None,
) -> dict[str, Any]:
    """Backward-compatible wrapper → topic registry."""
    return verify_item("derivative_polynomial", question, answer, distractors)


# ─── Answer-key relation (authoring-time key checking) ───────────────────────

# Arabic script blocks. A key written in Arabic prose is not a key this service
# can judge — and it must say so, because SymPy will not.
_ARABIC = re.compile(r"[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]")


def _unjudgeable_arabic(text: str) -> bool:
    """
    True when text still carries Arabic script after normalisation.

    This is a fail-closed gate, not politeness. `parse_expr` runs with
    `implicit_multiplication_application`, so «الإجابة سبعة» does not raise —
    it parses as a *product of eight single-letter symbols*, compares unequal
    to the real answer, and returns `distinct`. A caller that drops questions
    on `distinct` would therefore delete a correct question for the offence of
    stating its key in the product's own language.

    Legitimate Arabic in a solution set («أو», «فقط») is removed by
    _normalise_answer_text before this runs, so only genuine prose trips it.
    """
    return bool(_ARABIC.search(text))


# ── `evaluate` and `system_solutions` ────────────────────────────────────────
# The two key topics a lesson explanation's worked example and practice need.
# Neither has a derivation to run: the model writes the closed expression (or
# the system) it solved as a Latin `check`, and SymPy only does the arithmetic
# the model is bad at. The 2026-11-01 review of 50 generated explanations found
# a key of 5 cm for 10/√3, a mean of 4.8 for 5.2, a median of 20 for 20.9 and
# (9, 63) for (9, 135): every one of them is a slip in arithmetic or in
# substitution, and every one is caught here. What this cannot catch is a
# model that sets the problem up wrongly and then computes its wrong setup
# correctly — the `check` is the model's own statement of what it computed.

EVALUATE_TOPICS: frozenset[str] = frozenset({"evaluate"})
SYSTEM_TOPICS: frozenset[str] = frozenset({"system_solutions"})

# «30°» and «30 deg» are degrees; SymPy's trig functions take radians.
_DEGREES = re.compile(r"(\d+(?:\.\d+)?)\s*(?:°|deg\b)")

_KNOWN_WORDS = re.compile(r"sqrt|cbrt|sin|cos|tan|pi|ln|log|exp|abs", re.IGNORECASE)
_STRAY_LETTERS = re.compile(r"[A-Za-z]")
_DECIMAL_KEY = re.compile(r"^-?\d+\.\d+$")
_INTEGER_KEY = re.compile(r"^-?\d+$")


def _degrees_to_radians(text: str) -> str:
    return _DEGREES.sub(r"(\1*pi/180)", text)


def evaluate_expression(question: str) -> Any:
    """A closed expression, exactly. Raises when it is not one (an unknown, an '=')."""
    text = normalise_expr_text(_degrees_to_radians(question))
    if "=" in text:
        raise ValueError("expected an expression, not an equation")
    value = safe_parse_expr(text, evaluate=True)
    if value.free_symbols:
        raise ValueError("expression has unknowns")
    return value


def _decimal_places(text: str) -> int:
    return len(text.split(".")[1]) if "." in text else 0


def _matches_as_written(expected: Any, written: str) -> bool:
    """
    Is a plain number the exact value `expected`, rounded or truncated to the
    places it was written with?

    «5.77», «5.7» and «6» are all 10/√3 as a person writes it; «5» is not.
    A tolerance would blur exactly that: 5 is within one unit of 5.77. So the
    value is quantised to the key's own number of places, both ways a person
    shortens a number, and compared exactly.
    """
    from decimal import ROUND_DOWN, ROUND_HALF_UP, Decimal

    places = _decimal_places(written)
    exact = Decimal(str(expected.evalf(40)))
    step = Decimal(1).scaleb(-places)
    claimed = Decimal(written)
    allowed = [exact.quantize(step, rounding=ROUND_HALF_UP)]
    # A whole-number key is a rounding, never a truncation: «5» for 5.77 is the
    # slip this check exists for, and «20» for 20.93 the one beside it.
    if places >= 1:
        allowed.append(exact.quantize(step, rounding=ROUND_DOWN))
    return claimed in allowed


def relate_evaluate(question: str, answer: str) -> dict[str, Any]:
    try:
        expected = evaluate_expression(question)
    except Exception as exc:  # noqa: BLE001
        return {
            "relation": "error",
            "computed_answer": None,
            "error": f"solve_error: {type(exc).__name__}: {exc}",
        }
    pretty = f"{expected} ≈ {expected.evalf(8)}" if not expected.is_Integer else str(expected)
    written = normalise_expr_text(answer).lstrip("≈~ ").strip()
    if _unjudgeable_arabic(written):
        return {"relation": "error", "computed_answer": pretty, "error": "answer_not_latin"}
    try:
        if _DECIMAL_KEY.match(written) or _INTEGER_KEY.match(written):
            matched = _matches_as_written(expected, written)
            relation = "equivalent" if matched else "distinct"
        else:
            # An exact form: «10*sqrt(3)/3», «1/3». A unit left on the key
            # («3.3 cm») would parse as the product 3.3*c*m and read as a wrong
            # key, so any letters beyond the function names make it `error`.
            if _STRAY_LETTERS.search(_KNOWN_WORDS.sub("", written)):
                return {
                    "relation": "error",
                    "computed_answer": pretty,
                    "error": "answer_has_text",
                }
            relation = _relation(str(expected), written)
    except Exception as exc:  # noqa: BLE001
        return {
            "relation": "error",
            "computed_answer": pretty,
            "error": f"answer_parse_error: {type(exc).__name__}: {exc}",
        }
    return {
        "relation": relation,
        "computed_answer": pretty,
        "error": None if relation == "equivalent" else relation,
    }


def _top_level_groups(text: str) -> list[str]:
    """The text inside each outermost «( … )», so «(2 + sqrt(2), 1)» stays whole."""
    groups: list[str] = []
    depth, start = 0, 0
    for i, ch in enumerate(text):
        if ch == "(":
            if depth == 0:
                start = i + 1
            depth += 1
        elif ch == ")" and depth > 0:
            depth -= 1
            if depth == 0:
                groups.append(text[start:i])
    return groups


def solve_system(question: str) -> list[tuple[Any, Any]]:
    """
    Real solutions of «eq1; eq2» in two unknowns, as ordered pairs (x first).
    Raises when the shape is not a two-unknown system or nothing real solves it.
    """
    equations = [e for e in _normalise_answer_text(question).replace(";", "\n").split("\n") if e.strip()]
    if len(equations) < 2:
        raise ValueError("expected at least two equations")
    parsed = []
    for eq in equations:
        if eq.count("=") != 1:
            raise ValueError("each equation needs exactly one '='")
        lhs, rhs = eq.split("=")
        parsed.append(Eq(_parse_any(lhs), _parse_any(rhs)))
    symbols = sorted({s for e in parsed for s in e.free_symbols}, key=lambda s: s.name)
    if len(symbols) != 2:
        raise ValueError(f"expected two unknowns, found {len(symbols)}")
    found = solve(parsed, symbols, dict=True)
    real = [
        (sol[symbols[0]], sol[symbols[1]])
        for sol in found
        if symbols[0] in sol and symbols[1] in sol
        and sol[symbols[0]].is_real and sol[symbols[1]].is_real
    ]
    if not real:
        raise ValueError("no real solution found")
    return real


def parse_point_list(answer: str) -> list[tuple[Any, ...]]:
    """«(0, 0), (9, 135)» and «(0, 0) و (9, 135)» → two points."""
    groups = _top_level_groups(normalise_expr_text(answer).replace("،", ","))
    if not groups:
        raise ValueError("no points found")
    return [parse_point("(" + g + ")") for g in groups]


def point_sets_match(expected: list[tuple[Any, ...]], claimed: list[tuple[Any, ...]]) -> bool:
    if len(expected) != len(claimed):
        return False
    remaining = list(claimed)
    for e in expected:
        hit = next((i for i, c in enumerate(remaining) if points_match(tuple(e), c)), None)
        if hit is None:
            return False
        remaining.pop(hit)
    return not remaining


def relate_system(question: str, answer: str) -> dict[str, Any]:
    try:
        expected = solve_system(question)
    except Exception as exc:  # noqa: BLE001
        return {
            "relation": "error",
            "computed_answer": None,
            "error": f"solve_error: {type(exc).__name__}: {exc}",
        }
    pretty = ", ".join(f"({x}, {y})" for x, y in expected)
    # «و» / «أو» between points are the only Arabic a real key carries.
    text = re.sub(r"\s+(?:و|أو)\s+", ", ", answer)
    if _unjudgeable_arabic(text):
        return {"relation": "error", "computed_answer": pretty, "error": "answer_not_latin"}
    try:
        claimed = parse_point_list(text)
    except Exception as exc:  # noqa: BLE001
        return {
            "relation": "error",
            "computed_answer": pretty,
            "error": f"answer_parse_error: {type(exc).__name__}: {exc}",
        }
    matched = point_sets_match(expected, claimed)
    return {
        "relation": "equivalent" if matched else "distinct",
        "computed_answer": pretty,
        "error": None if matched else "answer_mismatch",
    }


def relate_answer_key(topic: str, question: str, answer: str) -> dict[str, Any]:
    """
    Three-way verdict on a proposed ANSWER KEY.

    `verify_item` answers "is this item provable?" and deliberately collapses
    "SymPy could not decide" into `answer_mismatch` — for a generated practice
    item an unprovable key is simply not usable, so one bool is enough.

    A key check cannot collapse them, because its caller **drops the question a
    teacher was about to receive**. "These differ" and "I could not tell" must
    therefore arrive apart: only the first is evidence of a wrong key. Hence
    `_relation` here where `verify_item` uses `expr_equiv`, whose `.equals()`
    → `None` → `False` would report an undecidable comparison as a mismatch and
    delete a correct question.

    Returns {"relation", "computed_answer", "error"} where relation is one of
    'equivalent' | 'distinct' | 'indeterminate' | 'error' | 'unsupported_topic'.
    Only 'distinct' is evidence against the key.
    """
    if topic in EVALUATE_TOPICS:
        return relate_evaluate(question, answer)
    if topic in SYSTEM_TOPICS:
        return relate_system(question, answer)

    if topic in EQUATION_TOPICS:
        try:
            expected = solve_equation(question)
        except Exception as exc:  # noqa: BLE001
            return {
                "relation": "error",
                "computed_answer": None,
                "error": f"solve_error: {type(exc).__name__}: {exc}",
            }
        pretty = ", ".join(str(v) for v in expected)
        if _unjudgeable_arabic(_normalise_answer_text(answer)):
            return {
                "relation": "error",
                "computed_answer": pretty,
                "error": "answer_not_latin",
            }
        try:
            claimed = parse_solution_set(answer)
        except Exception as exc:  # noqa: BLE001
            return {
                "relation": "error",
                "computed_answer": pretty,
                "error": f"answer_parse_error: {type(exc).__name__}: {exc}",
            }
        # Same real-root allowance verify_item makes: a curriculum answer that
        # lists only the real solutions of a complex-rooted equation is right.
        reals = real_solutions(expected)
        matched = solution_sets_match(expected, claimed) or (
            bool(reals) and solution_sets_match(reals, claimed)
        )
        return {
            "relation": "equivalent" if matched else "distinct",
            "computed_answer": pretty,
            "error": None if matched else "answer_mismatch",
        }

    solver = SOLVERS.get(topic)
    if solver is None:
        return {
            "relation": "unsupported_topic",
            "computed_answer": None,
            "error": "unsupported_topic",
        }

    try:
        if topic in POINT_TOPICS:
            expected_point = solver(question)
            pretty = f"({expected_point[0]}, {expected_point[1]})"
            if _unjudgeable_arabic(normalise_expr_text(answer)):
                return {
                    "relation": "error",
                    "computed_answer": pretty,
                    "error": "answer_not_latin",
                }
            try:
                claimed_point = parse_point(answer)
            except Exception as exc:  # noqa: BLE001
                return {
                    "relation": "error",
                    "computed_answer": pretty,
                    "error": f"answer_parse_error: {type(exc).__name__}: {exc}",
                }
            matched = points_match(tuple(expected_point), claimed_point)
            return {
                "relation": "equivalent" if matched else "distinct",
                "computed_answer": pretty,
                "error": None if matched else "answer_mismatch",
            }

        expected_expr = str(solver(question))
        if _unjudgeable_arabic(normalise_expr_text(answer)):
            return {
                "relation": "error",
                "computed_answer": expected_expr,
                "error": "answer_not_latin",
            }
        relation = _relation(expected_expr, answer)
        return {
            "relation": relation,
            "computed_answer": expected_expr,
            "error": None if relation == "equivalent" else relation,
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "relation": "error",
            "computed_answer": None,
            "error": f"verify_error: {type(exc).__name__}: {exc}",
        }
