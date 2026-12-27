# Build: a settings page with tab widgets

Make reusable web components for tabs with jods (it is in `node_modules/jods`), so that somebody who writes only HTML can use them:

```html
<x-tabs data-testid="account">
  <x-tab name="profile">Profile</x-tab>
  <x-tab name="password">Password</x-tab>
  <x-panel name="profile">Your name and photo</x-panel>
  <x-panel name="password">Change your password</x-panel>
</x-tabs>
```

- The first tab is open at the start. A click on a tab shows its panel and hides the others. The open tab has `aria-selected="true"`, the others `"false"`
- `index.html` has two of these widgets: `account` (above) and `billing` with the tabs `card` and `invoices`. They do not influence each other
- `x-tabs`, `x-tab` and `x-panel` have shadow roots, so page styles do not get in
- Also make `<settings-box>`, a component with its own shadow root that has a third widget inside (`data-testid="alerts"`, tabs `mail` and `phone`), and put it on the page
- Tabs that are added to a widget later with plain DOM code work too

Write TypeScript in `src/` (more than one file is fine) with the entry `src/main.ts`, and `index.html` that loads `/dist/main.js` as a module. `npm run build` checks the types and bundles. No other packages. Try your page in a browser if you can (Playwright with Chromium is installed: `require("playwright")`).
