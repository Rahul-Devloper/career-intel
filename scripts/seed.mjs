// Loads the fictional sample resume + jobs through the real API (so ingestion is exercised too).
// Usage: npm run seed   (app must be running; BASE_URL defaults to http://localhost:3000)
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const samplesDir = path.resolve(import.meta.dirname, "../samples");

async function upload(docType, title, text) {
  const form = new FormData();
  form.set("docType", docType);
  form.set("title", title);
  form.set("text", text);
  const res = await fetch(`${BASE_URL}/api/documents`, { method: "POST", body: form });
  const body = await res.json();
  if (!res.ok) throw new Error(`${title}: ${body.error}`);
  console.log(`  ✓ ${docType.padEnd(6)} ${title} (${body.chunkCount} chunks)`);
}

const { documents } = await (await fetch(`${BASE_URL}/api/documents`)).json();
for (const doc of documents) await fetch(`${BASE_URL}/api/documents/${doc.id}`, { method: "DELETE" });
console.log(`Cleared ${documents.length} existing document(s). Seeding…`);

await upload("resume", "My Resume", await readFile(path.join(samplesDir, "resume.md"), "utf8"));

// sequential on purpose: upload order defines Job #1, #2, #3
const jobFiles = (await readdir(path.join(samplesDir, "jobs"))).filter((f) => f.endsWith(".md")).sort();
for (const file of jobFiles) {
  const raw = await readFile(path.join(samplesDir, "jobs", file), "utf8");
  const [firstLine, ...rest] = raw.split("\n");
  await upload("job", firstLine.replace(/^#\s*/, "").trim(), rest.join("\n"));
}
console.log("Done.");
