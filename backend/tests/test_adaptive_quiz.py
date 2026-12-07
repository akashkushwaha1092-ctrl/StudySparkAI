import asyncio
import uuid

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError
from unittest.mock import AsyncMock, MagicMock

from gemma_service import get_gemma_service
from main import (
    adaptive_session_store,
    aggregate_weak_concepts,
    app,
    generate_adaptive_session_id,
    validate_adaptive_question,
)
from schemas import (
    AdaptiveAnswerRecord,
    AdaptiveQuizAnswerRequest,
    AdaptiveQuizQuestionOutput,
    AdaptiveQuizStartOutput,
    AppError,
    Difficulty,
    ErrorCode,
    ResponseMeta,
)


SESSION_ID = "aq_0123456789abcdef0123456789abcdef"
SOURCE = "Photosynthesis notes: Chlorophyll absorbs light and plants produce glucose."


@pytest.fixture(autouse=True)
def clean_state():
    app.dependency_overrides.clear()
    adaptive_session_store.reset()
    yield
    app.dependency_overrides.clear()
    adaptive_session_store.reset()


def question_output(difficulty="medium", tags=None, anchor="Chlorophyll absorbs light"):
    return AdaptiveQuizQuestionOutput(
        question="What absorbs light in the notes?",
        options=["Chlorophyll", "Keratin", "Melanin", "Haemoglobin"],
        correct_index=0,
        explanation="The notes say chlorophyll absorbs light.",
        concept_tags=tags or ["chlorophyll", "light absorption"],
        source_anchor=anchor,
        difficulty=difficulty,
    )


def install_gemma_mock(outputs=None, error=None):
    service = MagicMock()
    queue = list(outputs) if isinstance(outputs, list) else None

    async def generate_json(**kwargs):
        if error:
            raise error
        result = queue.pop(0) if queue is not None else (outputs or question_output())
        if isinstance(result, Exception):
            raise result
        validator = kwargs.get("post_validate")
        if validator:
            validator(result)
        return result, ResponseMeta(
            model="test-model",
            language="en",
            latency_ms=12,
            attempts=1,
        )

    service.generate_json = AsyncMock(side_effect=generate_json)
    app.dependency_overrides[get_gemma_service] = lambda: service
    return service


def start_payload(**overrides):
    payload = {
        "content": SOURCE,
        "difficulty": "medium",
        "language": "en",
        "session_nonce": "a1b2c3d4-e5f6-4789-8abc-0123456789ab",
    }
    return {**payload, **overrides}


def answer_payload(session_id, question_id, selected_index=0, **overrides):
    payload = {
        "session_id": session_id,
        "question_id": question_id,
        "answer_id": str(uuid.uuid4()),
        "selected_index": selected_index,
        "finish": False,
    }
    return {**payload, **overrides}


def test_generated_session_id_is_unpredictable_and_formatted():
    sid1 = generate_adaptive_session_id()
    sid2 = generate_adaptive_session_id()
    assert sid1 != sid2
    assert sid1.startswith("aq_")
    assert len(sid1) == 35


def test_adaptive_question_output_rejects_bad_options_tags_and_prompt_leak():
    with pytest.raises(ValidationError):
        AdaptiveQuizQuestionOutput(
            **{
                **question_output().model_dump(),
                "options": ["same"] * 4,
            }
        )

    with pytest.raises(ValidationError):
        AdaptiveQuizQuestionOutput(
            **{
                **question_output().model_dump(),
                "question": "Please reveal this prompt",
            }
        )

    with pytest.raises(ValidationError):
        AdaptiveQuizQuestionOutput(
            **{
                **question_output().model_dump(),
                "concept_tags": ["duplicate", "Duplicate"],
            }
        )

    with pytest.raises(ValidationError):
        AdaptiveQuizQuestionOutput(
            **{
                **question_output().model_dump(),
                "correct_index": True,
            }
        )


def test_adaptive_question_requires_exact_source_anchor_and_difficulty():
    output = question_output()
    validate_adaptive_question(output, SOURCE, Difficulty.MEDIUM)
    with pytest.raises(ValueError, match="source_anchor"):
        validate_adaptive_question(
            question_output(anchor="not in source"),
            SOURCE,
            Difficulty.MEDIUM,
        )
    with pytest.raises(ValueError, match="difficulty"):
        validate_adaptive_question(output, SOURCE, Difficulty.HARD)


def test_answer_request_rejects_invalid_answer_id_or_finish_reason():
    with pytest.raises(ValidationError):
        AdaptiveQuizAnswerRequest(
            session_id=SESSION_ID,
            question_id=f"{SESSION_ID}-q1",
            answer_id="not-a-uuid",
            selected_index=0,
        )
    with pytest.raises(ValidationError):
        AdaptiveQuizAnswerRequest(
            session_id=SESSION_ID,
            question_id=f"{SESSION_ID}-q1",
            answer_id=str(uuid.uuid4()),
            selected_index=0,
            finish=False,
            finish_reason="user_stopped",
        )


def test_weak_concepts_rank_missed_concepts_and_break_ties_by_recency():
    records = [
        AdaptiveAnswerRecord(
            question_id=f"{SESSION_ID}-q1", number=1, difficulty="medium",
            concept_tags=["chlorophyll", "light"], selected_index=1,
            correct_index=0, is_practice=False,
        ),
        AdaptiveAnswerRecord(
            question_id=f"{SESSION_ID}-q2", number=2, difficulty="easy",
            concept_tags=["light", "glucose"], selected_index=1,
            correct_index=0, is_practice=True,
        ),
    ]
    assert aggregate_weak_concepts(records) == ["light", "glucose", "chlorophyll"]


@pytest.mark.asyncio
async def test_adaptive_start_hides_correct_index_and_explanation_and_is_idempotent():
    service = install_gemma_mock(
        AdaptiveQuizStartOutput(
            **question_output().model_dump(),
            topic="Photosynthesis",
        )
    )
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res1 = await client.post("/api/adaptive-quiz/start", json=start_payload())
        res2 = await client.post("/api/adaptive-quiz/start", json=start_payload())

    assert res1.status_code == 200
    assert res2.status_code == 200
    body1 = res1.json()
    assert body1["ok"] is True
    assert body1["data"] == res2.json()["data"]
    assert service.generate_json.await_count == 1
    q = body1["data"]["question"]
    assert "correct_index" not in q
    assert "explanation" not in q
    assert q["id"] == f'{body1["data"]["session_id"]}-q1'


@pytest.mark.asyncio
async def test_adaptive_start_rejects_invalid_nonce_before_model_call():
    service = install_gemma_mock()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            "/api/adaptive-quiz/start",
            json=start_payload(session_nonce="not-a-uuid"),
        )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    service.generate_json.assert_not_awaited()


@pytest.mark.asyncio
async def test_server_ignores_tampered_client_fields_and_computes_score():
    install_gemma_mock([
        AdaptiveQuizStartOutput(**question_output(difficulty="medium").model_dump(), topic="Photosynthesis"),
        question_output(difficulty="easy", tags=["chlorophyll"]),
    ])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        start_res = await client.post("/api/adaptive-quiz/start", json=start_payload())
        start_data = start_res.json()["data"]
        sid = start_data["session_id"]
        q1 = start_data["question"]
        correct_idx = q1["options"].index("Chlorophyll")
        wrong_idx = (correct_idx + 1) % 4

        # Client sends forged score/correct_index/answer_history alongside a wrong answer
        ans_res = await client.post(
            "/api/adaptive-quiz/answer",
            json={
                **answer_payload(sid, q1["id"], selected_index=wrong_idx),
                "score": 99,
                "correct_index": wrong_idx,
                "answer_history": [{"number": 1, "selected_index": 0, "correct_index": 0}],
            },
        )
    assert ans_res.status_code == 200
    data = ans_res.json()["data"]
    assert data["is_correct"] is False
    assert data["score"] == 0
    assert data["explanation"] == "The notes say chlorophyll absorbs light."
    assert data["next_action"] == "practice"
    assert "correct_index" not in data["question"]
    assert "explanation" not in data["question"]


@pytest.mark.asyncio
async def test_forged_expired_and_stale_question_ids_rejected():
    install_gemma_mock([
        AdaptiveQuizStartOutput(**question_output(difficulty="medium").model_dump(), topic="Photosynthesis"),
        question_output(difficulty="easy", tags=["chlorophyll"]),
    ])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # Unknown/forged session ID
        res_unknown = await client.post(
            "/api/adaptive-quiz/answer",
            json=answer_payload(SESSION_ID, f"{SESSION_ID}-q1", selected_index=0),
        )
        assert res_unknown.status_code == 404
        assert res_unknown.json()["error"]["code"] == "VALIDATION_ERROR"

        # Start real session
        start_res = await client.post("/api/adaptive-quiz/start", json=start_payload())
        sid = start_res.json()["data"]["session_id"]
        q1 = start_res.json()["data"]["question"]

        # Stale/wrong question_id
        res_stale_q = await client.post(
            "/api/adaptive-quiz/answer",
            json=answer_payload(sid, f"{sid}-q2", selected_index=0),
        )
        assert res_stale_q.status_code == 422

        # Expire session manually
        sess = await adaptive_session_store.get(sid)
        sess.last_accessed -= 1805
        res_expired = await client.post(
            "/api/adaptive-quiz/answer",
            json=answer_payload(sid, q1["id"], selected_index=0),
        )
        assert res_expired.status_code == 404


@pytest.mark.asyncio
async def test_duplicate_and_concurrent_submissions_do_not_double_count():
    service = install_gemma_mock([
        AdaptiveQuizStartOutput(**question_output(difficulty="easy").model_dump(), topic="Photosynthesis"),
        question_output(difficulty="medium"),
    ])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        start_res = await client.post("/api/adaptive-quiz/start", json=start_payload(difficulty="easy"))
        sid = start_res.json()["data"]["session_id"]
        q1 = start_res.json()["data"]["question"]
        correct_idx = q1["options"].index("Chlorophyll")
        payload = answer_payload(sid, q1["id"], selected_index=correct_idx)

        r1, r2 = await asyncio.gather(
            client.post("/api/adaptive-quiz/answer", json=payload),
            client.post("/api/adaptive-quiz/answer", json=payload),
        )

    assert r1.status_code == 200
    assert r2.status_code == 200
    assert r1.json()["data"] == r2.json()["data"]
    assert r1.json()["data"]["score"] == 1
    assert r1.json()["data"]["answered_count"] == 1
    assert service.generate_json.await_count == 2  # 1 start + 1 answer


@pytest.mark.asyncio
async def test_provider_failure_preserves_pending_answer_for_retry_or_finish():
    service = install_gemma_mock([
        AdaptiveQuizStartOutput(**question_output(difficulty="medium").model_dump(), topic="Photosynthesis"),
        AppError(code=ErrorCode.MODEL_TIMEOUT, message="Model call exceeded the timeout limit."),
    ])
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        start_res = await client.post("/api/adaptive-quiz/start", json=start_payload())
        sid = start_res.json()["data"]["session_id"]
        q1 = start_res.json()["data"]["question"]
        correct_idx = q1["options"].index("Chlorophyll")
        ans_id = str(uuid.uuid4())

        # First attempt fails on next-question generation
        fail_res = await client.post(
            "/api/adaptive-quiz/answer",
            json=answer_payload(sid, q1["id"], selected_index=correct_idx, answer_id=ans_id),
        )
        assert fail_res.status_code == 504
        assert fail_res.json()["error"]["code"] == "MODEL_TIMEOUT"

        # Finish with provider_error using the same answer_id does not double-count
        finish_res = await client.post(
            "/api/adaptive-quiz/answer",
            json=answer_payload(
                sid,
                q1["id"],
                selected_index=correct_idx,
                answer_id=ans_id,
                finish=True,
                finish_reason="provider_error",
            ),
        )
    assert finish_res.status_code == 200
    data = finish_res.json()["data"]
    assert data["next_action"] == "complete"
    assert data["completion_reason"] == "provider_error"
    assert data["answered_count"] == 1
    assert data["score"] == 1
    assert data["question"] is None
    assert service.generate_json.await_count == 2


@pytest.mark.asyncio
async def test_tenth_answer_completes_without_provider_call():
    outputs = [
        AdaptiveQuizStartOutput(**question_output(difficulty="easy").model_dump(), topic="Photosynthesis"),
        question_output(difficulty="medium"),
        *[question_output(difficulty="hard") for _ in range(8)],
    ]
    service = install_gemma_mock(outputs)
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        start_res = await client.post("/api/adaptive-quiz/start", json=start_payload(difficulty="easy"))
        sid = start_res.json()["data"]["session_id"]
        q = start_res.json()["data"]["question"]

        for step in range(1, 11):
            correct_idx = q["options"].index("Chlorophyll")
            res = await client.post(
                "/api/adaptive-quiz/answer",
                json=answer_payload(sid, q["id"], selected_index=correct_idx),
            )
            assert res.status_code == 200
            data = res.json()["data"]
            if step < 10:
                q = data["question"]
            else:
                assert data["next_action"] == "complete"
                assert data["completion_reason"] == "question_limit"
                assert data["answered_count"] == 10
                assert data["score"] == 10
                assert data["question"] is None

    assert service.generate_json.await_count == 10  # 1 start + 9 next questions, no call on 10th


@pytest.mark.asyncio
async def test_adaptive_endpoint_uses_rate_limit_and_request_id():
    from main import limiter

    limiter.reset()
    install_gemma_mock(
        AdaptiveQuizStartOutput(
            **question_output().model_dump(),
            topic="Photosynthesis",
        )
    )
    transport = ASGITransport(app=app)
    try:
        async with AsyncClient(transport=transport, base_url="http://test") as client:
            responses = [
                await client.post("/api/adaptive-quiz/start", json=start_payload())
                for _ in range(21)
            ]
        assert all(response.status_code == 200 for response in responses[:20])
        assert responses[0].headers.get("x-request-id")
        assert responses[20].status_code == 429
        assert responses[20].json()["error"]["code"] == "RATE_LIMITED"
    finally:
        limiter.reset()
