import { JodsElement } from "jods/element";
import { html } from "jods/html";
import {
  addExpense,
  claimMessage,
  claimPayload,
  clearServerMessages,
  expenseCents,
  expenseMessage,
  form,
  money,
  refuse,
  removeExpense,
  reasonShown,
  resetForNextClaim,
  touchAll,
  wrongFieldIds,
} from "./claim";

const valueOf = (event: Event) => (event.target as HTMLInputElement | HTMLSelectElement).value;

class ClaimForm extends JodsElement {
  render() {
    return html`
      <form novalidate @submit=${(event: Event) => {
        event.preventDefault();
        void this.send();
      }}>
        <fieldset ?disabled=${form.sending}>
          <p>
            <label for="f-name">Your name</label><br />
            <input
              id="f-name"
              .value=${form.name}
              aria-describedby="m-name"
              @input=${(e: Event) => {
                form.name = valueOf(e);
                form.server.name = "";
              }}
              @blur=${() => (form.touched.name = true)}
            />
            <span id="m-name" class="error">${claimMessage("name")}</span>
          </p>

          <p>
            <label for="f-account">Account number</label><br />
            <input
              id="f-account"
              inputmode="numeric"
              .value=${form.account}
              aria-describedby="m-account"
              @input=${(e: Event) => {
                form.account = valueOf(e);
                form.server.account = "";
              }}
              @blur=${() => (form.touched.account = true)}
            />
            <span id="m-account" class="error">${claimMessage("account")}</span>
          </p>

          <ul aria-label="Expenses">
            ${form.expenses.map(
              (e) => html`
                <li key=${e.id}>
                  <label for=${`f-${e.id}-kind`}>Kind</label>
                  <select
                    id=${`f-${e.id}-kind`}
                    .value=${e.kind}
                    @change=${(ev: Event) => {
                      e.kind = valueOf(ev) as typeof e.kind;
                      e.server.kind = "";
                    }}
                  >
                    <option>Train</option>
                    <option>Meals</option>
                    <option>Material</option>
                    <option>Car</option>
                  </select>
                  <span class="error">${expenseMessage(e, "kind")}</span>

                  <br />
                  <label for=${`f-${e.id}-for`}>What for</label><br />
                  <input
                    id=${`f-${e.id}-for`}
                    .value=${e.for}
                    aria-describedby=${`m-${e.id}-for`}
                    @input=${(ev: Event) => {
                      e.for = valueOf(ev);
                      e.server.for = "";
                    }}
                    @blur=${() => (e.touched.for = true)}
                  />
                  <span id=${`m-${e.id}-for`} class="error">${expenseMessage(e, "for")}</span>

                  ${e.kind === "Car"
                    ? html`
                        <br />
                        <label for=${`f-${e.id}-miles`}>Miles</label><br />
                        <input
                          id=${`f-${e.id}-miles`}
                          inputmode="numeric"
                          .value=${e.miles}
                          aria-describedby=${`m-${e.id}-miles`}
                          @input=${(ev: Event) => {
                            e.miles = valueOf(ev);
                            e.server.miles = "";
                          }}
                          @blur=${() => (e.touched.miles = true)}
                        />
                        <span class="worth">${money(expenseCents(e))}</span>
                        <span id=${`m-${e.id}-miles`} class="error">${expenseMessage(e, "miles")}</span>
                      `
                    : html`
                        <br />
                        <label for=${`f-${e.id}-amount`}>Amount</label><br />
                        <input
                          id=${`f-${e.id}-amount`}
                          inputmode="decimal"
                          .value=${e.amount}
                          aria-describedby=${`m-${e.id}-amount`}
                          @input=${(ev: Event) => {
                            e.amount = valueOf(ev);
                            e.server.amount = "";
                          }}
                          @blur=${() => (e.touched.amount = true)}
                        />
                        <span id=${`m-${e.id}-amount`} class="error">${expenseMessage(e, "amount")}</span>
                      `}

                  <br />
                  <button
                    type="button"
                    ?disabled=${form.expenses.length === 1}
                    @click=${() => removeExpense(e.id)}
                  >Remove</button>
                </li>
              `,
            )}
          </ul>
          <button type="button" @click=${() => addExpense()}>Add an expense</button>

          ${reasonShown()
            ? html`
                <p>
                  <label for="f-reason">Reason</label><br />
                  <input
                    id="f-reason"
                    .value=${form.reason}
                    aria-describedby="m-reason"
                    @input=${(e: Event) => {
                      form.reason = valueOf(e);
                      form.server.reason = "";
                    }}
                    @blur=${() => (form.touched.reason = true)}
                  />
                  <span id="m-reason" class="error">${claimMessage("reason")}</span>
                </p>
              `
            : null}

          <p class="total">Total: ${money(form.total)}</p>
        </fieldset>

        <p>
          <button type="submit" ?disabled=${form.sending}>Send</button>
        </p>
        <p role="status">${form.done}</p>
        ${form.general.map((text) => html`<p class="error" role="alert">${text}</p>`)}
      </form>
    `;
  }

  async send() {
    if (form.sending) return;
    form.general = [];
    form.done = "";
    touchAll();

    const first = wrongFieldIds()[0];
    if (first) {
      this.update();
      document.getElementById(first)?.focus();
      return;
    }

    clearServerMessages();
    // The ids at the time of sending: the server names expenses by their place in the list.
    const ids = form.expenses.map((e) => e.id);
    const body = JSON.stringify(claimPayload());
    form.sending = true;
    try {
      const response = await fetch("/api/claims", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        resetForNextClaim();
        form.done = typeof data.number === "string" ? `Claim ${data.number} was sent` : "The claim was sent";
      } else {
        refuse(data, ids);
      }
    } catch {
      form.general = ["The claim could not be sent"];
    } finally {
      form.sending = false;
    }
  }
}

ClaimForm.define("expense-claim");
