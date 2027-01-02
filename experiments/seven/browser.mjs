// The browser for the checks in here. BROWSER=firefox or webkit takes another one than Chromium, and AT=/path/to/it says where it is.
// It can be the Firefox that everybody has: Playwright talks to it with WebDriver BiDi. A WebKit has to come from Playwright
import { createRequire } from "node:module";
const { BROWSER = "chromium", AT } = process.env;
/** more: other options of Playwright. name: this one, whatever BROWSER says */
export const launch = (more, name) =>
  createRequire(import.meta.url)("playwright")[name || BROWSER].launch({
    // else a page that comes from here may not talk to localhost
    args: (name || BROWSER) === "chromium" ? ["--disable-features=LocalNetworkAccessChecks"] : [],
    ...(AT && !name && { executablePath: AT }),
    ...(AT && !name && BROWSER === "firefox" && { channel: "moz-firefox" }),
    ...more,
  });
