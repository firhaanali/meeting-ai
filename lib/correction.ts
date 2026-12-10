// Whole-word, case-insensitive Postgres regex; \m and \M are Postgres word boundaries.
export function wordPattern(word: string) {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return `${/^\w/.test(word) ? "\\m" : ""}${escaped}${/\w$/.test(word) ? "\\M" : ""}`;
}

export const regexReplacement = (text: string) => text.replace(/\\/g, "\\\\");
