# Faraz AI Career Assistant

Faraz AI is a recruiter-facing portfolio assistant. Visitors can ask about Faraz's experience and projects, or paste a role description for a grounded fit analysis.

## UI features

- Identity-first welcome screen with role, location, and direct resume, GitHub, LinkedIn, and email links.
- Featured job-description match flow and quick question prompts.
- Responsive conversation UI with streamed answers, resume source citations, retry and stop controls, and a jump-to-latest affordance.
- Searchable, date-grouped conversation history with local rename controls and confirmed deletion.
- Light and dark themes, keyboard shortcuts, reduced-motion support, and a mobile navigation drawer.
- The resume download is served from `frontend/Faraz_Ali_Resume_BEST.pdf`; replace it when updating `backend/Faraz_Ali_Resume_BEST.pdf`.

### Screenshots

| Welcome — desktop | Welcome — mobile |
| --- | --- |
| ![Faraz AI desktop welcome screen](./docs/screenshots/faraz-ai-desktop.png) | ![Faraz AI mobile welcome screen](./docs/screenshots/faraz-ai-mobile.png) |

## Architecture

- `frontend/`: static HTML, CSS, and JavaScript; no frontend build step or framework.
- `backend/main.py`: FastAPI API, Groq integration, profile/source loading, rate limiting, and SQLite persistence.
- `p-resume/faraz_ai_agent_profile.json`: deterministic source of truth used by the backend. Requests no longer parse the PDF with an LLM.
- `backend/chats.sqlite3`: created automatically for persisted conversations; ignored by Git.

The backend sends profile data and the user's question or job description to Groq. Set `GROQ_API_KEY` in `.env` for local development or as an environment variable in deployment. `GROQ_MODEL` optionally overrides the default `openai/gpt-oss-20b`.

## Run locally

Install dependencies once:

```powershell
python -m pip install -r requirements.txt
```

In PowerShell terminal 1, start the backend from the repository root:

```powershell
python -m uvicorn backend.main:app --reload
```

In terminal 2, start the static frontend:

```powershell
python -m http.server 5500 --directory frontend
```

Open <http://localhost:5500>. The API health check is at <http://127.0.0.1:8000/health>.

## API

- `GET /health` checks that the structured profile is available.
- `POST /chat/stream` streams a response as Server-Sent Events. Request: `{"question":"...","conversation_id":"<UUID>"}`.
- `POST /chat` is a non-streaming equivalent.
- `POST /match` compares a job description. Request: `{"job_description":"...","conversation_id":"<UUID>"}`.
- `GET /chats?ids=<UUID>` restores only the conversation IDs the browser already knows.
- `DELETE /chats/<UUID>` deletes a conversation.

Chat and match responses include profile-section sources. Confidence is a simple source-coverage indicator, not a statistically calibrated probability. The server stores questions, answers, and sources in SQLite. Conversation UUIDs act as unguessable access IDs; do not share them. Deleting a conversation removes its messages.

The in-memory IP rate limiter allows 20 requests per minute per backend process. It is suitable for a small demo, not a multi-worker deployment or a substitute for an edge/API-gateway limiter. Configure `CORS_ORIGINS` as a comma-separated list when hosting the frontend on a different origin.

## Docker

Build and run the backend from the repository root:

```powershell
docker build -t faraz-ai .
docker run --rm -p 8000:8000 -v faraz-ai-data:/data -e DATABASE_PATH=/data/chats.sqlite3 -e GROQ_API_KEY=your_key -e CORS_ORIGINS=http://localhost:5500 faraz-ai
```

The named volume persists SQLite data. The frontend can be served as static files by Vercel, Netlify, or a static web server; set `API_BASE` near the top of `frontend/app.js` to the deployed API origin before deployment.

## Tests and evaluation

Install the test dependency, then run the API unit tests without a Groq key:

```powershell
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
```

GitHub Actions runs the unit test suite on pushes and pull requests. The tests cover profile loading, source validation, SQLite history, request validation, streaming, matching, and rate limiting.

For the 30-case model-backed evaluation suite, start the backend with `GROQ_API_KEY` configured and run:

```powershell
python scripts/run_evals.py
```

This makes real model calls and reports expected-source recall, refusal rate for unknown/off-topic prompts, and overall case pass rate. These are evidence checks, not a human-rated semantic accuracy score.

## Operational notes

- Keep `p-resume/faraz_ai_agent_profile.json` up to date; the running service does not parse the PDF.
- Source IDs from model output are checked against known profile sections.
- The job-description matcher treats pasted text as untrusted and returns matching skills, gaps/unknowns, relevant projects, and sources.
- The rate limiter and request metrics are process-local. Use shared infrastructure for multi-worker hosting.
- Conversation rename is a browser-local display preference; deletion uses the existing API. Chat history remains stored by the backend.
