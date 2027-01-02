import type { Config } from "@docusaurus/types";
import type * as Preset from "@docusaurus/preset-classic";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildPublicApiRootContent } from "./scripts/public-api-summary";

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

const jodsVersion = JSON.parse(readFileSync(path.resolve(__dirname, "../package.json"), "utf8")).version as string;

const config: Config = {
  customFields: {
    jodsVersion,
  },
  title: "{ jods }",
  tagline: "JSON Dynamics System - Set it and forget it!",
  favicon: "img/favicon/light/favicon-light-32.png", // Default favicon, will be replaced by JS

  // Custom domain for GitHub Pages (also used for absolute links in llms.txt)
  url: "https://jods.run",
  // Set the /<baseUrl>/ pathname under which your site is served
  // For GitHub pages deployment, it is often '/<projectName>/'
  baseUrl: "/",

  // GitHub pages deployment config.
  organizationName: "clamstew", // Your GitHub username
  projectName: "jods", // Your repo name
  trailingSlash: false,
  deploymentBranch: "gh-pages",

  // Important: always use "warn" instead of "throw" for broken links
  onBrokenLinks: "warn",
  onBrokenMarkdownLinks: "warn",

  // Even if you don't use internationalization, you can use this field to set
  // useful metadata like html lang. For example, if your site is Chinese, you
  // may want to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: "en",
    locales: ["en", "fr", "es"],
  },

  // Basic favicon setup - our JavaScript will handle theme switching
  headTags: [
    // SVG favicon - default without media query
    {
      tagName: "link",
      attributes: {
        rel: "icon",
        type: "image/svg+xml",
        href: "/img/favicon/light/favicon-light.svg",
      },
    },
    // Dark mode SVG with media query
    {
      tagName: "link",
      attributes: {
        rel: "icon",
        type: "image/svg+xml",
        href: "/img/favicon/dark/favicon-dark.svg",
        media: "(prefers-color-scheme: dark)",
      },
    },
    // Light mode SVG with media query
    {
      tagName: "link",
      attributes: {
        rel: "icon",
        type: "image/svg+xml",
        href: "/img/favicon/light/favicon-light.svg",
        media: "(prefers-color-scheme: light)",
      },
    },
    // Apple touch icon
    {
      tagName: "link",
      attributes: {
        rel: "apple-touch-icon",
        href: "/img/favicon/light/favicon-light-180.png",
        media: "(prefers-color-scheme: light)",
      },
    },
    {
      tagName: "link",
      attributes: {
        rel: "apple-touch-icon",
        href: "/img/favicon/dark/favicon-dark-180.png",
        media: "(prefers-color-scheme: dark)",
      },
    },
    // Standard sizes with media queries
    // 16x16
    {
      tagName: "link",
      attributes: {
        rel: "icon",
        type: "image/png",
        sizes: "16x16",
        href: "/img/favicon/light/favicon-light-16.png",
        media: "(prefers-color-scheme: light)",
      },
    },
    {
      tagName: "link",
      attributes: {
        rel: "icon",
        type: "image/png",
        sizes: "16x16",
        href: "/img/favicon/dark/favicon-dark-16.png",
        media: "(prefers-color-scheme: dark)",
      },
    },
    // 32x32
    {
      tagName: "link",
      attributes: {
        rel: "icon",
        type: "image/png",
        sizes: "32x32",
        href: "/img/favicon/light/favicon-light-32.png",
        media: "(prefers-color-scheme: light)",
      },
    },
    {
      tagName: "link",
      attributes: {
        rel: "icon",
        type: "image/png",
        sizes: "32x32",
        href: "/img/favicon/dark/favicon-dark-32.png",
        media: "(prefers-color-scheme: dark)",
      },
    },
  ],

  // Add script for dynamic favicon switching
  scripts: [
    {
      src: "/js/favicon-switch.js",
      async: true,
    },
  ],

  plugins: [
    "./plugins/before-paint.ts",
    // Gives the phone menu the docs list on every page.
    ["./plugins/docs-list.ts", { sidebarId: "jodsSidebar" }],
    [
      "./plugins/old-addresses.ts",
      {
        to: "guides/remix-react-router",
        from: [
          "remix",
          "remix/useJods",
          "remix/migration-guide",
          "remix/common-patterns",
          "remix/performance-tips",
          "remix/api-reference",
          "react-router",
          "react-router/api-reference",
          "philosophy/remix-philosophy",
        ],
      },
    ],
    [
      "docusaurus-plugin-llms",
      {
        // Docs are served at the site root (routeBasePath: "/").
        docsDir: [
          {
            path: "docs",
            routeBasePath: "/",
            label: "Docs",
          },
        ],
        // Skip drafts / internal notes that are not useful agent context.
        ignoreFiles: [
          "time-travel-debugging-old.md",
          "future-improvements/**",
          "emoji-standards.md",
          "**/examples/**",
        ],
        includeBlog: false,
        generateLLMsTxt: true,
        generateLLMsFullTxt: true,
        // llmstxt.org recommends linking to clean Markdown copies.
        generateMarkdownFiles: true,
        excludeImports: true,
        removeDuplicateHeadings: true,
        title: "jods",
        description:
          "Minimal reactive JSON state library (zero deps) with computed values, snapshots, history, persist, sync, stream, and Web Components (jods/element, jods/h, jods/html, jods/list). Also React and Preact hooks.",
        rootContent: buildPublicApiRootContent(),
        // Patterns with a slash match full paths (plugin uses matchBase: true,
        // so bare "api-reference.md" would also match the one in sync/).
        includeOrder: [
          "intro.md",
          "about.md",
          "docs/tutorials/quickstart.md",
          "docs/tutorials/llm-portal.md",
          "docs/api-reference.md",
          "examples.md",
          "streaming.md",
          "time-travel-debugging.md",
          "state-persistence.md",
          "storage-adapters.md",
          "docs/sync/**",
          "batch.md",
          "fine-grained-reactivity.md",
          "docs/guides/**",
          "zod-integration.md",
        ],
      },
    ],
  ],

  presets: [
    [
      "classic",
      {
        docs: {
          sidebarPath: "./sidebars.ts",
          routeBasePath: "/", // Serve docs at the site's root
          path: "docs",
          editUrl: "https://github.com/clamstew/jods/tree/main/docs/",
          // Draft / superseded, keep file for reference but do not publish a route.
          exclude: ["**/time-travel-debugging-old.md"],
        },
        blog: {
          showReadingTime: true,
          feedOptions: {
            type: ["rss", "atom"],
            xslt: true,
          },
          editUrl: "https://github.com/clamstew/jods/tree/main/docs/",
          onInlineTags: "warn",
          onInlineAuthors: "warn",
          onUntruncatedBlogPosts: "ignore",
        },
        theme: {
          customCss: ["./src/css/tokens.css", "./src/css/custom.css"],
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    image: "img/jods-social-card.png",
    navbar: {
      title: "jods",
      logo: {
        alt: "jods Logo with Squirrel and Duck",
        src: "img/logo.webp", // 36px high on the page, four times that in the file
      },
      items: [
        {
          type: "docSidebar",
          sidebarId: "jodsSidebar",
          position: "left",
          label: "Docs",
        },
        { to: "/blog", label: "Blog", position: "left" },
        { to: "/about", label: "About", position: "left" },
        {
          type: "localeDropdown",
          position: "right",
        },
        {
          href: "https://github.com/clamstew/jods",
          label: "GitHub",
          position: "right",
        },
      ],
    },
    prism: {
      // One theme for light and dark: src/css/code.css has the colors.
      theme: {
        plain: { color: "var(--code-block-text)", backgroundColor: "var(--code-block-bg)" },
        styles: [],
      },
      additionalLanguages: ["bash", "typescript", "jsx", "tsx"],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
