import { JodsElement } from "jods/element";
import { html } from "jods/html";
import {
  addExpense, cents, claim, message, needsReason, page, removeExpense, send, total,
  type Expense, type Place,
} from "./claim";

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

class ClaimForm extends JodsElement {
  /** A text field of the claim or of an expense, with its message. */
  field<Name extends string>(label: string, of: Record<Name, string>, name: Name, place: Place) {
    const text = message(place);
    return html`
      <label>
        ${label}
        <input
          name=${place}
          aria-invalid=${text ? "true" : "false"}
          .value=${of[name]}
          @input=${(event: Event) => {
            of[name] = (event.target as HTMLInputElement).value;
            delete page.refused[place];
          }}
          @blur=${() => (page.left[place] = true)}
        />
      </label>
      ${text && html`<strong>${text}</strong>`}
    `;
  }

  expense(expense: Expense) {
    const { id } = expense;
    const isCar = expense.kind === "Car";
    return html`
      <li key=${id}>
        <label>
          Kind
          <select @change=${(event: Event) => (expense.kind = (event.target as HTMLSelectElement).value)}>
            ${["Train", "Meals", "Material", "Car"].map(
              (kind) => html`<option ?selected=${kind === expense.kind}>${kind}</option>`
            )}
          </select>
        </label>
        ${this.field("What for", expense, "for", `for ${id}`)}
        ${isCar
          ? this.field("Miles", expense, "miles", `miles ${id}`)
          : this.field("Amount", expense, "amount", `amount ${id}`)}
        ${isCar && html`<span>${money(cents(expense))}</span>`}
        <button type="button" ?disabled=${claim.expenses.length === 1} @click=${() => removeExpense(id)}>
          Remove
        </button>
      </li>
    `;
  }

  async submit() {
    const wrong = await send();
    if (wrong) this.querySelector<HTMLInputElement>(`[name="${wrong}"]`)!.focus();
  }

  render() {
    return html`
      <form @submit=${() => this.submit()}>
        <h1>Expense claim</h1>
        <p>${this.field("Your name", claim, "name", "name")}</p>
        <p>${this.field("Account number", claim, "account", "account")}</p>
        <h2>Expenses</h2>
        <ul aria-label="Expenses">
          ${claim.expenses.map((expense) => this.expense(expense))}
        </ul>
        <button type="button" @click=${addExpense}>Add an expense</button>
        <p>Total: ${money(total())}</p>
        ${needsReason() && html`<p>${this.field("Reason", claim, "reason", "reason")}</p>`}
        <button ?disabled=${page.sending}>Send</button>
        ${page.error && html`<p role="alert">${page.error}</p>`}
        ${page.number && html`<p role="status">Claim ${page.number} was sent</p>`}
      </form>
    `;
  }
}
ClaimForm.define("claim-form");

document.querySelector("#app")!.append(document.createElement("claim-form"));
