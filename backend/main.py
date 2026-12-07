import logging
import uuid
import time
import random
import re
import asyncio
import secrets
from dataclasses import dataclass, field
from typing import Dict, Any, List, Optional, Tuple
from datetime import datetime, date, timedelta

from fastapi import FastAPI, Request, Response, status, Depends
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from config import get_settings
from schemas import (
    ErrorCode,
    AppError,
    ExplainRequest,
    ExplainOutput,
    ExplainData,
    SummarizeRequest,
    SummaryOutput,
    SummaryData,
    QuizRequest,
    QuizOutput,
    QuizData,
    QuizQuestion,
    Difficulty,
    AdaptiveQuizStartRequest,
    AdaptiveQuizStartOutput,
    AdaptiveQuizQuestionOutput,
    AdaptiveQuizQuestion,
    AdaptiveQuizAnswerRequest,
    AdaptiveAnswerRecord,
    AdaptiveQuizStartData,
    AdaptiveQuizAnswerData,
    AdaptiveQuizPublicQuestion,
    AdaptiveNextAction,
    AdaptiveCompletionReason,
    adaptive_next_level,
    ResponseMeta,
    StudyPlanRequest,
    PlanOutput,
    PlanData,
    PlanDay,
    PlanSession,
    SuccessEnvelope,
)
import prompts
from gemma_service import get_gemma_service, GemmaService

settings = get_settings()

logging.basicConfig(level=settings.log_level)
logger = logging.getLogger("studyspark")

# Slowapi limiter
limiter = Limiter(key_func=get_remote_address, default_limits=[settings.rate_limit])

app = FastAPI(
    title="StudySpark AI API",
    version="1.0.0",
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
    debug=False,
)
app.state.limiter = limiter


class RequestBodyTooLarge(Exception):
    pass


class RequestBodyLimitMiddleware:
    def __init__(self, app, max_body_size: int = 64 * 1024):
        self.app = app
        self.max_body_size = max_body_size

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "POST":
            await self.app(scope, receive, send)
            return

        headers = dict(scope.get("headers", []))
        content_length = headers.get(b"content-length")
        if content_length:
            try:
                if int(content_length) > self.max_body_size:
                    await self._reject(scope, receive, send)
                    return
            except ValueError:
                pass

        received_bytes = 0

        async def limited_receive():
            nonlocal received_bytes
            message = await receive()
            if message["type"] == "http.request":
                received_bytes += len(message.get("body", b""))
                if received_bytes > self.max_body_size:
                    raise RequestBodyTooLarge()
            return message

        try:
            await self.app(scope, limited_receive, send)
        except RequestBodyTooLarge:
            await self._reject(scope, receive, send)

    async def _reject(self, scope, receive, send):
        response = JSONResponse(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            content={
                "ok": False,
                "error": {
                    "code": ErrorCode.VALIDATION_ERROR.value,
                    "message": "Request body must not exceed 64 KiB.",
                    "retryable": False,
                    "details": {"field": "request"},
                },
            },
        )
        await response(scope, receive, send)


# CORS is outermost so its headers also apply to rejected requests.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "X-Request-Id"],
    expose_headers=["X-Request-Id"],
)
app.add_middleware(RequestBodyLimitMiddleware)


# ============================================================================
# Middlewares
# ============================================================================

@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    """
    Assigns request ID, measures latency, attaches headers,
    and logs exactly one structured line per request (02-TRD §8 & NFR-12).
    Never logs raw user notes or topics at INFO.
    """
    request_id = request.headers.get("X-Request-Id") or str(uuid.uuid4())
    request.state.request_id = request_id
    start_time = time.perf_counter()

    try:
        response: Response = await call_next(request)
    except Exception as exc:
        latency_ms = int((time.perf_counter() - start_time) * 1000)
        logger.error(
            f"request_id={request_id} endpoint={request.url.path} status=500 latency_ms={latency_ms} error={exc.__class__.__name__}"
        )
        raise

    latency_ms = int((time.perf_counter() - start_time) * 1000)
    response.headers["X-Request-Id"] = request_id

    logger.info(
        f"request_id={request_id} endpoint={request.url.path} status={response.status_code} latency_ms={latency_ms}"
    )
    return response


# ============================================================================
# Exception Handlers
# ============================================================================

@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content={
            "ok": False,
            "error": {
                "code": ErrorCode.RATE_LIMITED.value,
                "message": "Too many requests. Please wait a moment and try again.",
                "retryable": True,
            },
        },
    )


@app.exception_handler(AppError)
async def app_error_handler(request: Request, exc: AppError):
    error_payload: Dict[str, Any] = {
        "code": exc.code.value,
        "message": exc.message,
        "retryable": exc.retryable,
    }
    if exc.details is not None:
        error_payload["details"] = exc.details

    return JSONResponse(
        status_code=exc.status_code,
        content={"ok": False, "error": error_payload},
    )


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request: Request, exc: RequestValidationError):
    """
    Replaces FastAPI's default 422 body with the standard StudySpark error envelope.
    """
    errors = exc.errors()
    first_err = errors[0] if errors else {}
    loc = first_err.get("loc", [])
    field_name = str(loc[-1]) if loc else "request"
    msg = first_err.get("msg", "Invalid input.")

    # Format human-friendly message if possible
    if "Value error," in msg:
        msg = msg.replace("Value error,", "").strip()

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "ok": False,
            "error": {
                "code": ErrorCode.VALIDATION_ERROR.value,
                "message": msg,
                "retryable": False,
                "details": {"field": field_name},
            },
        },
    )


@app.exception_handler(Exception)
async def generic_error_handler(request: Request, exc: Exception):
    logger.error(
        "Unhandled server error (request_id=%s, error_type=%s)",
        getattr(request.state, "request_id", "unknown"),
        type(exc).__name__,
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "ok": False,
            "error": {
                "code": ErrorCode.INTERNAL_ERROR.value,
                "message": "An unexpected error occurred. Please try again.",
                "retryable": True,
            },
        },
    )


# ============================================================================
# Endpoints (05-API-Spec §3-§7)
# ============================================================================

ADAPTIVE_QUESTION_LIMIT = 10
ADAPTIVE_SESSION_TTL_SECONDS = 1800  # 30 minutes
MAX_ADAPTIVE_SESSIONS = 500


def to_public_adaptive_question(question: AdaptiveQuizQuestion) -> AdaptiveQuizPublicQuestion:
    return AdaptiveQuizPublicQuestion(
        id=question.id,
        number=question.number,
        question=question.question,
        options=question.options,
        concept_tags=question.concept_tags,
        source_anchor=question.source_anchor,
        difficulty=question.difficulty,
        is_practice=question.is_practice,
    )


@dataclass
class PendingAdaptiveAnswer:
    answer_id: str
    question_id: str
    selected_index: int
    is_correct: bool
    explanation: str


@dataclass
class AdaptiveQuizSession:
    session_id: str
    session_nonce: str
    topic: str
    content: str
    language: str
    initial_difficulty: Difficulty
    current_question: AdaptiveQuizQuestion
    start_data: AdaptiveQuizStartData
    start_meta: ResponseMeta
    answer_history: List[AdaptiveAnswerRecord] = field(default_factory=list)
    score: int = 0
    weak_concepts: List[str] = field(default_factory=list)
    completed: bool = False
    pending_answer: Optional[PendingAdaptiveAnswer] = None
    completed_answers: Dict[str, Tuple[AdaptiveQuizAnswerData, ResponseMeta]] = field(default_factory=dict)
    last_accessed: float = field(default_factory=time.monotonic)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


class AdaptiveSessionStore:
    def __init__(self, ttl_seconds: int = ADAPTIVE_SESSION_TTL_SECONDS, max_sessions: int = MAX_ADAPTIVE_SESSIONS):
        self.ttl_seconds = ttl_seconds
        self.max_sessions = max_sessions
        self._sessions: Dict[str, AdaptiveQuizSession] = {}
        self._nonce_index: Dict[str, str] = {}
        self._guard = asyncio.Lock()

    def _prune_expired(self, now: float) -> None:
        expired_ids = [
            sid for sid, sess in self._sessions.items()
            if (now - sess.last_accessed) > self.ttl_seconds
        ]
        for sid in expired_ids:
            sess = self._sessions.pop(sid, None)
            if sess and self._nonce_index.get(sess.session_nonce) == sid:
                self._nonce_index.pop(sess.session_nonce, None)

    def _evict_oldest_if_full(self) -> None:
        while len(self._sessions) >= self.max_sessions:
            oldest_sid = min(self._sessions, key=lambda sid: self._sessions[sid].last_accessed)
            sess = self._sessions.pop(oldest_sid, None)
            if sess and self._nonce_index.get(sess.session_nonce) == oldest_sid:
                self._nonce_index.pop(sess.session_nonce, None)

    async def get_by_nonce(self, session_nonce: str) -> Optional[AdaptiveQuizSession]:
        async with self._guard:
            now = time.monotonic()
            self._prune_expired(now)
            sid = self._nonce_index.get(session_nonce)
            if not sid:
                return None
            sess = self._sessions.get(sid)
            if not sess:
                self._nonce_index.pop(session_nonce, None)
                return None
            sess.last_accessed = now
            return sess

    async def get(self, session_id: str) -> Optional[AdaptiveQuizSession]:
        async with self._guard:
            now = time.monotonic()
            self._prune_expired(now)
            sess = self._sessions.get(session_id)
            if sess:
                sess.last_accessed = now
            return sess

    async def create(self, session: AdaptiveQuizSession) -> AdaptiveQuizSession:
        async with self._guard:
            now = time.monotonic()
            self._prune_expired(now)
            existing_sid = self._nonce_index.get(session.session_nonce)
            if existing_sid and existing_sid in self._sessions:
                existing = self._sessions[existing_sid]
                existing.last_accessed = now
                return existing
            self._evict_oldest_if_full()
            session.last_accessed = now
            self._sessions[session.session_id] = session
            self._nonce_index[session.session_nonce] = session.session_id
            return session

    def reset(self) -> None:
        self._sessions.clear()
        self._nonce_index.clear()


adaptive_session_store = AdaptiveSessionStore()


def generate_adaptive_session_id() -> str:
    return f"aq_{secrets.token_hex(16)}"


def validate_quiz_topic(output: QuizOutput, content: str) -> None:
    if len(content) > 120:
        return

    ignored_words = {
        "a", "an", "and", "about", "create", "explain", "for", "from",
        "give", "make", "notes", "of", "on", "quiz", "study", "the",
        "topic", "what", "with",
    }

    def terms(value: str) -> set[str]:
        return {
            word
            for word in re.findall(r"[^\W_]+", value.casefold(), flags=re.UNICODE)
            if word not in ignored_words
        }

    expected_terms = terms(content)
    if not expected_terms:
        return

    if not expected_terms.intersection(terms(output.topic)):
        raise ValueError("Quiz topic does not match the requested study topic")

    if len(expected_terms) == 1:
        term = next(iter(expected_terms))
        for question in output.questions:
            question_text = " ".join([question.question, question.explanation])
            if term not in terms(question_text):
                raise ValueError("Quiz question does not cover the requested study topic")


def validate_adaptive_question(
    output: AdaptiveQuizQuestionOutput,
    content: str,
    expected_difficulty: Difficulty,
    target_concept: str = "",
) -> None:
    if output.difficulty != expected_difficulty:
        raise ValueError("Question difficulty does not match the backend-selected difficulty")
    if output.source_anchor.casefold() not in content.casefold():
        raise ValueError("Question source_anchor is not present in the submitted material")
    if target_concept and target_concept.casefold() not in {
        tag.casefold() for tag in output.concept_tags
    }:
        raise ValueError("Practice question does not include the targeted weak concept")


def build_adaptive_question(
    session_id: str,
    number: int,
    output: AdaptiveQuizQuestionOutput,
    is_practice: bool,
) -> AdaptiveQuizQuestion:
    options = list(output.options)
    correct_text = options[output.correct_index]
    random.shuffle(options)
    return AdaptiveQuizQuestion(
        id=f"{session_id}-q{number}",
        number=number,
        question=output.question,
        options=options,
        correct_index=options.index(correct_text),
        explanation=output.explanation,
        concept_tags=output.concept_tags,
        source_anchor=output.source_anchor,
        difficulty=output.difficulty,
        is_practice=is_practice,
    )


def aggregate_weak_concepts(records: List[AdaptiveAnswerRecord]) -> List[str]:
    totals: Dict[str, Dict[str, Any]] = {}
    for position, record in enumerate(records):
        if record.selected_index == record.correct_index:
            continue
        for concept in record.concept_tags:
            key = concept.casefold()
            current = totals.setdefault(key, {"label": concept, "count": 0, "last_seen": -1})
            current["count"] += 1
            current["last_seen"] = position
    ranked = sorted(
        totals.values(),
        key=lambda item: (-item["count"], -item["last_seen"], item["label"].casefold()),
    )
    return [item["label"] for item in ranked[:5]]


def adaptive_practice_reason(concept: str, language: str) -> str:
    if language == "hi":
        return f"आगे बढ़ने से पहले {concept} का अभ्यास करें।"
    return f"Let's practice {concept} before moving on."


def make_adaptive_answer_record(
    question: AdaptiveQuizQuestion,
    selected_index: int,
) -> AdaptiveAnswerRecord:
    return AdaptiveAnswerRecord(
        question_id=question.id,
        number=question.number,
        difficulty=question.difficulty,
        concept_tags=question.concept_tags,
        selected_index=selected_index,
        correct_index=question.correct_index,
        is_practice=question.is_practice,
    )

@app.get("/api/health")
async def health_check():
    """
    Health check endpoint per 05-API-Spec §3.
    Always fast, no model call.
    """
    current_settings = get_settings()
    return {
        "status": "ok",
        "ai_configured": current_settings.is_ai_configured,
        "model": current_settings.gemma_model,
        "version": "1.0.0",
    }


@app.post("/api/explain", response_model=SuccessEnvelope[ExplainData])
@limiter.limit(settings.rate_limit)
async def explain_topic(
    payload: ExplainRequest,
    request: Request,
    gemma: GemmaService = Depends(get_gemma_service),
):
    """
    POST /api/explain: Explain a topic for a beginner/intermediate/advanced student.
    """
    system, user = prompts.build_explain_prompt(
        topic=payload.topic,
        level=payload.level.value,
        language=payload.language.value,
    )

    output: ExplainOutput
    output, meta = await gemma.generate_json(
        system=system,
        user=user,
        output_model=ExplainOutput,
        temperature=0.4,
        max_output_tokens=1200,
        language=payload.language.value,
    )

    # Post-processing per 05-API-Spec §4: clamp key_points to 5
    clamped_key_points = [p.strip() for p in output.key_points if p.strip()][:5]

    data = ExplainData(
        title=output.title.strip(),
        explanation=output.explanation.strip(),
        example=output.example.strip(),
        key_points=clamped_key_points,
        quick_recap=output.quick_recap.strip(),
    )

    return {"ok": True, "data": data, "meta": meta}


@app.post("/api/summarize", response_model=SuccessEnvelope[SummaryData])
@limiter.limit(settings.rate_limit)
async def summarize_notes(
    payload: SummarizeRequest,
    request: Request,
    gemma: GemmaService = Depends(get_gemma_service),
):
    """
    POST /api/summarize: Summarize student notes with key terms.
    """
    system, user = prompts.build_summary_prompt(
        notes=payload.notes,
        length=payload.length.value,
        language=payload.language.value,
    )

    output: SummaryOutput
    output, meta = await gemma.generate_json(
        system=system,
        user=user,
        output_model=SummaryOutput,
        temperature=0.3,
        max_output_tokens=1000,
        language=payload.language.value,
    )

    # Post-processing per 05-API-Spec §5: clamp key_points to 7, key_terms to 6
    clamped_key_points = [p.strip() for p in output.key_points if p.strip()][:7]
    clamped_terms = output.key_terms[:6]

    data = SummaryData(
        summary=output.summary.strip(),
        key_points=clamped_key_points,
        key_terms=clamped_terms,
    )

    return {"ok": True, "data": data, "meta": meta}


@app.post("/api/quiz", response_model=SuccessEnvelope[QuizData])
@limiter.limit(settings.rate_limit)
async def generate_quiz(
    payload: QuizRequest,
    request: Request,
    gemma: GemmaService = Depends(get_gemma_service),
):
    """
    POST /api/quiz: Generate 5 multiple-choice questions with shuffled options.
    """
    system, user = prompts.build_quiz_prompt(
        content=payload.content,
        difficulty=payload.difficulty.value,
        language=payload.language.value,
    )

    output: QuizOutput
    def validate_output(value: QuizOutput) -> None:
        validate_quiz_topic(value, payload.content)

    output, meta = await gemma.generate_json(
        system=system,
        user=user,
        output_model=QuizOutput,
        temperature=0.2,
        max_output_tokens=2500,
        language=payload.language.value,
        post_validate=validate_output,
        response_mime_type="application/json",
    )

    # Post-processing per 05-API-Spec §6:
    # Truncate to 5 questions, shuffle options, remap correct_index, assign ids q1..q5
    processed_questions: List[QuizQuestion] = []
    selected_raw = output.questions[:5]

    for idx, raw_q in enumerate(selected_raw):
        q_id = f"q{idx + 1}"
        orig_options = [opt.strip() for opt in raw_q.options]
        correct_answer_text = orig_options[raw_q.correct_index]

        # Shuffle options
        shuffled_options = list(orig_options)
        random.shuffle(shuffled_options)
        new_correct_index = shuffled_options.index(correct_answer_text)

        processed_questions.append(
            QuizQuestion(
                id=q_id,
                question=raw_q.question.strip(),
                options=shuffled_options,
                correct_index=new_correct_index,
                explanation=raw_q.explanation.strip(),
            )
        )

    data = QuizData(
        topic=output.topic.strip(),
        questions=processed_questions,
    )

    return {"ok": True, "data": data, "meta": meta}


@app.post("/api/adaptive-quiz/start", response_model=SuccessEnvelope[AdaptiveQuizStartData])
@limiter.limit(settings.rate_limit)
async def start_adaptive_quiz(
    payload: AdaptiveQuizStartRequest,
    request: Request,
    gemma: GemmaService = Depends(get_gemma_service),
):
    existing = await adaptive_session_store.get_by_nonce(payload.session_nonce)
    if existing is not None:
        return {"ok": True, "data": existing.start_data, "meta": existing.start_meta}

    system, user = prompts.build_adaptive_start_prompt(
        content=payload.content,
        difficulty=payload.difficulty.value,
        language=payload.language.value,
    )

    def validate_output(output: AdaptiveQuizStartOutput) -> None:
        validate_adaptive_question(output, payload.content, payload.difficulty)

    output, meta = await gemma.generate_json(
        system=system,
        user=user,
        output_model=AdaptiveQuizStartOutput,
        temperature=0.5,
        max_output_tokens=1200,
        language=payload.language.value,
        post_validate=validate_output,
    )
    session_id = generate_adaptive_session_id()
    question = build_adaptive_question(session_id, 1, output, is_practice=False)
    data = AdaptiveQuizStartData(
        session_id=session_id,
        topic=output.topic,
        question_limit=ADAPTIVE_QUESTION_LIMIT,
        question=to_public_adaptive_question(question),
    )
    session = AdaptiveQuizSession(
        session_id=session_id,
        session_nonce=payload.session_nonce,
        topic=output.topic,
        content=payload.content,
        language=payload.language.value,
        initial_difficulty=payload.difficulty,
        current_question=question,
        start_data=data,
        start_meta=meta,
    )
    stored = await adaptive_session_store.create(session)
    return {"ok": True, "data": stored.start_data, "meta": stored.start_meta}


@app.post("/api/adaptive-quiz/answer", response_model=SuccessEnvelope[AdaptiveQuizAnswerData])
@limiter.limit(settings.rate_limit)
async def answer_adaptive_quiz(
    payload: AdaptiveQuizAnswerRequest,
    request: Request,
    gemma: GemmaService = Depends(get_gemma_service),
):
    session = await adaptive_session_store.get(payload.session_id)
    if session is None:
        raise AppError(
            code=ErrorCode.VALIDATION_ERROR,
            message="Adaptive quiz session not found or has expired. Please start a new session.",
            status_code=status.HTTP_404_NOT_FOUND,
            retryable=False,
            details={"field": "session_id", "reason": "session_expired"},
        )

    async with session.lock:
        if payload.answer_id in session.completed_answers:
            cached_data, cached_meta = session.completed_answers[payload.answer_id]
            return {"ok": True, "data": cached_data, "meta": cached_meta}

        if session.completed:
            raise AppError(
                code=ErrorCode.VALIDATION_ERROR,
                message="Adaptive quiz session has already completed.",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                retryable=False,
                details={"field": "session_id", "reason": "session_completed"},
            )

        if payload.question_id != session.current_question.id:
            raise AppError(
                code=ErrorCode.VALIDATION_ERROR,
                message="Question ID does not match the active question.",
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                retryable=False,
                details={"field": "question_id", "reason": "stale_question"},
            )

        if session.pending_answer is not None and session.pending_answer.question_id == payload.question_id:
            if session.pending_answer.answer_id != payload.answer_id and not payload.finish:
                raise AppError(
                    code=ErrorCode.VALIDATION_ERROR,
                    message="An answer for this question is already pending.",
                    status_code=status.HTTP_409_CONFLICT,
                    retryable=False,
                    details={"field": "answer_id"},
                )
            is_correct = session.pending_answer.is_correct
            explanation = session.pending_answer.explanation
        else:
            current_record = make_adaptive_answer_record(
                session.current_question,
                payload.selected_index,
            )
            is_correct = current_record.selected_index == current_record.correct_index
            explanation = session.current_question.explanation
            session.answer_history.append(current_record)
            session.score = sum(
                record.selected_index == record.correct_index
                for record in session.answer_history
            )
            session.weak_concepts = aggregate_weak_concepts(session.answer_history)
            session.pending_answer = PendingAdaptiveAnswer(
                answer_id=payload.answer_id,
                question_id=payload.question_id,
                selected_index=payload.selected_index,
                is_correct=is_correct,
                explanation=explanation,
            )

        records = session.answer_history
        difficulty_history = [record.difficulty for record in records]

        if len(records) >= ADAPTIVE_QUESTION_LIMIT:
            next_action = AdaptiveNextAction.COMPLETE
            completion_reason = AdaptiveCompletionReason.QUESTION_LIMIT
        elif payload.finish:
            next_action = AdaptiveNextAction.COMPLETE
            completion_reason = AdaptiveCompletionReason(
                payload.finish_reason or AdaptiveCompletionReason.USER_STOPPED.value
            )
        else:
            next_action = (
                AdaptiveNextAction.CONTINUE
                if is_correct
                else AdaptiveNextAction.PRACTICE
            )
            completion_reason = None

        practice_reason = None
        next_public_question = None
        if next_action != AdaptiveNextAction.COMPLETE:
            next_difficulty, is_practice = adaptive_next_level(
                session.current_question.difficulty,
                is_correct,
                session.current_question.is_practice,
            )
            target_concept = session.weak_concepts[0] if is_practice and session.weak_concepts else ""
            practice_reason = (
                adaptive_practice_reason(target_concept, session.language)
                if target_concept
                else None
            )
            system, user = prompts.build_adaptive_answer_prompt(
                content=session.content,
                current_question=session.current_question.model_dump(mode="json"),
                selected_index=session.pending_answer.selected_index,
                answer_history=[record.model_dump(mode="json") for record in records],
                next_difficulty=next_difficulty.value,
                target_concept=target_concept,
                is_practice=is_practice,
                language=session.language,
            )

            def validate_output(output: AdaptiveQuizQuestionOutput) -> None:
                validate_adaptive_question(
                    output,
                    session.content,
                    next_difficulty,
                    target_concept,
                )

            output, meta = await gemma.generate_json(
                system=system,
                user=user,
                output_model=AdaptiveQuizQuestionOutput,
                temperature=0.5,
                max_output_tokens=1000,
                language=session.language,
                post_validate=validate_output,
            )
            next_question = build_adaptive_question(
                session.session_id,
                len(records) + 1,
                output,
                is_practice=is_practice,
            )
            session.current_question = next_question
            session.pending_answer = None
            next_public_question = to_public_adaptive_question(next_question)
        else:
            session.completed = True
            session.pending_answer = None
            meta = ResponseMeta(
                model=settings.gemma_model,
                language=session.language,
                latency_ms=0,
                attempts=0,
            )

        data = AdaptiveQuizAnswerData(
            session_id=session.session_id,
            topic=session.topic,
            question_limit=ADAPTIVE_QUESTION_LIMIT,
            answered_count=len(records),
            score=session.score,
            difficulty_history=difficulty_history,
            weak_concepts=list(session.weak_concepts),
            is_correct=is_correct,
            explanation=explanation,
            next_action=next_action,
            practice_reason=practice_reason,
            question=next_public_question,
            completion_reason=completion_reason,
        )
        session.completed_answers[payload.answer_id] = (data, meta)
        return {"ok": True, "data": data, "meta": meta}


MIN_PLAN_SESSION_MINUTES = 5
MAX_PLAN_SESSION_MINUTES = 240


def enforce_daily_budget(
    sessions: List[PlanSession],
    daily_minutes: int,
) -> Tuple[List[PlanSession], bool]:
    """
    Strictly enforce sum(session.minutes) <= daily_minutes.
    Proportionally redistributes durations while preserving positive >= 5 min
    sessions, and drops lowest-priority (trailing) sessions only if needed.
    """
    if not sessions:
        return [], False

    total_minutes = sum(s.minutes for s in sessions)
    if total_minutes <= daily_minutes:
        return sessions, False

    max_sessions = max(0, daily_minutes // MIN_PLAN_SESSION_MINUTES)
    trimmed = len(sessions) > max_sessions
    kept = list(sessions[:max_sessions]) if trimmed else list(sessions)
    if not kept:
        return [], True

    base_total = len(kept) * MIN_PLAN_SESSION_MINUTES
    distributable = daily_minutes - base_total
    weights = [max(1, s.minutes) for s in kept]
    total_weight = sum(weights)

    extras = [(distributable * w) // total_weight for w in weights]
    remainder = distributable - sum(extras)

    if remainder > 0:
        # Deterministic largest-remainder distribution (tie-break by earlier index)
        order = sorted(
            range(len(kept)),
            key=lambda i: (-((distributable * weights[i]) % total_weight), i),
        )
        for idx in order[:remainder]:
            extras[idx] += 1

    adjusted: List[PlanSession] = []
    for i, sess in enumerate(kept):
        minutes = min(MAX_PLAN_SESSION_MINUTES, MIN_PLAN_SESSION_MINUTES + extras[i])
        adjusted.append(
            PlanSession(
                id=sess.id,
                subject=sess.subject,
                topic=sess.topic,
                minutes=minutes,
                activity=sess.activity,
            )
        )
    return adjusted, trimmed


@app.post("/api/study-plan", response_model=SuccessEnvelope[PlanData])
@limiter.limit(settings.rate_limit)
async def generate_study_plan(
    payload: StudyPlanRequest,
    request: Request,
    gemma: GemmaService = Depends(get_gemma_service),
):
    """
    POST /api/study-plan: Generate personalized study plan across horizon days.
    """

    # Pre-processing per 05-API-Spec §7
    start_d = (
        datetime.strptime(payload.start_date, "%Y-%m-%d").date()
        if payload.start_date
        else date.today()
    )

    # Calculate horizon days & truncated flag
    deadlines = [
        datetime.strptime(s.deadline, "%Y-%m-%d").date()
        for s in payload.subjects
        if s.deadline
    ]

    if deadlines:
        latest_deadline = max(deadlines)
        raw_span = (latest_deadline - start_d).days + 1
        horizon_days = min(14, raw_span)
        truncated = raw_span > 14
    else:
        horizon_days = 7
        truncated = False

    daily_minutes = int(payload.daily_hours * 60)

    # Build subject lines and detail text
    subject_lines_list = []
    subject_detail_list = []
    subject_deadlines_map = {}

    for s in payload.subjects:
        subject_deadlines_map[s.name.lower()] = (
            datetime.strptime(s.deadline, "%Y-%m-%d").date() if s.deadline else None
        )
        if s.deadline:
            dl_day = (datetime.strptime(s.deadline, "%Y-%m-%d").date() - start_d).days + 1
            subject_lines_list.append(f"- {s.name} (deadline_day {dl_day})")
        else:
            subject_lines_list.append(f"- {s.name} (no deadline)")

        detail = f"- {s.name}: {s.topics or 'General revision and practice'}"
        subject_detail_list.append(detail)

    subject_lines = "\n".join(subject_lines_list)
    subjects_detail = "\n".join(subject_detail_list)

    system, user = prompts.build_plan_prompt(
        horizon_days=horizon_days,
        daily_minutes=daily_minutes,
        subject_lines=subject_lines,
        subjects_detail=subjects_detail,
        language=payload.language.value,
    )

    output: PlanOutput
    output, meta = await gemma.generate_json(
        system=system,
        user=user,
        output_model=PlanOutput,
        temperature=0.5,
        max_output_tokens=3500,
        language=payload.language.value,
    )

    # Post-processing per 05-API-Spec §7:
    # 1. Check subject coverage
    scheduled_subject_names = set()
    for day_obj in output.days:
        for sess in day_obj.sessions:
            scheduled_subject_names.add(sess.subject.strip().lower())

    missing_subjects = [
        s.name for s in payload.subjects if s.name.lower() not in scheduled_subject_names
    ]

    # Tips: clamped to 3-5 strings; add note if any subject was missing
    tips_list = [t.strip() for t in output.tips if t.strip()][:5]
    if missing_subjects:
        tips_list.append(
            f"Note: Could not schedule all topics for {', '.join(missing_subjects)} within the available time."
        )
        tips_list = tips_list[:5]
    # 2. Map day objects (merge duplicate days, drop out-of-range days, fill rest days)
    days_by_num: Dict[int, List[PlanSession]] = {}
    for day_obj in output.days:
        if 1 <= day_obj.day <= horizon_days:
            day_sessions = days_by_num.setdefault(day_obj.day, [])
            day_date = start_d + timedelta(days=day_obj.day - 1)

            for sess in day_obj.sessions:
                # Drop session if subject has a deadline earlier than this day's date
                sub_deadline = subject_deadlines_map.get(sess.subject.strip().lower())
                if sub_deadline is not None and sub_deadline < day_date:
                    logger.info("Dropping a plan session after its subject deadline (day=%s)", day_obj.day)
                    continue

                session_id = f"d{day_obj.day}-s{len(day_sessions) + 1}"
                day_sessions.append(
                    PlanSession(
                        id=session_id,
                        subject=sess.subject.strip(),
                        topic=sess.topic.strip(),
                        minutes=max(MIN_PLAN_SESSION_MINUTES, min(MAX_PLAN_SESSION_MINUTES, sess.minutes)),
                        activity=sess.activity,
                    )
                )

    processed_days: List[PlanDay] = []
    any_trimmed = False
    for d_num in range(1, horizon_days + 1):
        d_date_str = (start_d + timedelta(days=d_num - 1)).isoformat()
        raw_sessions = days_by_num.get(d_num, [])
        sessions, trimmed = enforce_daily_budget(raw_sessions, daily_minutes)
        if trimmed:
            any_trimmed = True

        processed_days.append(
            PlanDay(
                day=d_num,
                date=d_date_str,
                sessions=sessions,
            )
        )

    if any_trimmed:
        tips_list.append(
            "Some lower-priority sessions were trimmed to stay within your daily study-time limit."
        )
        tips_list = tips_list[:5]

    data = PlanData(
        summary=output.summary.strip(),
        horizon_days=horizon_days,
        truncated=truncated,
        days=processed_days,
        tips=tips_list,
    )

    return {"ok": True, "data": data, "meta": meta}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
