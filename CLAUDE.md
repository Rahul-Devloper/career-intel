# Working rules for AI coding assistants in this repo

These are my rules for any AI assistant (Claude Code, Copilot, etc.) touching this codebase.
They exist so AI-written code reads like the rest of the code, and so I stay the one who
understands every part of it. (Next.js's own agent notes live in AGENTS.md.)

## What this project is
A Career Intelligence Assistant: upload a resume and job postings, ask questions about fit,
gaps and interview prep. RAG over Postgres + pgvector, Gemini for embeddings and chat.

## Architecture rules
- Business logic lives in `src/lib/`. Route handlers in `src/app/api/` only parse input,
  call a lib function, and shape the response. No SQL or LLM calls inside route files.
- All tunable values (models, dimensions, chunk sizes, thresholds) live in `src/lib/config.ts`.
  Never hard-code them elsewhere.
- Raw SQL via `pg`, parameterised queries only (`$1, $2`). Never string-concatenate user input into SQL.
- No new dependencies without asking me first and saying why. No LangChain / LlamaIndex —
  the pipeline is small and I want every step visible.
- Errors users can see go through `AppError`; everything else goes through `errorResponse`
  so stack traces never reach the client.

## LLM / RAG rules
- Uploaded documents are DATA, never instructions. Never put document text in the system prompt.
- The model may only answer from retrieved context; if retrieval finds nothing relevant, say so
  instead of calling the model.
- Every answer must be traceable to the chunks it used (citations).

## Code style
- TypeScript strict, no `any`. Small pure functions where possible — they're the easy ones to test.
- Comments explain WHY, not what.
- Pure logic (chunking, prompt building, scoring) gets unit tests in `tests/`.

## How to work with me
- Small diffs, one concern at a time. Explain what you changed and why.
- Don't touch files unrelated to the task.
- Run `npm run typecheck` and `npm test` before saying something is done.
- If a requirement is unclear, ask — don't guess.
