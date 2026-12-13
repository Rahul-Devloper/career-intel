import { getPool } from "./db";
import type { JobRef } from "./types";

export type { JobRef };

export async function listJobs(): Promise<JobRef[]> {
  const { rows } = await getPool().query<{ id: string; title: string }>(
    `SELECT id, title FROM documents WHERE doc_type = 'job' ORDER BY created_at ASC`,
  );
  return rows.map((r, i) => ({ ...r, number: i + 1 }));
}

export async function hasResume(): Promise<boolean> {
  const { rows } = await getPool().query(`SELECT 1 FROM documents WHERE doc_type = 'resume' LIMIT 1`);
  return rows.length > 0;
}

/**
 * Lets users scope a question in plain words: "Job #2", "jobs 1 and 3", or a job's title.
 * Returns every job referenced; an empty array means "no specific job".
 */
export function resolveJobReferences(question: string, jobs: JobRef[]): JobRef[] {
  const numbers = new Set<number>();
  // "Job #2", "job 2", "jobs 1 and 3", "Job #1, #3"
  for (const m of question.matchAll(/\bjobs?\s*((?:#?\s*\d+\s*(?:,|and|&|or)?\s*)+)/gi)) {
    for (const n of m[1].match(/\d+/g) ?? []) numbers.add(Number(n));
  }
  const q = question.toLowerCase();
  return jobs.filter(
    (j) => numbers.has(j.number) || (j.title.length >= 3 && q.includes(j.title.toLowerCase())),
  );
}

/**
 * Which jobs a question is about. A job named in the question ("Job #1") wins over the job
 * selected in the sidebar: the user typed it just now, while the selection may be left over
 * from earlier. The selection applies when the question names no job; neither means all jobs.
 */
export function chooseFocusJobs(question: string, jobs: JobRef[], selectedJobId?: string | null): JobRef[] {
  const named = resolveJobReferences(question, jobs);
  if (named.length) return named;
  return selectedJobId ? jobs.filter((j) => j.id === selectedJobId) : [];
}
