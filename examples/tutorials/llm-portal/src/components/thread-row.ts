// src/components/thread-row.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { chat, deleteThread, selectThread, status, type ChatThread } from "../stores/chat";

class ThreadRow extends JodsElement {
  static props = { thread: null as ChatThread | null };

  render({ thread }: typeof ThreadRow.props) {
    if (!thread) return null;
    const { id, title, messages } = thread;
    return html`
      <div class=${id === chat.activeThreadId ? "thread-row is-active" : "thread-row"}>
        <button
          class="thread-open"
          ?disabled=${status.generating}
          @click=${() => selectThread(id)}
        >
          <strong class="thread-title">${title}</strong>
          <span class="thread-meta">${messages.length} messages</span>
        </button>
        <button
          class="thread-delete"
          ?disabled=${status.generating}
          @click=${() => deleteThread(id)}
        >
          Delete
        </button>
      </div>
    `;
  }
}

ThreadRow.define("thread-row");
