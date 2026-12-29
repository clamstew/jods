// One change to one field of one task. Server and page both use this, so they agree on the result.
// `expect` (set by undo/redo): change only if nobody else has changed the field in the meantime.
export default function apply(items, { id, field, value, expect }) {
  if (expect !== undefined && items[id]?.[field] !== expect) return;
  items[id] ??= { text: '', done: false, removed: false };
  items[id][field] = value;
}
