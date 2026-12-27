# Build: a small shop

Build it with jods (it is in `node_modules/jods`) as web components, with at least these components: `<shop-app>`, `<shop-header>`, `<product-list>`, `<product-card>`, `<cart-panel>`, `<cart-line>`.

- `shop-app` contains the header, the list and the cart. The list contains one card for each product, the cart one line for each product in it
- Six products of your choice, with name and price, in a file. Each card has a button "Add"
- The header shows the number of things in the cart (`data-testid="count"`), and a select for the currency, EUR or USD (`data-testid="currency"`, 1 EUR = 1.10 USD). All prices on the page follow it (`data-testid="price"` in each card)
- A cart line has "+", "-" and "Remove". The cart shows the total (`data-testid="total"`), as `€12.00` or `$13.20`
- A button in the header switches between light and dark (`data-testid="theme"`). Header, cards and cart get the class `dark` on their outer element
- The cart is still there after a reload

Write TypeScript in `src/` (more than one file is fine) with the entry `src/main.ts`, and `index.html` that loads `/dist/main.js` as a module. `npm run build` checks the types and bundles. No other packages. Try your page in a browser if you can (Playwright with Chromium is installed: `require("playwright")`).
