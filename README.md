# Cursor Cloud Agent API - Next.js TypeScript Sample

A minimal Next.js App Router sample for the Cursor Cloud Agents API v1.

It covers:

- API key check with `GET /v1/me`
- list models with `GET /v1/models`
- create an agent and initial run with `POST /v1/agents`
- list agents with `GET /v1/agents`
- get agent metadata with `GET /v1/agents/{id}`
- trigger a follow-up run with `POST /v1/agents/{id}/runs`
- list runs with `GET /v1/agents/{id}/runs`
- check run status with `GET /v1/agents/{id}/runs/{runId}`
- cancel a run with `POST /v1/agents/{id}/runs/{runId}/cancel`
- stream a run with `GET /v1/agents/{id}/runs/{runId}/stream`
- list artifacts with `GET /v1/agents/{id}/artifacts`
- download artifact bytes via proxy with `GET /api/cursor/agents/{id}/artifacts/download?path=...`
- fetch artifact text content for in-app previews with `GET /api/cursor/agents/{id}/artifacts/content?path=...`

## Setup

```bash
npm install
cp .env.example .env.local
# edit .env.local and set CURSOR_API_KEY
npm run dev
```

Open http://localhost:3000.

## Important notes

- Keep `CURSOR_API_KEY` server-side only. Do not expose it as `NEXT_PUBLIC_CURSOR_API_KEY`.
- The sample uses Bearer auth. Cursor's docs say the API accepts both Basic and Bearer authentication.
- Creating an agent immediately enqueues its initial run. Use the returned `agent.id` and `run.id` to poll or stream.
- Only one run can be active per agent. A second prompt while a run is `CREATING` or `RUNNING` returns `409 agent_busy`.
- The repositories endpoint is intentionally not called by the UI because Cursor documents strict rate limits for it.
