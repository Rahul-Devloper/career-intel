"use client";

import { useRef, useState } from "react";
import type { DocumentSummary, JobRef } from "@/lib/types";

interface Props {
  resume: DocumentSummary | null;
  jobDocs: DocumentSummary[];
  jobs: JobRef[];
  loaded: boolean;
  selectedJobId: string | null;
  onSelectJob: (id: string) => void;
  onChanged: (deletedId?: string) => Promise<void>;
}

async function upload(form: FormData): Promise<string | null> {
  const res = await fetch("/api/documents", { method: "POST", body: form });
  if (res.ok) return null;
  const data = await res.json().catch(() => null);
  return data?.error ?? "Upload failed";
}

export function DocumentPanel({ resume, jobDocs, jobs, loaded, selectedJobId, onSelectJob, onChanged }: Props) {
  return (
    <aside className="flex min-h-0 flex-col gap-6 overflow-y-auto border-b border-line bg-card px-6 py-6 lg:border-r lg:border-b-0">
      <header>
        <h1 className="font-display text-3xl leading-none tracking-tight">Career Intel</h1>
        <p className="mt-2 text-sm text-muted">Your resume vs. the jobs you want, with receipts for every answer.</p>
      </header>

      <ResumeSection resume={resume} loaded={loaded} onChanged={onChanged} />

      <section>
        <SectionTitle color="job" label="Job postings" count={jobs.length} />
        <ul className="mt-3 flex flex-col gap-2">
          {jobs.map((job) => {
            const doc = jobDocs.find((d) => d.id === job.id);
            const selected = job.id === selectedJobId;
            return (
              <li key={job.id}>
                <div
                  className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition ${
                    selected ? "border-job bg-job-soft" : "border-line hover:border-job/40"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectJob(job.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    title={selected ? "Stop focusing on this job" : "Focus questions on this job"}
                  >
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-job text-xs font-semibold text-white">
                      #{job.number}
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 text-sm leading-snug font-medium" title={job.title}>{job.title}</span>
                      <span className="block text-xs text-muted">
                        {doc?.chunkCount ?? 0} sections{selected ? " · focused" : ""}
                      </span>
                    </span>
                  </button>
                  <DeleteButton id={job.id} label={job.title} onDeleted={onChanged} />
                </div>
              </li>
            );
          })}
        </ul>
        {loaded && jobs.length === 0 && (
          <p className="mt-3 text-sm text-muted">Add the postings you&apos;re considering. Paste the text straight from the job page.</p>
        )}
        <AddJobForm onAdded={onChanged} />
      </section>
    </aside>
  );
}

function SectionTitle({ color, label, count }: { color: "resume" | "job"; label: string; count?: number }) {
  return (
    <h2 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted uppercase">
      <span className={`size-2 rounded-full ${color === "resume" ? "bg-resume" : "bg-job"}`} />
      {label}
      {count !== undefined && <span className="font-normal">({count})</span>}
    </h2>
  );
}

function ResumeSection({
  resume,
  loaded,
  onChanged,
}: {
  resume: DocumentSummary | null;
  loaded: boolean;
  onChanged: () => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("docType", "resume");
    form.set("file", file);
    const err = await upload(form);
    setBusy(false);
    if (err) setError(err);
    else await onChanged();
    if (input.current) input.current.value = "";
  }

  return (
    <section>
      <SectionTitle color="resume" label="Your resume" />
      <input
        ref={input}
        type="file"
        accept=".pdf,.txt,.md"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      {resume ? (
        <div className="mt-3 flex items-center gap-3 rounded-xl border border-resume/30 bg-resume-soft px-3 py-2.5">
          <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-resume text-xs font-semibold text-white">CV</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{resume.filename ?? resume.title}</span>
            <span className="block text-xs text-muted">{resume.chunkCount} sections indexed</span>
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="text-xs font-medium text-resume hover:underline disabled:opacity-50"
          >
            {busy ? "Uploading…" : "Replace"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={busy || !loaded}
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void handleFile(e.dataTransfer.files[0]);
          }}
          className="mt-3 flex w-full flex-col items-center gap-1 rounded-xl border-2 border-dashed border-resume/40 bg-resume-soft/50 px-4 py-6 text-center transition hover:border-resume disabled:opacity-60"
        >
          <span className="text-sm font-medium">{busy ? "Reading your resume…" : "Drop your resume here"}</span>
          <span className="text-xs text-muted">or click to choose · PDF, TXT or MD · max 5 MB</span>
        </button>
      )}
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
    </section>
  );
}

function AddJobForm({ onAdded }: { onAdded: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.set("docType", "job");
    if (title.trim()) form.set("title", title.trim());
    if (file) form.set("file", file);
    else form.set("text", text);
    const err = await upload(form);
    setBusy(false);
    if (err) return setError(err);
    setTitle("");
    setText("");
    setFile(null);
    setOpen(false);
    await onAdded();
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 w-full rounded-xl border border-dashed border-job/40 px-3 py-2.5 text-sm font-medium text-job transition hover:border-job hover:bg-job-soft"
      >
        + Add a job posting
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-3 flex flex-col gap-2 rounded-xl border border-line bg-paper p-3">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Title, e.g. Full Stack Dev @ Deloitte"
        maxLength={120}
        className="rounded-lg border border-line bg-card px-3 py-2 text-sm outline-none focus:border-job"
      />
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={Boolean(file)}
        placeholder="Paste the full job description…"
        rows={6}
        className="resize-y rounded-lg border border-line bg-card px-3 py-2 text-sm outline-none focus:border-job disabled:opacity-50"
      />
      <label className="text-xs text-muted">
        …or upload a file:{" "}
        <input
          type="file"
          accept=".pdf,.txt,.md"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="text-xs file:mr-2 file:rounded-md file:border-0 file:bg-job-soft file:px-2 file:py-1 file:text-job"
        />
      </label>
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 text-sm text-muted hover:text-ink">
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || (!file && !text.trim())}
          className="rounded-lg bg-job px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          {busy ? "Indexing…" : "Add job"}
        </button>
      </div>
    </form>
  );
}

function DeleteButton({ id, label, onDeleted }: { id: string; label: string; onDeleted: (id: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Remove ${label}`}
      disabled={busy}
      onClick={async () => {
        if (!confirm(`Remove "${label}"?`)) return;
        setBusy(true);
        await fetch(`/api/documents/${id}`, { method: "DELETE" });
        await onDeleted(id);
      }}
      className="rounded-md px-1.5 text-lg leading-none text-muted opacity-0 transition group-hover:opacity-100 hover:text-danger focus:opacity-100"
    >
      ×
    </button>
  );
}
