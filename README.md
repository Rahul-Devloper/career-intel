# Career Intel

Upload your resume and the job postings you're considering, then ask questions about fit,
skill gaps, experience alignment and interview prep. Every claim in an answer is cited and
colour-coded: **amber = from your resume, indigo = from a job posting**. That way you can check
it instead of trusting it.

> Option 4 (Career Intelligence Assistant) of the take-home.

| | |
|---|---|
| ![Empty state with samples loaded](docs/screenshots/empty-state.png) | ![Cited answer: which job fits best](docs/screenshots/answer.png) |
| ![Follow-up rewritten into a standalone question](docs/screenshots/follow-up.png) | ![“Why this answer?” retrieval debug panel](docs/screenshots/debug.png) |
| ![Off-topic question refused before calling the LLM](docs/screenshots/refusal.png) | |

---

## Quick start

**Requirements:** Docker, and a Gemini API key ([Google AI Studio](https://aistudio.google.com/apikey), free tier is enough).

```bash
cp .env.example .env.local        # put your GEMINI_API_KEY in it
docker compose up --build         # app on http://localhost:3000, Postgres + pgvector on :5432
```

Load the fictional sample data (resume + 3 jobs) and run the eval set:

```bash
npm install                       # only needed for the scripts below
npm run seed                      # clears documents, loads samples/ through the real API
npm run eval                      # 14 question/answer checks against the running app
```

### Local development

```bash
docker compose up -d db           # just the database
npm install
npm run dev                       # http://localhost:3000
npm test                          # unit tests (vitest)
npm run lint && npm run typecheck
```

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js UI<br/>upload · chat · citations · debug panel]
  end

  subgraph App[Next.js server]
    DOCS[/api/documents/]
    CHAT[/api/chat — NDJSON stream/]
    ING[ingest<br/>parse → redact PII → section chunking]
    COND[condense follow-up<br/>into standalone question]
    RET[retrieve<br/>whole resume + hybrid search per job]
    GATE{best similarity<br/>≥ threshold?}
    GEN[grounded generation<br/>cited answer]
  end

  subgraph Data[Postgres + pgvector]
    DB[(documents · chunks<br/>vector 768 + tsvector)]
  end

  GEM[[Gemini<br/>embedding-001 · 2.5 Flash]]

  UI -->|upload file / pasted text| DOCS --> ING -->|embed| GEM
  ING --> DB
  UI -->|question + history + job focus| CHAT --> COND --> RET
  RET -->|embed query| GEM
  RET --> DB
  RET --> GATE
  GATE -->|no| REF[refuse, no LLM call]
  GATE -->|yes| GEN --> GEM
  GEN -->|meta · deltas · done| UI
```

**Ask flow, in one line:** rewrite a follow-up into a standalone question → work out which job(s)
it's about → include the whole resume + hybrid-search each job separately → refuse if nothing is
relevant → stream a cited answer → log scores, tokens and timings.

### Project layout

```
src/lib/           all business logic (routes stay thin)
  config.ts        every tunable value: models, chunk sizes, thresholds, budgets
  parse.ts         PDF/TXT/MD → text, PII redaction
  chunker.ts       section-aware chunking
  ingest.ts        chunk → embed → store (one transaction)
  retrieval.ts     whole-resume + hybrid (vector + full-text, RRF) per-job search
  condense.ts      follow-up → standalone question
  jobs.ts          "Job #2" / title → job scoping
  prompt.ts        system prompt, source formatting, citation extraction
  chat.ts          the pipeline, streamed as events
src/app/api/       documents · chat · health
src/components/    UI
db/schema.sql      tables + HNSW / GIN indexes
samples/           fictional resume + 3 jobs (one contains a prompt-injection line)
eval/cases.json    eval set, run with `npm run eval`
tests/             unit tests for the pure logic
CLAUDE.md          my rules for AI coding assistants in this repo
```

---

## Productionizing & scaling
<!-- TODO(Rahul): your words. -->

## RAG / LLM approach & decisions
<!-- TODO(Rahul): your words. Facts to cover are in the session notes. -->

### Evaluation

`npm run eval` runs 14 cases from `eval/cases.json` against the live app: gap detection, years
comparison, "is it actually absent" checks, follow-up rewriting, a prompt injection planted in
Job #3, and off-topic refusals. Checks are deliberately simple and transparent (keywords that
must/must not appear, expected job scope, citations present).

| Latest run | |
|---|---|
| Result | 14/14 |
| Lowest similarity, on-topic questions | 0.618 |
| Highest similarity, off-topic questions | 0.513 |
| Refusal threshold | 0.55 |

## Key technical decisions
<!-- TODO(Rahul) -->

## Engineering standards
<!-- TODO(Rahul) -->

## How I used AI tools
<!-- TODO(Rahul) -->

## What I'd do differently with more time
<!-- TODO(Rahul) -->

## Known limitations
<!-- TODO(Rahul) -->
