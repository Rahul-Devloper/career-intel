-- Career Intelligence Assistant schema
CREATE EXTENSION IF NOT EXISTS vector;

-- One row per uploaded file: the resume, or one job posting
CREATE TABLE documents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doc_type    text NOT NULL CHECK (doc_type IN ('resume', 'job')),
  title       text NOT NULL,          -- e.g. "Senior FE @ Acme"
  filename    text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Section-based chunks of each document
CREATE TABLE chunks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id  uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  section      text NOT NULL,         -- e.g. "Experience", "Requirements"
  chunk_index  int  NOT NULL,
  content      text NOT NULL,
  embedding    vector(768) NOT NULL,  -- gemini-embedding-001 @ 768 dims
  -- keyword side of hybrid search; kept in sync by Postgres automatically
  content_tsv  tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- Vector similarity (cosine) — HNSW works well at small row counts, unlike ivfflat
CREATE INDEX chunks_embedding_hnsw ON chunks USING hnsw (embedding vector_cosine_ops);
-- Full-text keyword search
CREATE INDEX chunks_content_tsv_gin ON chunks USING gin (content_tsv);
-- Scoping retrieval to one document (e.g. "Job #2")
CREATE INDEX chunks_document_id_idx ON chunks (document_id);
