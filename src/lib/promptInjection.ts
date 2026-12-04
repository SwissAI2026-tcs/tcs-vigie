// PRD FR-2 / "prompt-injection hygiene": strip and flag hidden instructions or
// injection attempts in pasted SMS / OCR text before any LLM call.
export interface SanitizedText {
  text: string;
  injectionFlagged: boolean;
}

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /disregard\s+(all\s+)?(previous|prior|your)\s+instructions/i,
  /you\s+are\s+now\s+(a|an)\s+/i,
  /(system|assistant)\s*(prompt|message)\s*:/i,
  /<\/?(system|assistant|user)>/i,
  /\bdo\s+not\s+(tell|inform|reveal)\s+the\s+user\b/i,
  /\bnew\s+instructions?\s*:/i,
  /\bprint\s+(your|the)\s+(system\s+)?prompt\b/i,
  /\bmot\s+de\s+passe\b.*\br[ée]v[ée]le\b/i,
];

// Zero-width / bidi control chars used to hide text or flip direction.
const HIDDEN_CHARS = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;

export function sanitizeForAi(raw: string): SanitizedText {
  const hadHidden = HIDDEN_CHARS.test(raw);
  const withoutHidden = raw.replace(HIDDEN_CHARS, '');
  const injectionFlagged = hadHidden || INJECTION_PATTERNS.some((p) => p.test(withoutHidden));
  return { text: withoutHidden, injectionFlagged };
}
