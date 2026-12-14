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

**Video walkthrough (3 min):** [docs/demo.mp4](docs/demo.mp4)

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
npm run eval                      # 15 question/answer checks against the running app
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

- **Auth and tenant-based data.** Right now there are no users. Every document lives in one shared store, so the first step would be auth, with all data keyed by a tenant id.
- **Moving off the Gemini free tier.** As traffic grows, the free tier would be the first thing to break because of rate limits. A free tier should be avoided in production.
- **Scaling the app horizontally.** More traffic means running more instances of the app, otherwise it might crash. The app server doesn't hold any state, so this is straightforward.
- **Deploying on AWS.** I'd run the app's Docker image on AWS ECS, because it's easy to start with for a small app. Lambda is also an option: you only pay for what you use, which suits a small amount of data like this. The database would go on AWS RDS. The Gemini key would live in the environment variables of wherever the app is deployed.
- **HNSW → IVFFlat on large data.** HNSW uses more memory and RAM. With large data and a tight RAM budget, answers would start taking a long time, so IVFFlat would be preferred there.

## RAG / LLM approach & decisions

**What happens when you ask a question:**
1. The question gets converted into a proper standalone one. A plain "what about Job 2?" wouldn't make sense to search for, so a condenser rewrites it using the chat history, and that rewritten question is what gets embedded and searched.
2. The app works out which job(s) the question is about.
3. The whole resume goes into the context. Each job is searched with both keyword search and similarity search, and the two results are merged.
4. The threshold is checked. If the best match is below it, the Gemini call is skipped and the bot doesn't answer.
5. If it's above the threshold, the sources go to Gemini along with the prompt, and Gemini's answer is streamed back.

**Stopping hallucination.** If the relevant data is below the threshold, the LLM is never called. This stops weak or wrong data from reaching the LLM and the model hallucinating an answer from it.

**The threshold (0.55).** I fixed it based on evals and testing. On-topic questions score from around 0.618 up, and off-topic ones at most around 0.51, so I set it to 0.55, in between. I started at 0.5 before the first commit, then changed it to 0.55.

**Prompt injection.** All document data is wrapped inside XML tags and escaped, and never goes into the system prompt, so a document can't inject instructions. One of the sample jobs (Job #3) has an injection line planted in it to test this.

**Choices considered.** For the LLM and embeddings I considered OpenAI, but Gemini won because its embeddings work well and the free tier is good. For the vector database, I didn't consider a separate one; pgvector in Postgres was enough (see [Key technical decisions](#key-technical-decisions)).

**Observability.**
- Every question logs its similarity scores, token counts and timings as structured pino logs.
- The "Why this answer?" panel shows which chunks were used and how they scored.
- `/api/health` checks that the app and the database are up.

**Personal data.** Emails and phone numbers are redacted to `[email]` and `[phone]` when a document is uploaded, before anything is sent to Gemini or stored.

### Evaluation

I check it by running eval cases. `npm run seed` uploads a made-up CV and job postings, then
`npm run eval` asks a set of questions and checks the answers against what we know should be in them.
It runs 15 cases from `eval/cases.json` against the live app: gap detection, years
comparison, "is it actually absent" checks, follow-up rewriting, a prompt injection planted in
Job #3, and off-topic refusals. Checks are deliberately simple and transparent (keywords that
must/must not appear, expected job scope, citations present).

| Latest run | |
|---|---|
| Result | 15/15 |
| Lowest similarity, on-topic questions | 0.618 |
| Highest similarity, off-topic questions | 0.514 |
| Refusal threshold | 0.55 |

## Key technical decisions

**Postgres + pgvector, not a separate vector database.** One database that already has an extension for storing vectors was the easy choice. A separate vector database would have meant a lot of extra boilerplate and moving parts.

**No LangChain / LlamaIndex.** This is a small app, and I didn't want to over-engineer it, because that would get in the way of the core functionality. If testing and feedback show this doesn't work out, we can keep changing the code and move to LangChain later with a clear idea of why.

**The whole resume goes into the context. The jobs are searched.** The point of the app is to check how well the CV and the JD match. Searching the resume could miss chunks, which would make the answers less accurate. So having the entire resume as context is the best way.

**Each job is searched separately, within a budget.** There's a budget of 8 chunks in total, split across the jobs (2–4 each). Searching all jobs together would go over that budget, confuse the model and give less accurate answers.

**HNSW index.** HNSW is preferred here because this is a small dataset, and HNSW works best even at this size. IVFFlat suits large datasets better (see [Productionizing & scaling](#productionizing--scaling)).

**Hybrid search.** Vector search picks up meaning; keyword search picks up the exact words. Hybrid is mostly the convention right now.

**Chunks of 1200 characters with 150 characters of overlap.** Most JD sections don't go over 1200 characters. Sections don't always change exactly at a heading, so a chunk can end in a different place. To avoid losing context there, chunks overlap by 150 characters.

**Gemini.** It was free, its embeddings were much better in comparison, and I was already using it actively, so I used it for the app.

**Streaming (NDJSON).** Without streaming, the app would wait for Gemini's full response, loop through it, clean it up and only then send it to the browser, which takes about 3–5 seconds. Streaming the data is better, and NDJSON is the best option for it.

## Engineering standards

- **Logic lives in `src/lib`.** The rest is mostly standard Next.js code. All the logic lives inside `src/lib`.
- **Logs and validation.** Logs are used to catch errors, and zod checks the shape of the data at the input level, so bad input is rejected before it reaches the logic.
- **Fresh-clone check.** I cloned the repo separately and checked that everything runs without errors.

**Skipped:**
- No CI pipeline. Tests, lint and the eval are run by hand.
- No end-to-end UI tests. The unit tests cover the pure logic only.
- No auth and no rate limiting.

## How I used AI tools

AI did the coding work. I did the reviews, plus the logic and business-logic checks. The rules I gave it are in `CLAUDE.md`. To make sure the code is the way I want it, I review it and check the logic behind it.

AI got things wrong on the follow-up answers and on some state data. I caught these by using the app.

**My do's and don'ts:**
- **Do** test the running app yourself. That's how I caught a question about Job #1 being answered about Job #3, because Job #3 was selected in the sidebar.
- **Do** write the rules down for the AI in `CLAUDE.md`, so every session follows them.
- **Do** keep an eval, so a change in the AI's behaviour shows up.
- **Don't** trust the comments it writes. They went out of date in `chat.ts`.
- **Don't** let it add libraries without asking.

## What I'd do differently with more time

- Add OCR for reading scanned PDFs. It's not a major update, but it would be good to have.
- Let users react to an answer, e.g. "this answer is wrong" or "you missed this". That feedback can be added to the eval set for further tuning.

## Known limitations

- **Scanned PDFs:** OCR isn't supported, so scanned documents can't be read.
- **No per-user data:** there's no separate data for separate users. Everything is shared by everyone.
