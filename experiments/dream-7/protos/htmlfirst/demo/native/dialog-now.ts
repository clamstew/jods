const sure = store({ open: false });

class ConfirmRemove extends JodsElement {
  updated() {
    const dialog = this.querySelector("dialog")!;
    if (sure.open && !dialog.open) dialog.showModal();
    if (!sure.open && dialog.open) dialog.close();
  }

  render() {
    return html`
      <button @click=${() => (sure.open = true)}>Remove all</button>
      <dialog @close=${() => (sure.open = false)}>
        <p>Remove everything?</p>
        <button @click=${() => (sure.open = false)}>Cancel</button>
        <button
          @click=${() => {
            removeAll();
            sure.open = false;
          }}
        >
          Remove
        </button>
      </dialog>
    `;
  }
}
ConfirmRemove.define("confirm-remove");
