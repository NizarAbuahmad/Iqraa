"""
Math verifier microservice — Grade 10 derivative vertical slice.

POST /verify/derivative
  { "question", "answer", "topic"?, "distractors"? }
→ { "verified", "computed_answer", "error"?, "rejected"? }

POST /verify/answer-key
  { "topic", "question", "answer" }
→ { "relation", "computed_answer", "error"? }
  Three-way — 'equivalent' | 'distinct' | 'indeterminate' | 'error' |
  'unsupported_topic' — because its caller DROPS a teacher's question, and only
  'distinct' is evidence against a key. /verify/derivative may collapse
  "could not decide" into a mismatch; this must not.

Latin symbols only (x). Never send Arabic notation here — an Arabic key does
not raise, it parses as a product of letter-symbols, so /verify/answer-key
gates on it explicitly and answers 'error', never 'distinct'.
Uses ProcessPoolExecutor so a 2s timeout can terminate the worker.
"""
from __future__ import annotations

import hmac
import multiprocessing as mp
import os
from concurrent.futures import ProcessPoolExecutor, TimeoutError as FuturesTimeout
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from verify_core import compute_derivative as compute_sync
from verify_core import relate_answer_key as relate_key_sync
from verify_core import verify_item as verify_item_sync

VERIFY_TIMEOUT_SEC = 2.0
DEFAULT_TOPIC = "derivative_polynomial"



def require_verifier_key(x_verifier_key: str | None = Header(default=None)) -> None:
    """
    Shared-secret gate for the /verify and /compute routes.

    The service is deployed reachable from the internet (`--allow-unauthenticated`)
    and every request costs a SymPy worker, so without this anyone can occupy it.
    When MATH_VERIFIER_API_KEY is set the caller must send the same value in
    `X-Verifier-Key` (the API does, from the same variable). When it is UNSET the
    service stays open, exactly as before: a deploy that references a key before
    it exists must not take verification down (see CLAUDE.md, "A secret ref in
    deploy.yml before the secret exists"). The comparison is constant-time and
    answers 404, not 401, so the routes' existence is not a signal.
    """
    expected = os.environ.get("MATH_VERIFIER_API_KEY", "")
    if not expected:
        return
    supplied = x_verifier_key or ""
    if not hmac.compare_digest(supplied.encode(), expected.encode()):
        raise HTTPException(status_code=404, detail="Not found")


app = FastAPI(title="Iqraa Math Verifier", version="0.2.0")

# A handful of distractors per item is the product's shape; an unbounded list
# is pickled to the worker, and each entry is parsed.
MAX_DISTRACTORS = 12


# Caps match MAX_EXPR_LENGTH in verify_core: an unbounded string is pickled
# to the worker, times out, and tears the whole pool down — a free DoS from
# any signed-in account before the input gate ever ran.
class VerifyRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=400)
    answer: str = Field(..., min_length=1, max_length=400)
    topic: str | None = Field(default=None, max_length=64)
    distractors: list[dict[str, Any]] | None = Field(default=None, max_length=MAX_DISTRACTORS)


class ComputeRequest(BaseModel):
    question: str = Field(default="", max_length=400)


class VerifyResponse(BaseModel):
    verified: bool
    computed_answer: str | None = None
    error: str | None = None
    rejected: list[dict[str, str]] | None = None


class KeyRequest(BaseModel):
    topic: str = Field(..., min_length=1, max_length=64)
    question: str = Field(..., min_length=1, max_length=400)
    answer: str = Field(..., min_length=1, max_length=400)


class KeyResponse(BaseModel):
    """
    A three-way verdict, deliberately not a bool.

    The caller drops a question a teacher was about to receive, so
    "these differ" and "SymPy could not decide" must not arrive as the same
    answer. Only `distinct` is evidence against the key.
    """

    relation: str
    computed_answer: str | None = None
    error: str | None = None


def _verify_worker(
    payload: tuple[str, str, str, list[dict[str, Any]] | None],
) -> dict[str, Any]:
    topic, question, answer, distractors = payload
    return verify_item_sync(topic, question, answer, distractors)


def _key_worker(payload: tuple[str, str, str]) -> dict[str, Any]:
    topic, question, answer = payload
    return relate_key_sync(topic, question, answer)


def _compute_worker(question: str) -> dict[str, Any]:
    return compute_sync(question)


_executor: ProcessPoolExecutor | None = None


def get_executor() -> ProcessPoolExecutor:
    global _executor
    if _executor is None:
        ctx = mp.get_context("spawn")
        _executor = ProcessPoolExecutor(max_workers=1, mp_context=ctx)
    return _executor


def _terminate_executor() -> None:
    """Kill worker processes so a timed-out SymPy job cannot keep running."""
    global _executor
    old = _executor
    _executor = None
    if old is None:
        return
    processes = getattr(old, "_processes", None) or {}
    for proc in list(processes.values()):
        try:
            if proc.is_alive():
                proc.terminate()
        except Exception:  # noqa: BLE001
            pass
    try:
        old.shutdown(wait=False, cancel_futures=True)
    except Exception:  # noqa: BLE001
        pass


@app.on_event("startup")
def _warmup() -> None:
    get_executor().submit(
        _verify_worker,
        (DEFAULT_TOPIC, "x**2", "2*x", None),
    ).result(timeout=10)


@app.on_event("shutdown")
def _shutdown() -> None:
    _terminate_executor()


@app.get("/healthz")
def healthz() -> dict[str, Any]:
    from verify_core import EQUATION_TOPICS, EVALUATE_TOPICS, SOLVERS, SYSTEM_TOPICS

    # Equation, evaluate and system topics are handled by their own comparison,
    # not the SOLVERS registry, so they must be listed explicitly or the
    # capability looks missing.
    return {
        "status": "ok",
        "topics": sorted(
            set(SOLVERS.keys()) | set(EQUATION_TOPICS) | set(EVALUATE_TOPICS) | set(SYSTEM_TOPICS)
        ),
    }


@app.post("/verify/derivative", response_model=VerifyResponse, dependencies=[Depends(require_verifier_key)])
def verify_derivative(body: VerifyRequest) -> VerifyResponse:
    topic = body.topic or DEFAULT_TOPIC
    fut = get_executor().submit(
        _verify_worker,
        (topic, body.question, body.answer, body.distractors),
    )
    try:
        result = fut.result(timeout=VERIFY_TIMEOUT_SEC)
    except FuturesTimeout:
        fut.cancel()
        _terminate_executor()
        return VerifyResponse(
            verified=False,
            computed_answer=None,
            error="timeout",
            rejected=None,
        )

    return VerifyResponse(
        verified=bool(result.get("verified")),
        computed_answer=result.get("computed_answer"),
        error=result.get("error"),
        rejected=result.get("rejected") or None,
    )


@app.post("/verify/answer-key", response_model=KeyResponse, dependencies=[Depends(require_verifier_key)])
def verify_answer_key(body: KeyRequest) -> KeyResponse:
    """
    Is this proposed answer KEY consistent with what SymPy derives?

    Unlike /verify/derivative this never collapses an undecidable comparison
    into a mismatch — see relate_answer_key. A timeout is `error`, not
    `distinct`, for the same reason: an unreachable verdict must never be read
    as a wrong key.
    """
    fut = get_executor().submit(
        _key_worker,
        (body.topic, body.question, body.answer),
    )
    try:
        result = fut.result(timeout=VERIFY_TIMEOUT_SEC)
    except FuturesTimeout:
        fut.cancel()
        _terminate_executor()
        return KeyResponse(relation="error", computed_answer=None, error="timeout")

    return KeyResponse(
        relation=str(result.get("relation")),
        computed_answer=result.get("computed_answer"),
        error=result.get("error"),
    )


@app.post("/compute/derivative", dependencies=[Depends(require_verifier_key)])
def compute_derivative(body: ComputeRequest) -> dict[str, Any]:
    question = body.question.strip()
    if not question:
        return {"ok": False, "error": "missing_question"}
    fut = get_executor().submit(_compute_worker, question)
    try:
        result = fut.result(timeout=VERIFY_TIMEOUT_SEC)
    except FuturesTimeout:
        fut.cancel()
        _terminate_executor()
        return {"ok": False, "error": "timeout"}
    if not result.get("ok"):
        return {"ok": False, "error": result.get("error")}
    return {"ok": True, "computed_answer": result["computed_answer"]}
