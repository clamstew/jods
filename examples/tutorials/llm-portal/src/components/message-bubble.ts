// src/components/message-bubble.ts
import { JodsElement, define } from "jods/element";
import { h } from "jods/h";

class MessageBubble extends JodsElement {
  static props = {
    role: "assistant",
    content: "",
  };

  declare role: string;
  declare content: string;
  declare roleEl: HTMLElement;
  declare bodyEl: HTMLElement;

  build(root: ParentNode) {
    this.roleEl = h("span", { class: "bubble-role" });
    this.bodyEl = h("div", { class: "bubble-body" });
    root.append(
      h("article", { class: "bubble" }, this.roleEl, this.bodyEl)
    );
  }

  render() {
    const article = this.root.querySelector(".bubble") as HTMLElement | null;
    article?.setAttribute("data-role", this.role);
    this.roleEl.textContent = this.role;
    this.bodyEl.textContent = this.content || (this.role === "assistant" ? "..." : "");
  }
}

define("message-bubble", MessageBubble);
