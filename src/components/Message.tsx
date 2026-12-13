"use client";

import { useState } from "react";
import { parseBlocks, type Inline } from "@/lib/client/richtext";
import type { JobRef, PublicSource, RetrievalDebug, Timings, Usage } from "@/lib/types";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "streaming" | "done" | "refused" | "error";
  sources?: PublicSource[];
  citedIds?: string[];
  focusJobs?: JobRef[];
  searchedFor?: string | null;
  retrieval?: RetrievalDebug;
  usage?: Usage;
  timings?: Timings;
}

export function Message({ message }: { message: ChatMessage }) {
  const [activeSource, setActiveSource] = useState<string | null>(null);
  const [evidenceOpen, setEvidenceOpen] = useState(false);

  // Clicking a citation chip reveals the evidence list and brings that source into view.
  const showSource = (id: string) => {
    setActiveSource(id);
    setEvidenceOpen(true);
    requestAnimationFrame(() =>
      document.getElementById(sourceDomId(message.id, id))?.scrollIntoView({ behavior: "smooth", block: "nearest" }),
    );
  };

  if (message.role === "user") {
    return (
      <div className="self-end rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm text-paper">{message.content}</div>
    );
  }

  if (message.status === "refused" || message.status === "error") {
    const refused = message.status === "refused";
    return (
      <div
        className={`rounded-2xl border px-4 py-3 text-sm ${
          refused ? "border-line bg-card text-muted" : "border-danger/30 bg-danger/5 text-danger"
        }`}
      >
        <span className="font-medium">{refused ? "Not answered — " : "Error — "}</span>
        {message.content}
        {message.retrieval && <DebugPanel retrieval={message.retrieval} />}
      </div>
    );
  }

  const sources = message.sources ?? [];
  const byId = new Map(sources.map((s) => [s.sourceId, s]));
  const cited = (message.citedIds ?? []).map((id) => byId.get(id)).filter((s): s is PublicSource => Boolean(s));

  return (
    <article className="flex flex-col gap-3">
      {(message.searchedFor || (message.focusJobs?.length ?? 0) > 0) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {message.searchedFor && (
            <span className="text-muted" title="Follow-up rewritten into a standalone question before searching">
              Searched for: <span className="italic text-ink">“{message.searchedFor}”</span>
            </span>
          )}
          {message.focusJobs?.map((j) => (
            <span key={j.id} className="rounded-full bg-job-soft px-2.5 py-0.5 font-medium text-job">
              Job #{j.number} · {j.title}
            </span>
          ))}
        </div>
      )}

      <div className="rounded-2xl rounded-bl-md border border-line bg-card px-5 py-4 text-[15px] leading-relaxed">
        {message.content ? (
          <Answer text={message.content} sources={byId} streaming={message.status === "streaming"} onCite={showSource} />
        ) : (
          <span className="caret text-sm text-muted">Searching your documents</span>
        )}
      </div>

      {message.status === "done" && (
        <>
          {cited.length > 0 ? (
            <Evidence
              messageId={message.id}
              cited={cited}
              open={evidenceOpen}
              onToggle={() => setEvidenceOpen((o) => !o)}
              activeId={activeSource}
            />
          ) : (
            <p className="text-xs text-muted">This answer didn&apos;t cite any source.</p>
          )}
          <details className="text-xs text-muted">
            <summary className="cursor-pointer select-none hover:text-ink">Why this answer?</summary>
            <div className="mt-2 flex flex-col gap-3">
              {message.retrieval && <DebugPanel retrieval={message.retrieval} usage={message.usage} timings={message.timings} />}
              <SourceList
                messageId={message.id}
                title={`Everything retrieved (${sources.length})`}
                sources={sources}
                activeId={activeSource}
                showScores
              />
            </div>
          </details>
        </>
      )}
    </article>
  );
}

function Answer({
  text,
  sources,
  streaming,
  onCite,
}: {
  text: string;
  sources: Map<string, PublicSource>;
  streaming: boolean;
  onCite: (id: string) => void;
}) {
  const blocks = parseBlocks(text);
  return (
    <div className={`flex flex-col gap-2 ${streaming ? "caret" : ""}`}>
      {blocks.map((block, i) => {
        if (block.kind === "rule") return <hr key={i} className="my-1 border-line" />;
        const content = <Inlines inlines={block.inlines} sources={sources} onCite={onCite} />;
        switch (block.kind) {
          case "heading":
            return (
              <h3 key={i} className={`font-semibold text-ink ${i > 0 ? "mt-3" : ""}`}>
                {content}
              </h3>
            );
          case "bullet":
            return (
              <div key={i} className={`flex gap-2 ${block.nested ? "pl-6" : "pl-1"}`}>
                <span className={block.nested ? "text-muted" : "text-accent"}>{block.nested ? "◦" : "•"}</span>
                <span>{content}</span>
              </div>
            );
          case "numbered":
            return (
              <div key={i} className={`flex gap-2 ${block.nested ? "pl-6" : "pl-1"}`}>
                <span className="font-medium text-accent tabular-nums">{block.n}.</span>
                <span>{content}</span>
              </div>
            );
          default:
            return <p key={i}>{content}</p>;
        }
      })}
    </div>
  );
}

function Inlines({
  inlines,
  sources,
  onCite,
}: {
  inlines: Inline[];
  sources: Map<string, PublicSource>;
  onCite: (id: string) => void;
}) {
  return (
    <>
      {inlines.map((part, i) => {
        if (part.kind === "bold") return <strong key={i}>{part.text}</strong>;
        if (part.kind === "text") return <span key={i}>{part.text}</span>;
        return (
          <span key={i} className="whitespace-nowrap">
            {part.ids.map((id) => {
              const source = sources.get(id);
              const isResume = source?.docType === "resume";
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onCite(id)}
                  title={source ? `${source.docTitle} — ${source.section}` : id}
                  className={`mx-0.5 rounded px-1 py-px align-baseline text-[11px] font-semibold ${
                    isResume ? "bg-resume-soft text-resume" : "bg-job-soft text-job"
                  }`}
                >
                  {source ? (isResume ? "CV" : "JD") : ""} {id}
                </button>
              );
            })}
          </span>
        );
      })}
    </>
  );
}

function sourceDomId(messageId: string, sourceId: string) {
  return `src-${messageId}-${sourceId}`;
}

function Evidence({
  messageId,
  cited,
  open,
  onToggle,
  activeId,
}: {
  messageId: string;
  cited: PublicSource[];
  open: boolean;
  onToggle: () => void;
  activeId: string | null;
}) {
  const fromResume = cited.filter((s) => s.docType === "resume").length;
  const fromJobs = cited.length - fromResume;
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex items-center gap-2 self-start text-xs text-muted hover:text-ink"
      >
        <span className="font-semibold tracking-wider uppercase">Evidence used</span>
        <span>
          {cited.length} source{cited.length === 1 ? "" : "s"} · <span className="text-resume">{fromResume} resume</span> ·{" "}
          <span className="text-job">{fromJobs} job posting{fromJobs === 1 ? "" : "s"}</span>
        </span>
        <span aria-hidden>{open ? "▾" : "▸"}</span>
      </button>
      {open && <SourceList messageId={messageId} sources={cited} activeId={activeId} />}
    </div>
  );
}

function SourceList({
  messageId,
  title,
  sources,
  activeId,
  showScores = false,
}: {
  messageId: string;
  title?: string;
  sources: PublicSource[];
  activeId: string | null;
  showScores?: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      {title && <h4 className="text-xs font-semibold tracking-wider text-muted uppercase">{title}</h4>}
      <div className="grid gap-2 sm:grid-cols-2">
        {sources.map((s) => (
          <SourceCard key={s.sourceId} domId={showScores ? undefined : sourceDomId(messageId, s.sourceId)} source={s} active={s.sourceId === activeId} showScores={showScores} />
        ))}
      </div>
    </div>
  );
}

function SourceCard({
  domId,
  source,
  active,
  showScores,
}: {
  domId?: string;
  source: PublicSource;
  active: boolean;
  showScores: boolean;
}) {
  const [open, setOpen] = useState(false);
  const isResume = source.docType === "resume";
  return (
    <button
      id={domId}
      type="button"
      onClick={() => setOpen((o) => !o)}
      className={`rounded-xl border bg-card p-3 text-left text-xs transition ${
        active ? (isResume ? "border-resume ring-2 ring-resume/20" : "border-job ring-2 ring-job/20") : "border-line"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className={`rounded px-1.5 py-0.5 font-semibold ${isResume ? "bg-resume-soft text-resume" : "bg-job-soft text-job"}`}>
          {source.sourceId}
        </span>
        <span className="truncate font-medium text-ink">
          {source.docTitle} · {source.section}
        </span>
      </div>
      <p className={`mt-2 whitespace-pre-line text-muted ${open ? "" : "line-clamp-3"}`}>{source.content}</p>
      {showScores && (
        <div className="mt-2 flex gap-2 font-mono text-[10px] text-muted">
          <span>sim {source.similarity?.toFixed(3) ?? "—"}</span>
          <span>via {source.matchedBy.join(" + ")}</span>
        </div>
      )}
    </button>
  );
}

function DebugPanel({ retrieval, usage, timings }: { retrieval: RetrievalDebug; usage?: Usage; timings?: Timings }) {
  const pct = Math.min(100, Math.round(retrieval.bestSimilarity * 100));
  const thresholdPct = Math.round(retrieval.threshold * 100);
  return (
    <div className="mt-2 rounded-xl border border-line bg-paper p-3 font-mono text-[11px] text-muted">
      <div className="flex justify-between">
        <span>best similarity {retrieval.bestSimilarity.toFixed(3)}</span>
        <span>threshold {retrieval.threshold}</span>
      </div>
      <div className="relative mt-1.5 h-1.5 rounded-full bg-line">
        <div
          className={`h-full rounded-full ${retrieval.bestSimilarity >= retrieval.threshold ? "bg-accent" : "bg-danger"}`}
          style={{ width: `${pct}%` }}
        />
        <div className="absolute -top-1 h-3.5 w-px bg-ink" style={{ left: `${thresholdPct}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        <span>
          resume chunks {retrieval.resumeChunks} ({retrieval.resumeMode === "full" ? "whole resume" : "top-k"})
        </span>
        <span>job chunks {retrieval.jobChunks}</span>
        {timings && (
          <>
            <span>retrieval {timings.retrievalMs}ms</span>
            <span>llm {timings.llmMs}ms</span>
          </>
        )}
        {usage && <span>tokens {usage.promptTokens} in / {usage.outputTokens} out</span>}
      </div>
    </div>
  );
}
