import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { Plugin } from "@docusaurus/types";

/**
 * Pages that are gone lead to the page that took their place. GitHub Pages knows no
 * redirects, so each old address gets a small page that opens the new one.
 */
export default function oldAddressesPlugin(
  _context: unknown,
  { from, to }: { from: string[]; to: string }
): Plugin {
  return {
    name: "old-addresses",
    async postBuild({ outDir, baseUrl, routesPaths, siteConfig }) {
      const url = baseUrl + to;
      if (!routesPaths.includes(url)) throw new Error(`old-addresses: there is no page ${url}`);
      const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <title>${siteConfig.title}</title>
    <link rel="canonical" href="${siteConfig.url}${url}">
    <meta http-equiv="refresh" content="0; url=${url}">
  </head>
  <body><a href="${url}">${siteConfig.url}${url}</a></body>
</html>
`;
      for (const old of from) {
        if (routesPaths.includes(baseUrl + old)) throw new Error(`old-addresses: ${old} is still a page`);
        const file = join(outDir, `${old}.html`);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, html);
      }
    },
  };
}
