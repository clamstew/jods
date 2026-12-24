// src/components/chat-composer.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { chat, sendPrompt, status } from "../stores/chat";

class ChatComposer extends JodsElement {
  render() {
    return html`
      <form class="composer" @submit=${() => sendPrompt(chat.draft)}>
        <textarea
          class="composer-input"
          rows="3"
          placeholder="Ask the mock assistant..."
          .value=${chat.draft}
          @input=${(event) => (chat.draft = event.target.value)}
          @keydown=${(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
            event.preventDefault();
            sendPrompt(chat.draft);
          }}
        ></textarea>
        <button class="composer-send" ?disabled=${status.generating || !chat.draft.trim()}>
          ${status.generating ? "Thinking..." : "Send"}
        </button>
      </form>
    `;
  }
}

ChatComposer.define("chat-composer");
