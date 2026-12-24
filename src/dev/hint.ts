const said = new Set<string>();
export const wasSaid = (text: string): boolean => said.has(text);

/** Say it once, not once per render or per element of the same kind. */
export function hint(text: string): void {
  if (said.has(text)) return;
  said.add(text);
  console.warn("[jods] " + text);
}
