/** Format gzipped sizes: kB when >= 1000 B, otherwise B. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    throw new Error("bytes must be a non-negative finite number");
  }
  if (bytes >= 1000) {
    return `${(Math.round(bytes / 10) / 100).toFixed(2)} kB`;
  }
  return `${Math.round(bytes)} B`;
}

export function countLoc(code: string): number {
  if (!code) return 0;
  return code.split(/\r?\n/).filter((line) => line.trim().length > 0).length;
}

type TextResult = { content: Array<{ type: "text"; text: string }> };

export function textResult(text: string): TextResult {
  return { content: [{ type: "text", text }] };
}

export function jsonResult(data: unknown): TextResult {
  return textResult(JSON.stringify(data));
}

/**
 * The answer as plain text, with the code as code. In JSON every line break and
 * quote of it is escaped, which costs tokens and is easy to copy wrong.
 */
export function codeResult({ code, ...rest }: { code?: string; [key: string]: unknown }): TextResult {
  const lines = Object.entries(rest).flatMap(([key, value]) => {
    if (value === null || (Array.isArray(value) && !value.length)) return [];
    if (!Array.isArray(value)) return `${key}: ${value}`;
    return value.some((item) => String(item).includes(" "))
      ? [`${key}:`, ...value.map((item) => `- ${item}`)]
      : `${key}: ${value.join(", ")}`;
  });
  return textResult([...(code ? [code] : []), ...lines].join("\n"));
}
