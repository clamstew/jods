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

export function jsonResult(data: unknown): {
  content: Array<{ type: "text"; text: string }>;
} {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}
