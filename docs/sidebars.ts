import type { SidebarsConfig } from "@docusaurus/plugin-content-docs";

// This runs in Node.js - Don't use client-side code here (browser APIs, JSX...)

/**
 * Creating a sidebar enables you to:
 - create an ordered group of docs
 - render a sidebar for each doc of that group
 - provide next/previous navigation

 The sidebars can be generated from the filesystem, or explicitly defined here.

 Create as many sidebars as you want.
 */
const sidebars: SidebarsConfig = {
  jodsSidebar: [
    {
      type: "doc",
      id: "intro",
      label: "🚀 Introduction",
    },
    {
      type: "doc",
      id: "dynamics-system",
      label: "🌀 The Idea Behind jods",
    },
    {
      type: "doc",
      id: "guides/web-components",
      label: "🧱 Web Components",
    },
    {
      type: "category",
      label: "🎓 Tutorials",
      collapsed: false,
      items: [
        {
          type: "doc",
          id: "tutorials/quickstart",
          label: "⚡ Quickstart (5-10 min)",
        },
        {
          type: "doc",
          id: "tutorials/llm-portal",
          label: "🧠 Build an LLM Chat Portal (30 min)",
        },
      ],
    },
    {
      type: "doc",
      id: "faq",
      label: "❓ Questions and Answers",
    },
    {
      type: "doc",
      id: "api-reference",
      label: "📚 API Reference",
    },
    {
      type: "doc",
      id: "guides/web-components-reference",
      label: "📐 Web Components Reference",
    },
    {
      type: "doc",
      id: "examples",
      label: "💡 Examples",
    },
    {
      type: "category",
      label: "📖 Guides",
      collapsed: false,
      items: [
        {
          type: "doc",
          id: "guides/complex-state-patterns",
          label: "🧩 Organize Your State",
        },
        {
          type: "doc",
          id: "guides/performance-best-practices",
          label: "⚡ Which Tool When",
        },
        {
          type: "doc",
          id: "guides/state-update-flow",
          label: "🔁 What Happens When You Write",
        },
        {
          type: "doc",
          id: "guides/yjs-crdt",
          label: "🔄 Yjs + Jods",
        },
      ],
    },
    {
      type: "doc",
      id: "fine-grained-reactivity",
      label: "🧬 Fine-Grained Reactivity",
    },
    {
      type: "doc",
      id: "batch",
      label: "🔋 Batch Updates",
    },
    {
      type: "doc",
      id: "i18n",
      label: "🌍 Localization",
    },
    {
      type: "doc",
      id: "time-travel-debugging",
      label: "🕰️ Time-Travel Debugging",
    },
    {
      type: "doc",
      id: "state-persistence",
      label: "💾 State Persistence",
    },
    {
      type: "doc",
      id: "storage-adapters",
      label: "🗄️ Storage Adapters",
    },
    {
      type: "doc",
      id: "zod-integration",
      label: "🧪 Zod Integration",
    },
    {
      type: "category",
      label: "🔄 sync",
      collapsed: true,
      items: [
        {
          type: "doc",
          id: "sync/framework-integration",
          label: "🔌 Sync a Store",
        },
        {
          type: "doc",
          id: "sync/api-reference",
          label: "📚 API Reference",
        },
      ],
    },
    {
      type: "doc",
      id: "streaming",
      label: "📡 Streaming",
    },
    {
      type: "doc",
      id: "guides/framework-integrations",
      label: "🔌 Framework Integrations",
    },
    {
      type: "category",
      label: "💿 Remix Integration",
      collapsed: true,
      items: [
        {
          type: "doc",
          id: "remix/index",
          label: "🌐 Overview",
        },
        {
          type: "doc",
          id: "philosophy/remix-philosophy",
          label: "💭 Remix Philosophy",
        },
        {
          type: "doc",
          id: "remix/useJods",
          label: "🪝 useJods - Unified Hook",
        },
        {
          type: "doc",
          id: "remix/migration-guide",
          label: "🔄 Migration Guide",
        },
        {
          type: "doc",
          id: "remix/common-patterns",
          label: "🧩 Common Patterns",
        },
        {
          type: "doc",
          id: "remix/performance-tips",
          label: "⚡ Performance Tips",
        },
        {
          type: "doc",
          id: "remix/api-reference",
          label: "📚 API Reference",
        },
      ],
    },
    {
      type: "category",
      label: "🧭 React Router Integration",
      collapsed: true,
      items: [
        {
          type: "doc",
          id: "react-router/index",
          label: "🌐 Overview",
        },
        {
          type: "doc",
          id: "react-router/api-reference",
          label: "📚 API Reference",
        },
      ],
    },
    {
      type: "doc",
      id: "comparison",
      label: "🧠 Comparison",
    },
    {
      type: "doc",
      id: "bundle-size",
      label: "🪶 Bundle Size",
    },
    {
      type: "doc",
      id: "benchmarks",
      label: "📊 Benchmarks",
    },
    {
      type: "doc",
      id: "upgrading",
      label: "⬆️ Upgrading to Version 4",
    },
    {
      type: "doc",
      id: "about",
      label: "✨ About jods",
    },
  ],
};

export default sidebars;
