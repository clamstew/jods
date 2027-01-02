// Applies one operation to the items; used by the server and the page.
// Each field is set on its own and remembers who set it last.
export default function apply(items, { item, set, by }) {
  const old = items[item];
  const writers = Object.fromEntries(Object.keys(set).map((key) => [key, by]));
  items[item] = { ...old, ...set, by: { ...old?.by, ...writers } };
}
