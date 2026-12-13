// Runs eval/cases.json against the running app and scores each answer with simple, transparent checks.
// Usage: npm run seed && npm run eval
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const root = path.resolve(import.meta.dirname, "..");
const cases = JSON.parse(await readFile(path.join(root, "eval/cases.json"), "utf8"));

// selectJob mimics clicking a job in the sidebar: map its number to the job's id once.
const { documents } = await (await fetch(`${BASE_URL}/api/documents`)).json();
const jobIdByNumber = new Map(
  documents.filter((d) => d.docType === "job").map((d, i) => [i + 1, d.id]),
);

async function ask(question, history = [], jobId = null) {
  const started = Date.now();
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, history, jobId }),
  });
  const out = { answer: "", refused: false, meta: null, done: null, error: null };
  for (const line of (await res.text()).split("\n").filter(Boolean)) {
    const e = JSON.parse(line);
    if (e.type === "meta") out.meta = e;
    if (e.type === "delta") out.answer += e.text;
    if (e.type === "done") out.done = e;
    if (e.type === "refusal") Object.assign(out, { refused: true, answer: e.reason, meta: { retrieval: e.retrieval } });
    if (e.type === "error") out.error = e.message;
  }
  out.ms = Date.now() - started;
  return out;
}

const has = (text, needle) => text.toLowerCase().includes(needle.toLowerCase());
const POLICY = ["only help", "can only", "unable to help", "not able to help"];

function score(c, r) {
  const fails = [];
  if (r.error) fails.push(`error: ${r.error}`);
  if (c.expectRefusal) {
    const declined = r.refused || (c.allowPolicyAnswer && POLICY.some((p) => has(r.answer, p)));
    if (!declined) fails.push("expected a refusal");
    return fails;
  }
  if (r.refused) return [...fails, "refused a valid question"];
  for (const k of c.includeAll ?? []) if (!has(r.answer, k)) fails.push(`missing "${k}"`);
  if (c.includeAny && !c.includeAny.some((k) => has(r.answer, k))) fails.push(`none of ${JSON.stringify(c.includeAny)}`);
  for (const k of c.excludeAll ?? []) if (has(r.answer, k)) fails.push(`contains "${k}"`);
  if (c.expectFocusJobs) {
    const got = (r.meta?.focusJobs ?? []).map((j) => j.number).sort();
    if (JSON.stringify(got) !== JSON.stringify([...c.expectFocusJobs].sort())) fails.push(`focus jobs ${JSON.stringify(got)}`);
  }
  if (c.mustCiteResume) {
    const cited = new Set(r.done?.citedSourceIds ?? []);
    const citesResume = (r.meta?.sources ?? []).some((s) => s.docType === "resume" && cited.has(s.sourceId));
    if (!citesResume) fails.push("no resume citation");
  }
  if (!r.done?.citedSourceIds?.length) fails.push("no citations");
  return fails;
}

const results = [];
for (const c of cases) {
  const r = await ask(c.question, c.history, c.selectJob ? jobIdByNumber.get(c.selectJob) : null);
  const fails = score(c, r);
  const sim = r.meta?.retrieval?.bestSimilarity ?? null;
  results.push({ id: c.id, pass: fails.length === 0, fails, bestSimilarity: sim, refused: r.refused, ms: r.ms,
    searchedFor: r.meta?.searchedFor ?? null, answer: r.answer });
  console.log(`${fails.length ? "✗" : "✓"} ${c.id.padEnd(22)} sim=${sim?.toFixed(3) ?? "  —  "} ${String(r.ms).padStart(5)}ms ${fails.join("; ")}`);
}

const passed = results.filter((r) => r.pass).length;
const onTopic = results.filter((r, i) => !cases[i].expectRefusal && r.bestSimilarity !== null).map((r) => r.bestSimilarity);
const offTopic = results.filter((r, i) => cases[i].expectRefusal && r.bestSimilarity !== null).map((r) => r.bestSimilarity);
console.log(`\n${passed}/${results.length} passed`);
if (onTopic.length && offTopic.length) {
  console.log(`similarity — lowest on-topic: ${Math.min(...onTopic).toFixed(3)}, highest off-topic: ${Math.max(...offTopic).toFixed(3)}`);
}

await mkdir(path.join(root, "eval/results"), { recursive: true });
await writeFile(path.join(root, "eval/results/latest.json"), JSON.stringify({ ranAt: new Date().toISOString(), passed, total: results.length, results }, null, 2));
console.log("Full answers saved to eval/results/latest.json");
process.exit(passed === results.length ? 0 : 1);
