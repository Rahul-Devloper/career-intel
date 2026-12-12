import type { ChatEvent } from "@/lib/types";

/**
 * Splits a growing NDJSON buffer into complete events plus the unfinished
 * tail. Network chunks don't respect line boundaries, so a JSON line can
 * arrive in two pieces — we only parse a line once its "\n" has arrived.
 */
export function parseNdjson(buffer: string): { events: ChatEvent[]; rest: string } {
  const lines = buffer.split("\n");
  const rest = lines.pop() ?? "";
  const events = lines.filter((l) => l.trim()).map((l) => JSON.parse(l) as ChatEvent);
  return { events, rest };
}

export async function streamChat(
  body: unknown,
  onEvent: (event: ChatEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    onEvent({ type: "error", message: data?.error ?? "Request failed" });
    return;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, rest } = parseNdjson(buffer);
    buffer = rest;
    events.forEach(onEvent);
  }
  if (buffer.trim()) parseNdjson(buffer + "\n").events.forEach(onEvent);
}
