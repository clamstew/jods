// src/stores/chat.ts
import { store, computed } from "jods";
import { persist } from "jods/persist";
import { streamMockReply } from "../mock-llm";

export type ChatRole = "user" | "assistant" | "system";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
};

export type ChatThread = {
  id: string;
  title: string;
  createdAt: number;
  messages: ChatMessage[];
};

export const chat = store({
  threads: [] as ChatThread[],
  activeThreadId: "" as string,
  filter: "",
  draft: "",
  nextId: 1,
});

persist(localStorage, chat, { key: "jods-llm-portal" });

// Only true right now, so it is not saved with the chats
export const status = store({ generating: false });

export const activeThread = computed(
  () => chat.threads.find((thread) => thread.id === chat.activeThreadId) ?? null
);

export const filteredThreads = computed(() => {
  const query = chat.filter.trim().toLowerCase();
  if (!query) return chat.threads;
  return chat.threads.filter((thread) =>
    thread.title.toLowerCase().includes(query)
  );
});

export const messageCount = computed(
  () => activeThread()?.messages.length ?? 0
);

export const estimatedTokens = computed(() => {
  const thread = activeThread();
  if (!thread) return 0;
  const chars = thread.messages.reduce(
    (sum, message) => sum + message.content.length,
    0
  );
  return Math.ceil(chars / 4);
});

function uid(prefix: string) {
  const id = chat.nextId++;
  return `${prefix}-${id}`;
}

export function createThread(title = "New chat"): ChatThread | undefined {
  if (status.generating) return;
  const thread: ChatThread = {
    id: uid("thread"),
    title,
    createdAt: Date.now(),
    messages: [],
  };
  chat.threads = [thread, ...chat.threads];
  chat.activeThreadId = thread.id;
  chat.filter = "";
  chat.draft = "";
  return thread;
}

export function selectThread(threadId: string) {
  if (status.generating) return;
  chat.activeThreadId = threadId;
  chat.draft = "";
}

export function deleteThread(threadId: string) {
  if (status.generating) return;
  chat.threads = chat.threads.filter((thread) => thread.id !== threadId);
  if (chat.activeThreadId === threadId) {
    chat.activeThreadId = chat.threads[0]?.id ?? "";
  }
}

export async function sendPrompt(prompt: string) {
  const text = prompt.trim();
  if (!text || status.generating) return;

  let thread = activeThread();
  if (!thread) {
    const created = createThread(text.slice(0, 42) || "New chat");
    if (!created) return;
    thread = created;
  } else if (thread.messages.length === 0) {
    thread.title = text.slice(0, 42) || thread.title;
  }

  const userMessage: ChatMessage = {
    id: uid("msg"),
    role: "user",
    content: text,
  };
  const assistantMessage: ChatMessage = {
    id: uid("msg"),
    role: "assistant",
    content: "",
  };

  thread.messages.push(userMessage, assistantMessage);
  chat.draft = "";
  status.generating = true;

  try {
    for await (const chunk of streamMockReply(text)) {
      const current = activeThread();
      if (!current) break;
      const target = current.messages.find(
        (message) => message.id === assistantMessage.id
      );
      if (!target) break;
      target.content += chunk;
    }
  } finally {
    status.generating = false;
  }
}
