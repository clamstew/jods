// What an element draws may be a text, a node, a list, or a template of `jods/html`, which brings its own function.
const RENDER = Symbol.for("jods.render");
export const paint = (root: any, result: any) => {
  if (result === undefined) return;
  if (result?.[RENDER]) return result[RENDER](root);
  root.replaceChildren(...[result].flat(9).filter((one) => one != null && typeof one !== "boolean"));
};
