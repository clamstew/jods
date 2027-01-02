import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("the Back second look is named 6.2.8 in each language", () => {
  const pages = [
    ["docs/docs/state-persistence.md", "From 6.2.8 on"],
    ["docs/docs/upgrading.md", "From 6.2.8 on"],
    ["docs/i18n/es/docusaurus-plugin-content-docs/current/state-persistence.md", "Desde la 6.2.8"],
    ["docs/i18n/es/docusaurus-plugin-content-docs/current/upgrading.md", "Desde la 6.2.8"],
    ["docs/i18n/fr/docusaurus-plugin-content-docs/current/state-persistence.md", "À partir de la 6.2.8"],
    ["docs/i18n/fr/docusaurus-plugin-content-docs/current/upgrading.md", "À partir de la 6.2.8"],
  ] as const;
  for (const [file, named] of pages) {
    const text = readFileSync(file, "utf8");
    expect(text, file).toContain(named);
    expect(text, file).not.toMatch(/From 6\.2 on,.{0,80}200 ms/);
    expect(text, file).not.toMatch(/Desde la 6\.2,.{0,80}200 ms/);
    expect(text, file).not.toMatch(/À partir de la 6\.2,.{0,80}200 ms/);
  }
});

it("the 6.3.1 look-before-leave note is in each language", () => {
  const pages = [
    ["docs/docs/state-persistence.md", "From 6.3.1 on"],
    ["docs/docs/upgrading.md", "From 6.3.1 on"],
    ["docs/i18n/es/docusaurus-plugin-content-docs/current/state-persistence.md", "Desde la 6.3.1"],
    ["docs/i18n/es/docusaurus-plugin-content-docs/current/upgrading.md", "Desde la 6.3.1"],
    ["docs/i18n/fr/docusaurus-plugin-content-docs/current/state-persistence.md", "À partir de la 6.3.1"],
    ["docs/i18n/fr/docusaurus-plugin-content-docs/current/upgrading.md", "À partir de la 6.3.1"],
  ] as const;
  for (const [file, named] of pages) expect(readFileSync(file, "utf8"), file).toContain(named);
});
