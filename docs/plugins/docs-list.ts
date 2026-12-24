import type { AllContent, Plugin } from "@docusaurus/types";
import type {
  LoadedContent,
  PropSidebarItem,
} from "@docusaurus/plugin-content-docs";

export type DocsList = { items: PropSidebarItem[] };

/**
 * Docusaurus gives the docs sidebar only to docs pages. The phone menu shows
 * it on every page, so this puts the same sidebar in the global data.
 * `sidebars.ts` stays the only list, and labels and links are those of the
 * language being built.
 */
export default function docsListPlugin(
  _context: unknown,
  { sidebarId }: { sidebarId: string }
): Plugin {
  return {
    name: "docs-list",
    async allContentLoaded({ allContent, actions }) {
      const docs = (allContent as AllContent)[
        "docusaurus-plugin-content-docs"
      ]?.default as LoadedContent | undefined;
      const version = docs?.loadedVersions[0];
      const sidebar = version?.sidebars[sidebarId];
      if (!version || !sidebar) {
        throw new Error(`docs-list: there is no sidebar "${sidebarId}"`);
      }

      const docById = new Map(version.docs.map((doc) => [doc.id, doc]));
      const getDoc = (id: string) => {
        const doc = docById.get(id);
        if (!doc) throw new Error(`docs-list: there is no doc "${id}"`);
        return doc;
      };

      // The same shape that the theme's sidebar gets on a docs page.
      const toProp = (item: (typeof sidebar)[number]): PropSidebarItem => {
        if (item.type === "category") {
          const { link, items, ...rest } = item;
          const href =
            link?.type === "doc" ? getDoc(link.id).permalink : link?.permalink;
          return {
            ...rest,
            items: items.map(toProp),
            ...(href && { href }),
          };
        }
        if (item.type === "link" || item.type === "html") return item;
        const doc = getDoc(item.id);
        return {
          type: "link",
          label: doc.frontMatter.sidebar_label ?? item.label ?? doc.title,
          href: doc.permalink,
          docId: doc.id,
          unlisted: doc.unlisted,
        };
      };

      actions.setGlobalData({ items: sidebar.map(toProp) } satisfies DocsList);
    },
  };
}
