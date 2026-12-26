// Counts how often each object is used, and compares with what the log thinks. Import and call audit(log).
export function audit(log) {
  const real = new Map(); const add = (n) => n && real.set(n, (real.get(n) ?? 0) + 1);
  const NODE = Object.getOwnPropertySymbols([...log.nodes.values()][0].data).find((s) => s.description == "node");
  for (const n of log.nodes.values()) for (const k of Object.keys(n.data)) add(n.data[k]?.[NODE]);
  for (const n of log.nodes.values()) if (n.uses != (real.get(n) ?? 0)) return `${n.id} is used ${real.get(n) ?? 0} times, the log says ${n.uses}`;
}
