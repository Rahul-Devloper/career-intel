import { describe, expect, it } from "vitest";
import { chooseFocusJobs, resolveJobReferences, type JobRef } from "@/lib/jobs";

const jobs: JobRef[] = [
  { id: "1", title: "Frontend Dev @ Acme", number: 1 },
  { id: "2", title: "Backend Engineer @ Globex", number: 2 },
  { id: "3", title: "Platform Engineer @ Initech", number: 3 },
];
const ids = (q: string) => resolveJobReferences(q, jobs).map((j) => j.id);

describe("resolveJobReferences", () => {
  it.each(["How do I align with Job #2?", "what about job 2", "JOB#2 gaps"])("finds job 2 in %s", (q) => {
    expect(ids(q)).toEqual(["2"]);
  });

  it("finds several jobs in one question", () => {
    expect(ids("Compare Job #1 and #3")).toEqual(["1", "3"]);
    expect(ids("jobs 2, 3 — which fits?")).toEqual(["2", "3"]);
  });

  it("matches by job title", () => {
    expect(ids("Am I a fit for frontend dev @ acme?")).toEqual(["1"]);
  });

  it("ignores job numbers that don't exist", () => {
    expect(ids("Job #7?")).toEqual([]);
  });

  it("returns nothing when no job is referenced", () => {
    expect(ids("What skills am I missing?")).toEqual([]);
  });
});

describe("chooseFocusJobs", () => {
  const selected = jobs[2].id;

  it("lets a job named in the question win over the sidebar selection", () => {
    expect(chooseFocusJobs("What skills am I missing for Job #1?", jobs, selected).map((j) => j.number)).toEqual([1]);
  });

  it("uses the sidebar selection when the question names no job", () => {
    expect(chooseFocusJobs("What skills am I missing?", jobs, selected).map((j) => j.number)).toEqual([3]);
  });

  it("returns no focus (all jobs) when there is neither", () => {
    expect(chooseFocusJobs("Which job fits me best?", jobs, null)).toEqual([]);
  });
});
