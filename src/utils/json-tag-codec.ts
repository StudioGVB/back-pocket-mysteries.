/**
 * Brace-balanced, JSON-string-aware codec for embedding structured JSON metadata tags
 * inside `clues.internal_notes` (e.g. `[QA_VERIFIED:{...}]`, `[PROMPT_SPEC:{...}]`).
 *
 * Unlike lazy regexes (`/\[TAG:(\{[\s\S]*?\})\]/`), this scanner accurately tracks JSON string
 * literals, escaped characters, and `{}` nesting depth so nested arrays of objects like
 * `[{"speaker":"Kiri"}]` NEVER truncate early or leave corrupted fragments behind.
 */

export interface BracketedTagSpan {
  start: number;
  end: number;
  jsonStart: number;
  jsonEnd: number;
}

export function findBracketedJsonTagSpans(
  text: string | null | undefined,
  tagName: string
): BracketedTagSpan[] {
  if (!text) return [];
  const spans: BracketedTagSpan[] = [];
  const prefix = `[${tagName.toUpperCase()}:`;
  const upper = text.toUpperCase();
  let searchFrom = 0;

  while (searchFrom < text.length) {
    const start = upper.indexOf(prefix, searchFrom);
    if (start === -1) break;

    const jsonStart = start + prefix.length;
    if (text[jsonStart] !== '{') {
      searchFrom = jsonStart;
      continue;
    }

    let depth = 0;
    let inString = false;
    let escaped = false;
    let jsonEnd = -1;

    for (let i = jsonStart; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }

      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) {
          jsonEnd = i + 1;
          break;
        }
      }
    }

    if (jsonEnd !== -1 && text[jsonEnd] === ']') {
      spans.push({
        start,
        end: jsonEnd + 1,
        jsonStart,
        jsonEnd,
      });
      searchFrom = jsonEnd + 1;
    } else {
      searchFrom = jsonStart + 1;
    }
  }

  return spans;
}

export function extractBracketedJsonTag<T>(
  text: string | null | undefined,
  tagName: string
): T | null {
  const spans = findBracketedJsonTagSpans(text, tagName);
  if (spans.length === 0 || !text) return null;
  // Prefer the last valid occurrence if duplicates ever existed
  for (let i = spans.length - 1; i >= 0; i--) {
    const span = spans[i];
    try {
      return JSON.parse(text.slice(span.jsonStart, span.jsonEnd)) as T;
    } catch {
      // try previous span if any
    }
  }
  return null;
}

export function stripBracketedJsonTag(
  text: string | null | undefined,
  tagName: string
): string {
  if (!text) return '';
  const spans = findBracketedJsonTagSpans(text, tagName);
  if (spans.length === 0) return text.trim();

  let out = '';
  let cursor = 0;
  for (const span of spans) {
    out += text.slice(cursor, span.start);
    cursor = span.end;
  }
  out += text.slice(cursor);
  return out.replace(/\s{2,}/g, ' ').trim();
}

export function embedBracketedJsonTag(
  existingText: string | null | undefined,
  tagName: string,
  payload: unknown
): string {
  const clean = stripBracketedJsonTag(existingText, tagName);
  const serialized = `[${tagName.toUpperCase()}:${JSON.stringify(payload)}]`;
  return clean ? `${clean} ${serialized}` : serialized;
}
