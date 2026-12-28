// The recipe of the report, as written there, with the tags as an argument
export const lazy = (files) => {
  const look = (node) => {
    for (const tag in files) {
      if (!node.matches?.(tag) && !node.querySelector?.(tag)) continue;
      files[tag]();
      delete files[tag];
    }
  };
  new MutationObserver((changes) => changes.forEach((c) => c.addedNodes.forEach(look))).observe(document, { childList: true, subtree: true });
  look(document);
};
