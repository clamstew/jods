// Money is a number with two decimals. All sums are made of rounded cents.
export const cents = n => Math.round((Number(n) || 0) * 100);
export const lineNet = line => Math.round((Number(line.qty) || 0) * cents(line.price) * (1 - (Number(line.discount) || 0) / 100));
export function totalsOf(doc) {
  const byTax = {};
  let net = 0;
  for (const line of doc.lines) {
    const n = lineNet(line);
    net += n;
    byTax[line.tax] = (byTax[line.tax] || 0) + n;
  }
  const taxes = Object.entries(byTax).filter(([rate]) => +rate).map(([rate, n]) => ({ rate: +rate, amount: Math.round((n * rate) / 100) / 100 }));
  const tax = taxes.reduce((sum, t) => sum + cents(t.amount), 0);
  return { net: net / 100, taxes, tax: tax / 100, gross: (net + tax) / 100 };
}
export const today = () => new Date().toISOString().slice(0, 10);
export const uid = () => crypto.randomUUID();
