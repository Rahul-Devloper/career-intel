"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { DocumentSummary, JobRef } from "@/lib/types";
import { Chat } from "./Chat";
import { DocumentPanel } from "./DocumentPanel";

async function fetchDocuments(): Promise<DocumentSummary[]> {
  const res = await fetch("/api/documents", { cache: "no-store" });
  if (!res.ok) return [];
  const data = (await res.json()) as { documents: DocumentSummary[] };
  return data.documents;
}

export function Workspace() {
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setDocuments(await fetchDocuments());
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchDocuments().then((docs) => {
      if (cancelled) return;
      setDocuments(docs);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const resume = documents.find((d) => d.docType === "resume") ?? null;
  // Same numbering as the server: upload order, 1-based
  const jobs: JobRef[] = useMemo(
    () => documents.filter((d) => d.docType === "job").map((d, i) => ({ id: d.id, title: d.title, number: i + 1 })),
    [documents],
  );
  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;

  return (
    <div className="grid h-full grid-cols-1 lg:grid-cols-[360px_1fr]">
      <DocumentPanel
        resume={resume}
        jobDocs={documents.filter((d) => d.docType === "job")}
        jobs={jobs}
        loaded={loaded}
        selectedJobId={selectedJobId}
        onSelectJob={(id) => setSelectedJobId((cur) => (cur === id ? null : id))}
        onChanged={async (deletedId) => {
          if (deletedId && deletedId === selectedJobId) setSelectedJobId(null);
          await refresh();
        }}
      />
      <Chat
        ready={Boolean(resume) && jobs.length > 0}
        jobs={jobs}
        selectedJob={selectedJob}
        onClearJob={() => setSelectedJobId(null)}
      />
    </div>
  );
}
