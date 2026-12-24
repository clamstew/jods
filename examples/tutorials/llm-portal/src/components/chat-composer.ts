// src/components/chat-composer.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { chat, sendPrompt } from "../stores/chat";

class ChatComposer extends JodsElement {
  send(event: Event) {
    event.preventDefault();
    sendPrompt(chat.draft);
  }

  render() {
    return html`
      <form class="composer" @submit=${(event: Event) => this.send(event)}>
        <textarea
          class="composer-input"
          rows="3"
          placeholder="Ask the mock assistant..."
          .value=${chat.draft}
          @input=${(event: Event) => {
            chat.draft = (event.target as HTMLTextAreaElement).value;
          }}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === "Enter" && !event.shiftKey) this.send(event);
          }}
        ></textarea>
        <button class="composer-send" ?disabled=${chat.generating || !chat.draft.trim()}>
          ${chat.generating ? "Thinking..." : "Send"}
        </button>
      </form>
    `;
  }
}

ChatComposer.define("chat-composer");
