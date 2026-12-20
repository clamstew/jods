// src/components/chat-composer.ts
import { JodsElement, define } from "jods/element";
import { h } from "jods/h";
import { chat, sendPrompt } from "../stores/chat";

class ChatComposer extends JodsElement {
  store = chat;

  declare textarea: HTMLTextAreaElement;
  declare sendBtn: HTMLButtonElement;

  build(root: ParentNode) {
    this.textarea = h("textarea", {
      class: "composer-input",
      rows: "3",
      placeholder: "Ask the mock assistant...",
      oninput: () => {
        chat.draft = this.textarea.value;
      },
      onkeydown: (event: KeyboardEvent) => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          void sendPrompt(chat.draft);
        }
      },
    }) as HTMLTextAreaElement;

    this.sendBtn = h(
      "button",
      {
        type: "button",
        class: "composer-send",
        onclick: () => {
          void sendPrompt(chat.draft);
        },
      },
      "Send"
    ) as HTMLButtonElement;

    root.append(
      h(
        "form",
        {
          class: "composer",
          onsubmit: (event: Event) => {
            event.preventDefault();
            void sendPrompt(chat.draft);
          },
        },
        this.textarea,
        this.sendBtn
      )
    );
  }

  render() {
    if (this.textarea.value !== chat.draft) {
      this.textarea.value = chat.draft;
    }
    this.textarea.disabled = chat.generating;
    this.sendBtn.disabled = chat.generating || !chat.draft.trim();
    this.sendBtn.textContent = chat.generating ? "Thinking..." : "Send";
  }
}

define("chat-composer", ChatComposer);
