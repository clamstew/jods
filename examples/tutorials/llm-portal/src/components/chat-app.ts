// src/components/chat-app.ts
import { JodsElement, define } from "jods/element";
import { h } from "jods/h";
import { reconcileList } from "jods/list";
import {
  activeThread,
  chat,
  estimatedTokens,
  messageCount,
} from "../stores/chat";
import "./thread-sidebar";
import "./thread-row";
import "./message-bubble";
import "./chat-composer";

class ChatApp extends JodsElement {
  store = chat;

  declare titleEl: HTMLElement;
  declare statsEl: HTMLElement;
  declare feedEl: HTMLElement;
  declare emptyEl: HTMLElement;

  build(root: ParentNode) {
    this.titleEl = h("h1", { class: "chat-title" }, "LLM Portal");
    this.statsEl = h("p", { class: "chat-stats" });
    this.feedEl = h("div", { class: "message-feed" });
    this.emptyEl = h(
      "p",
      { class: "empty-state" },
      "Start a chat from the sidebar, then send a prompt. Replies are mocked locally."
    );

    root.append(
      h(
        "div",
        { class: "app-shell" },
        h("thread-sidebar"),
        h(
          "section",
          { class: "chat-pane" },
          h("header", { class: "chat-header" }, this.titleEl, this.statsEl),
          this.emptyEl,
          this.feedEl,
          h("chat-composer")
        )
      )
    );
  }

  render() {
    const thread = activeThread();
    this.titleEl.textContent = thread?.title || "LLM Portal";
    this.statsEl.textContent = thread
      ? `${messageCount()} messages · ~${estimatedTokens()} tokens${
          chat.generating ? " · streaming" : ""
        }`
      : "No active thread";

    this.emptyEl.hidden = Boolean(thread);
    this.feedEl.hidden = !thread;

    reconcileList(
      this.feedEl,
      thread?.messages ?? [],
      (message) => message.id,
      (message, _index, node: HTMLElement | undefined) => {
        type BubbleEl = HTMLElement & { role: string; content: string };
        const bubble = (node ?? h("message-bubble")) as BubbleEl;
        bubble.role = message.role;
        bubble.content = message.content;
        return bubble;
      }
    );

    if (chat.generating) {
      this.feedEl.lastElementChild?.scrollIntoView({ block: "end" });
    }
  }
}

define("chat-app", ChatApp);
