const out = [typeof Temporal]; const d = Temporal.PlainDate.from("2027-01-01");
const t = (n, f) => { try { const b = document.createElement("div"); render(b, f()); out.push(n + ": " + b.innerHTML + " " + (b.firstElementChild.value ?? "")); } catch (e) { out.push(n + " THROWS " + e.message); } };
t("text", () => html`<p>${d}</p>`); t("attr", () => html`<time datetime=${d}></time>`); t("part", () => html`<p title="on ${d}"></p>`); t("value=", () => html`<input type=date value=${d}>`); t(".value=", () => html`<input type=date .value=${d}>`); t("textarea", () => html`<textarea value=${d}></textarea>`); t("list", () => html`<p>${[d]}</p>`);
return out.join("\n");
