import { render } from "preact";
import { useState } from "preact/hooks";
import {
  addToBasket, applyCode, attempt, basket, canGetMore, canSend, code, codeError, discount, email,
  getMore, loadingMore, moreFailed, note, orderError, orderNumber, query, removeLine, results,
  searchFailed, searching, sendOrder, setQuantity, stock, total,
  type Line,
} from "./state";

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

function Search() {
  return (
    <section>
      <h2>Products</h2>
      <input
        type="search"
        aria-label="Search"
        data-testid="search"
        value={query}
        onInput={(event) => (query.value = event.currentTarget.value)}
      />
      {searching.value && <p data-testid="searching">Searching…</p>}
      {searchFailed.value && (
        <p data-testid="search-error">
          The search failed.
          <button data-testid="retry" onClick={() => attempt.value++}>Try again</button>
        </p>
      )}
      {results.value?.length === 0 && <p data-testid="no-results">Nothing found</p>}
      <ul>
        {results.value?.map((product) => (
          <li key={product.id} data-testid="result">
            <span data-testid="result-name">{product.name}</span>{" "}
            <span data-testid="result-price">{money(product.price)}</span>{" "}
            <span data-testid="result-stock">{stock.value[product.id]} in stock</span>
            <button data-testid="add-to-basket" onClick={() => addToBasket(product)}>Add</button>
          </li>
        ))}
      </ul>
      {moreFailed.value && <p>More products could not be loaded.</p>}
      {canGetMore.value && (
        <button data-testid="more" disabled={loadingMore} onClick={getMore}>More</button>
      )}
    </section>
  );
}

function BasketLine({ line }: { line: Line }) {
  // What is in the field, also when it is not a number at the moment.
  const [text, setText] = useState<string | null>(null);
  return (
    <li data-testid="line">
      <span data-testid="line-name">{line.name}</span>
      <input
        type="number"
        min="1"
        aria-label="Quantity"
        data-testid="quantity"
        value={text ?? line.quantity}
        onInput={(event) => {
          setText(event.currentTarget.value);
          setQuantity(line.id, Math.max(0, Math.floor(Number(event.currentTarget.value))));
        }}
        onBlur={() => setText(null)}
      />
      <button type="button" data-testid="line-remove" onClick={() => removeLine(line.id)}>Remove</button>
      {line.quantity > (stock.value[line.id] ?? Infinity) && (
        <strong data-testid="line-warning">Only {stock.value[line.id]} in stock</strong>
      )}
    </li>
  );
}

function Order() {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        sendOrder();
      }}
    >
      <h2>Order</h2>
      <ul>
        {basket.value.map((line) => (
          <BasketLine key={line.id} line={line} />
        ))}
      </ul>
      <input
        aria-label="Discount code"
        data-testid="code"
        value={code}
        onInput={(event) => (code.value = event.currentTarget.value)}
      />
      <button type="button" data-testid="apply-code" onClick={applyCode}>Apply</button>
      {codeError.value && <p data-testid="code-error">{codeError}</p>}
      {discount.value && <p>{discount.value.percent}% off with {discount.value.code}</p>}
      <p>Total: <span data-testid="total">{money(total.value)}</span></p>
      <input
        type="email"
        aria-label="Email"
        data-testid="email"
        value={email}
        onInput={(event) => (email.value = event.currentTarget.value)}
      />
      <textarea
        aria-label="Note"
        data-testid="note"
        value={note}
        onInput={(event) => (note.value = event.currentTarget.value)}
      />
      <button data-testid="send" disabled={!canSend.value}>Send order</button>
      {orderError.value && <p data-testid="order-error">{orderError}</p>}
      {orderNumber.value && <p>Order <b data-testid="order-number">{orderNumber}</b> is sent</p>}
    </form>
  );
}

render(
  <main>
    <h1>Tea shop</h1>
    <Search />
    <Order />
  </main>,
  document.querySelector("#app")!
);
