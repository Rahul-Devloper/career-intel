/**
 * Pure citation helpers shared by the server (prompt.ts) and the browser (richtext.ts),
 * so both sides agree on which sources an answer cites.
 */

// One citation group: [S1], [S1, S3], or a range the model sometimes writes, like [S1–S5, S9].
export const CITATION_GROUP = /\[S\d+(?:\s*[–—-]\s*S?\d+)?(?:\s*,\s*S\d+(?:\s*[–—-]\s*S?\d+)?)*\]/g;

const MAX_RANGE = 50; // guards against a typo like [S1–S9999]

export function expandCitationIds(group: string): string[] {
  const ids: string[] = [];
  for (const m of group.matchAll(/S(\d+)(?:\s*[–—-]\s*S?(\d+))?/g)) {
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : start;
    if (end < start || end - start > MAX_RANGE) {
      ids.push(`S${start}`);
      continue;
    }
    for (let n = start; n <= end; n++) ids.push(`S${n}`);
  }
  return [...new Set(ids)];
}
