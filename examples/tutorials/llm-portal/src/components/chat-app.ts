// src/components/chat-app.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { activeThread, estimatedTokens, messageCount } from "../stores/chat";
import "./thread-sidebar";
import "./message-bubble";
import "./chat-composer";

class ChatApp extends JodsElement {
  render() {
    const thread = activeThread();
    return html`
      <div class="app-shell">
        <thread-sidebar></thread-sidebar>
        <section class="chat-pane">
          <header class="chat-header">
            <h1 class="chat-title">${thread?.title ?? "LLM Portal"}</h1>
            <p class="chat-stats">
              ${thread
                ? `${messageCount()} messages · ~${estimatedTokens()} tokens`
                : "No active thread"}
            </p>
          </header>
          <div class="message-feed">
            <div class="messages">
              ${thread
                ? thread.messages.map(
                    (message) =>
                      html`<message-bubble key=${message.id} .message=${message}></message-bubble>`
                  )
                : html`<p class="empty-state">Send a prompt. Replies are mocked locally.</p>`}
            </div>
          </div>
          <chat-composer></chat-composer>
        </section>
      </div>
    `;
  }
}

ChatApp.define("chat-app");
