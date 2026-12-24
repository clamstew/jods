// src/components/message-bubble.ts
import { JodsElement } from "jods/element";
import { html } from "jods/html";
import { status, type ChatMessage } from "../stores/chat";

class MessageBubble extends JodsElement {
  static props = { message: null as ChatMessage | null };

  render({ message }: typeof MessageBubble.props) {
    if (!message) return null;
    const text = message.content || (status.generating ? "..." : "No answer");
    return html`
      <article class="bubble" data-role=${message.role}>
        <span class="bubble-role">${message.role}</span>
        <div class="bubble-body">${text}</div>
      </article>
    `;
  }
}

MessageBubble.define("message-bubble");
