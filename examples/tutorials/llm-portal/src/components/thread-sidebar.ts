// src/components/thread-sidebar.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { chat, createThread, filteredThreads, status } from "../stores/chat";
import "./thread-row";

class ThreadSidebar extends JodsElement {
  render() {
    return html`
      <aside class="sidebar">
        <div class="sidebar-toolbar">
          <button
            class="new-thread"
            ?disabled=${status.generating}
            @click=${() => createThread()}
          >
            New chat
          </button>
          <input
            type="search"
            class="sidebar-filter"
            placeholder="Search threads"
            .value=${chat.filter}
            @input=${(event: Event) => {
              chat.filter = (event.target as HTMLInputElement).value;
            }}
          />
        </div>
        <div class="thread-list">
          ${filteredThreads().map(
            (thread) => html`<thread-row key=${thread.id} .thread=${thread}></thread-row>`
          )}
        </div>
      </aside>
    `;
  }
}

ThreadSidebar.define("thread-sidebar");
