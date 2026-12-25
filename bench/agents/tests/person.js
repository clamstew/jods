// For tests that do nothing faster than a person: a tenth of a second between two actions,
// and at least as much between two keys.
const { test: base, expect, setCaret, caret } = require("./helpers.js");
const names = require("./by-name.js");

const test = base.extend({
  launchOptions: [
    async ({ launchOptions }, use) => use({ ...launchOptions, slowMo: 100 }),
    { scope: "worker" },
  ],
});

/** Types at the place where the caret is. */
const keys = (page, text) => page.keyboard.type(text, { delay: 100 });

/** Changes a field as a user does: click, take out what is there, type. */
async function type(target, text) {
  await target.click();
  await target.press("ControlOrMeta+a");
  await target.press("Backspace");
  await target.pressSequentially(text, { delay: 100 });
}

/** Takes a radio button or changes a checkbox: with a click, or with the keyboard if a click does
 *  not reach it, because the page draws one of its own over it. */
async function choose(target) {
  await target.click({ timeout: 2_000 }).catch(async () => {
    await target.focus();
    await target.press("Space");
  });
}

/** Puts a text into a field at once. Only letters need keys: a field for numbers refuses fill() then. */
const put = (target, text) => (/[a-z]/i.test(text) ? type(target, text) : target.fill(text));

/** Leaves a field with a click on nothing. */
const leave = (page) => page.mouse.click(3, 3);

module.exports = { ...names, test, expect, setCaret, caret, keys, type, put, choose, leave };
