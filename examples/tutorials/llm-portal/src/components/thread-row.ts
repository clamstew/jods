// src/components/thread-row.ts
import { JodsElement, define } from "jods/element";
import { h } from "jods/h";
import { deleteThread, selectThread } from "../stores/chat";

class ThreadRow extends JodsElement {
  static props = {
    threadId: "",
    title: "",
    active: false,
    messageCount: 0,
    tags: [],
  };

  declare threadId: string;
  declare title: string;
  declare active: boolean;
  declare messageCount: number;
  declare tags: string[];

  declare titleEl: HTMLElement;
  declare metaEl: HTMLElement;
  declare tagsEl: HTMLElement;

  build(root: ParentNode) {
    this.titleEl = h("strong", { class: "thread-title" });
    this.metaEl = h("span", { class: "thread-meta" });
    this.tagsEl = h("div", { class: "thread-tags" });

    const open = h(
      "button",
      {
        type: "button",
        class: "thread-open",
        onclick: () => selectThread(this.threadId),
      },
      this.titleEl,
      this.metaEl,
      this.tagsEl
    );

    const remove = h(
      "button",
      {
        type: "button",
        class: "thread-delete",
        onclick: (event: Event) => {
          event.stopPropagation();
          deleteThread(this.threadId);
        },
      },
      "Delete"
    );

    root.append(h("div", { class: "thread-row" }, open, remove));
  }

  render() {
    const row = this.root.querySelector(".thread-row") as HTMLElement | null;
    row?.classList.toggle("is-active", this.active);
    this.titleEl.textContent = this.title || "Untitled";
    this.metaEl.textContent = `${this.messageCount} messages`;
    this.tagsEl.textContent = this.tags.length ? this.tags.join(" · ") : "";
  }
}

define("thread-row", ThreadRow);
