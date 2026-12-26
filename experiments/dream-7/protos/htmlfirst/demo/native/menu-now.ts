const menu = store({ open: false });

class ItemMenu extends JodsElement {
  mounted() {
    const close = (event: Event) => {
      if (!this.contains(event.target as Node)) menu.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") menu.open = false;
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", escape);
    };
  }

  render() {
    return html`
      <button aria-expanded=${menu.open} @click=${() => (menu.open = !menu.open)}>More</button>
      ${menu.open &&
      html`<div class="menu">
        <button @click=${() => rename()}>Rename</button>
        <button @click=${() => copy()}>Copy</button>
      </div>`}
    `;
  }
}
ItemMenu.define("item-menu");
