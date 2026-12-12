"use client";

import { useEffect, useRef, useState } from "react";
import { streamChat } from "@/lib/client/ndjson";
import type { ChatEvent, HistoryTurn, JobRef } from "@/lib/types";
import { Message, type ChatMessage } from "./Message";

interface Props {
  ready: boolean;
  jobs: JobRef[];
  selectedJob: JobRef | null;
  onClearJob: () => void;
}

function suggestions(jobs: JobRef[]): string[] {
  const first = jobs[0] ? `Job #${jobs[0].number}` : "Job #1";
  const second = jobs[1] ? `Job #${jobs[1].number}` : first;
  return [
    `What skills am I missing for ${first}?`,
    `How does my experience align with ${second}?`,
    "Which job am I the strongest fit for, and why?",
    `What interview questions should I prepare for ${first}, given my gaps?`,
  ];
}

/** Applies one streamed event to the assistant message being written. */
function applyEvent(msg: ChatMessage, event: ChatEvent): ChatMessage {
  switch (event.type) {
    case "meta":
      return {
        ...msg,
        sources: event.sources,
        focusJobs: event.focusJobs,
        searchedFor: event.searchedFor,
        retrieval: event.retrieval,
      };
    case "delta":
      return { ...msg, content: msg.content + event.text };
    case "done":
      return { ...msg, status: "done", citedIds: event.citedSourceIds, usage: event.usage, timings: event.timings };
    case "refusal":
      return { ...msg, status: "refused", content: event.reason, retrieval: event.retrieval };
    case "error":
      return { ...msg, status: "error", content: event.message };
  }
}

export function Chat({ ready, jobs, selectedJob, onClearJob }: Props) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  async function ask(question: string) {
    const q = question.trim();
    if (!q || busy || !ready) return;

    // Only completed answers go back as history — refusals and errors would just confuse the model
    const history: HistoryTurn[] = messages
      .filter((m) => m.role === "user" || m.status === "done")
      .map((m) => ({ role: m.role, content: m.content }));

    const assistantId = crypto.randomUUID();
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: q, status: "done" },
      { id: assistantId, role: "assistant", content: "", status: "streaming" },
    ]);
    setInput("");
    setBusy(true);

    const update = (event: ChatEvent) =>
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? applyEvent(m, event) : m)));

    try {
      await streamChat({ question: q, jobId: selectedJob?.id ?? null, history }, update);
    } catch {
      update({ type: "error", message: "Couldn't reach the server. Is it running?" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-0 flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-6 px-6 py-8">
          {messages.length === 0 ? (
            <EmptyState ready={ready} items={suggestions(jobs)} onPick={ask} />
          ) : (
            messages.map((m) => <Message key={m.id} message={m} />)
          )}
          <div ref={bottom} />
        </div>
      </div>

      <div className="border-t border-line bg-paper/90 backdrop-blur">
        <form
          className="mx-auto flex max-w-3xl flex-col gap-2 px-6 py-4"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(input);
          }}
        >
          {selectedJob && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted">Focused on</span>
              <span className="flex items-center gap-1.5 rounded-full bg-job-soft px-2.5 py-1 font-medium text-job">
                Job #{selectedJob.number} · {selectedJob.title}
                <button type="button" onClick={onClearJob} aria-label="Clear job focus" className="hover:text-ink">
                  ×
                </button>
              </span>
            </div>
          )}
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-card p-2 shadow-sm focus-within:border-accent">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void ask(input);
                }
              }}
              rows={1}
              maxLength={1000}
              disabled={!ready}
              placeholder={ready ? "Ask about fit, gaps or interview prep… (try “Job #2”)" : "Add your resume and a job posting to start"}
              className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none disabled:cursor-not-allowed"
            />
            <button
              type="submit"
              disabled={!ready || busy || !input.trim()}
              className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white transition disabled:opacity-40"
            >
              {busy ? "Thinking…" : "Ask"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}

function EmptyState({ ready, items, onPick }: { ready: boolean; items: string[]; onPick: (q: string) => void }) {
  return (
    <div className="flex flex-col gap-6 pt-10">
      <div>
        <h2 className="font-display text-4xl leading-tight tracking-tight">
          Where do you stand
          <br />
          <span className="italic text-accent">for the jobs you want?</span>
        </h2>
        <p className="mt-3 max-w-lg text-sm text-muted">
          Answers come only from your resume and the postings you add. Each claim is tagged{" "}
          <span className="rounded bg-resume-soft px-1 font-medium text-resume">resume</span> or{" "}
          <span className="rounded bg-job-soft px-1 font-medium text-job">job</span> so you can check it.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {items.map((q) => (
          <button
            key={q}
            type="button"
            disabled={!ready}
            onClick={() => onPick(q)}
            className="rounded-xl border border-line bg-card px-4 py-3 text-left text-sm transition hover:border-accent hover:bg-accent-soft disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>
      {!ready && <p className="text-sm text-muted">← Start by adding your resume and at least one job posting.</p>}
    </div>
  );
}
