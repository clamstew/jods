// The browser for the checks in here. BROWSER=firefox or webkit takes another one than Chromium, and AT=/path/to/it says where it is.
// It can be the Firefox that everybody has: Playwright talks to it with WebDriver BiDi. A WebKit has to come from Playwright
import { createRequire } from "node:module";
const { BROWSER = "chromium", AT } = process.env;
export const launch = () =>
  createRequire(import.meta.url)("playwright")[BROWSER].launch({
    // else a page that comes from here may not talk to localhost
    args: BROWSER === "chromium" ? ["--disable-features=LocalNetworkAccessChecks"] : [],
    ...(AT && { executablePath: AT }),
    ...(AT && BROWSER === "firefox" && { channel: "moz-firefox" }),
  });
