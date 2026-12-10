export const MIN_QUERY_LENGTH = 2;

export function normalizeQuery(raw: string | string[] | undefined) {
  return (Array.isArray(raw) ? raw[0] : raw)?.trim().replace(/\s+/g, " ").slice(0, 100) ?? "";
}

export const likePattern = (query: string) => `%${query.replace(/[\\%_]/g, "\\$&")}%`;

export function snippet(text: string, query: string, radius = 70) {
  const at = text.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0) return { before: text.slice(0, radius * 2), match: "", after: "" };
  const start = Math.max(0, at - radius);
  const end = Math.min(text.length, at + query.length + radius);
  return {
    before: (start > 0 ? "…" : "") + text.slice(start, at),
    match: text.slice(at, at + query.length),
    after: text.slice(at + query.length, end) + (end < text.length ? "…" : ""),
  };
}
