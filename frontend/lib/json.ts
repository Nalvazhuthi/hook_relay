// Newer than TypeScript's own types. Older browsers don't have it.
const { rawJSON } = JSON as { rawJSON?: (text: string) => unknown };

/** Indents JSON text without rounding numbers that are too large for JavaScript. */
export function formatJson(text: string): string {
  try {
    const keepNumber = (_key: string, value: unknown, context?: { source?: string }) =>
      typeof value === "number" && rawJSON && context?.source ? rawJSON(context.source) : value;
    return JSON.stringify(JSON.parse(text, keepNumber as (key: string, value: unknown) => unknown), null, 2);
  } catch {
    return text;
  }
}
