# StudySpark AI

> Learn Smarter, Not Harder.

StudySpark AI is a student-focused AI study companion built with a Vite + React frontend, a FastAPI backend, and Gemma 4 via the Gemini API. Its flagship **Adaptive Quiz** turns any topic or set of class notes into a personalized, difficulty-adjusting practice loop—alongside tools to explain topics, summarize notes, generate fixed five-question quizzes, and build deadline-aware study plans.

---

## Flagship Feature: Adaptive Quiz

Unlike static quizzes that serve a fixed list of questions, **Adaptive Quiz** dynamically adapts to each student's performance in real time:

- **Dynamic Difficulty Loop:** Starts at the chosen difficulty (`easy`, `medium`, or `hard`). Correct non-practice answers step difficulty up; incorrect answers step difficulty down and trigger a targeted practice question.
- **Weak-Concept Targeting:** Tracks missed `concept_tags` across the session and prioritizes the most frequent (and most recent) weak concept for focused practice before moving on.
- **Source-Grounded Questions:** Every question includes a verbatim `source_anchor` from the student's submitted topic or notes, validated server-side.
- **Server-Authoritative & Cheat-Resistant:**
  - Active questions never expose `correct_index` or `explanation` to the browser before submission.
  - All scoring, difficulty transitions, weak-concept aggregation, and question-ID sequencing are computed exclusively on the backend.
- **Resilient & Idempotent:**
  - Start retries reuse `session_nonce` without re-calling the model.
  - Answer submissions use a UUID `answer_id` idempotency key and per-session `asyncio.Lock` to prevent duplicate or concurrent double-counting.
  - If next-question generation fails, the pending answer is preserved so the student can safely retry or finish with their current score.
- **Privacy-First History:** Only a sanitized session summary (`session_id`, `score`, `answered_count`, `difficulty_history`, `weak_concepts`, `completion_reason`) is saved to `localStorage`—never raw notes, questions, or answers.

---

## All Features

- **Adaptive Quiz (Flagship)** — Up to 10 sequential questions with real-time difficulty adaptation, weak-concept practice, and sanitized summary history.
- **Explain a Topic** — Clear explanations tailored to `beginner`, `intermediate`, or `advanced` learners, with a real-life example, key takeaways, and a one-line recap.
- **Summarize Notes** — Distill pasted notes into a concise summary, core points, and key vocabulary without adding outside facts.
- **Generate Quiz** — Create a fixed five-question MCQ quiz with shuffled options and answer explanations.
- **Generate Study Plan** — Build a realistic daily timetable (up to 14 days) balanced around subject deadlines and available study hours, with session check-offs.
- **Study History & Accessibility** — Local-only history (up to 50 entries) with score stats, English and Hindi (`हिन्दी`) support, light/dark/system themes, keyboard navigation, and mobile-friendly layouts.

---

## Architecture

```text
Browser (Vite + React + Tailwind)
  ├─ UI, theme, language, and localStorage history
  └─ Calls backend only through frontend/src/services/api.js
          │
          ▼  HTTP + JSON ({ ok, data, meta } / { ok: false, error })
FastAPI Backend (single-process)
  ├─ Request validation, 64 KiB body limit, CORS, and rate limiting
  ├─ Prompt assembly and Gemma 4 calls via google-genai SDK
  ├─ Output validation, post-processing, and single repair retry
  └─ Bounded in-memory Adaptive Quiz session store (30-min TTL, 500-session cap)
          │
          ▼
Gemini API / Gemma 4
```

**Storage & Deployment Note:**
- No application database or user accounts. Study history, quiz scores, plan progress, and settings live in browser `localStorage` only.
- Adaptive Quiz sessions are stored in backend process memory (30-minute inactivity TTL, 500-session cap); they require a single backend worker/process and are lost on server restart.

---

## Local Setup

Use two terminals from the repository root.

### 1) Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Add your `GEMINI_API_KEY` to `backend\.env`, then start the server:

```powershell
uvicorn main:app --reload --port 8000
```

- Health check: `http://localhost:8000/api/health`
- API docs (development only): `http://localhost:8000/docs`

### 2) Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open `http://localhost:5173`.

`frontend/.env.example` defaults to `VITE_USE_MOCKS=true` for offline UI demos. Set `VITE_USE_MOCKS=false` to use live backend responses.

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default | Description |
|---|---|---|
| `GEMINI_API_KEY` | empty | Gemini API key (server-side only, never expose in `VITE_*`) |
| `GEMMA_MODEL` | `gemma-4-26b-a4b-it` | Gemma model ID |
| `INFERENCE_PROVIDER` | `gemini_api` | AI provider |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | Comma-separated CORS origins |
| `RATE_LIMIT` | `20/minute` | Request limit per client IP |
| `MODEL_TIMEOUT_SECONDS` | `75` | Timeout per model call |
| `LOG_LEVEL` | `INFO` | Backend log level |
| `APP_ENV` | `development` | `development` or `production` |

### Frontend (`frontend/.env`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000` | Backend base URL |
| `VITE_USE_MOCKS` | `true` | Enable development mock fixtures |

---

## API Overview

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Check backend and AI configuration status |
| `POST` | `/api/adaptive-quiz/start` | Start a server-authoritative adaptive quiz session |
| `POST` | `/api/adaptive-quiz/answer` | Submit an answer (`answer_id` idempotent) and advance or finish |
| `POST` | `/api/explain` | Explain a topic |
| `POST` | `/api/summarize` | Summarize pasted notes |
| `POST` | `/api/quiz` | Generate a five-question MCQ quiz |
| `POST` | `/api/study-plan` | Generate a day-by-day study plan |

---

## Verification

Run backend tests:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

Run frontend tests and production build:

```powershell
cd frontend
npm test
npm run build
```

---

## Project Layout

```text
StudySparkAI/
├── backend/
│   ├── main.py
│   ├── config.py
│   ├── schemas.py
│   ├── prompts.py
│   ├── gemma_service.py
│   ├── requirements.txt
│   ├── .env.example
│   └── tests/
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   └── services/
│   ├── tests/
│   ├── package.json
│   ├── vercel.json
│   └── .env.example
├── docs/
│   └── spec/
├── AGENTS.md
└── README.md
```
