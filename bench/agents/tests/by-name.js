// Finds things as a user does: by role, label and visible text.
const { expect } = require("./helpers.js");

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const settle = (page) => page.waitForTimeout(150);

/** A field by its label. The label may go on after the name, for example with a message. */
const field = (where, name) => where.getByLabel(new RegExp(`^\\s*${escape(name)}`));
const button = (where, name) => where.getByRole("button", { name, exact: true });
/** A radio button or a checkbox. */
const choice = (where, role, name) =>
  where.getByRole(role, { name: new RegExp(`^\\s*${escape(name)}(?!\\w)`) });

/** This text, wherever lines and elements begin, but not as a part of a longer number. */
const pattern = (text) =>
  new RegExp(`(?<!\\d)${text.trim().split(/\s+/).map(escape).join("\\s*")}(?!\\d)`, "i");
const seen = async (where) => {
  const part = where.goto ? where.locator("body") : where;
  return (await part.evaluate(visibleText, null, { timeout: 1_000 }).catch(() => "")).replace(/\s+/g, " ");
};
/** innerText, but also what is in shadow roots, where innerText finds nothing. */
function visibleText(el) {
  if (!el.shadowRoot && ![...el.querySelectorAll("*")].some((child) => child.shadowRoot)) return el.innerText;
  const read = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.data;
    if (node.nodeType !== Node.ELEMENT_NODE || /^(script|style|template)$/.test(node.localName)) return "";
    const { display, visibility } = getComputedStyle(node);
    if (display === "none" || visibility === "hidden") return "";
    const slotted = node.localName === "slot" ? node.assignedNodes() : [];
    const text = [...(slotted.length ? slotted : (node.shadowRoot ?? node).childNodes)].map(read).join("");
    return /^(inline|contents)/.test(display) ? text : ` ${text} `;
  };
  return read(el);
}
/** The page, or a part of it, shows this text, or does not. */
const says = (where, text) =>
  expect.poll(() => seen(where), `shows "${text}"`).toMatch(pattern(text));
const saysNot = (where, text) =>
  expect.poll(() => seen(where), `does not show "${text}"`).not.toMatch(pattern(text));

/** Changes a field as a user does: click, take out what is there, type. */
async function type(target, text) {
  await target.click();
  await target.press("ControlOrMeta+a");
  await target.press("Backspace");
  await target.pressSequentially(text, { delay: 20 });
}

/** Answers a request of the page: ["offline"], [status, data] or [status, text]. */
const answer = (route, [status, body]) =>
  (status === "offline"
    ? route.abort()
    : route.fulfill({
        status,
        contentType: typeof body === "string" ? "text/html" : "application/json",
        body: typeof body === "string" ? body : JSON.stringify(body),
      })
  ).catch(() => {}); // the page gave up on this request

module.exports = { settle, field, button, choice, says, saysNot, seen, visibleText, type, answer };
