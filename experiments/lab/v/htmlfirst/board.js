import { store, mount } from "lib";
// This part belongs in the page itself.
document.body.insertAdjacentHTML("beforeend", `<template id="board"><h1 class="t {s.filter}">{s.title}: {total}</h1><ul><li each="row, i in shown" key="row.id" class="{row.id === s.selected ? 'on' : ''}" ?hidden="{row.n > 90}">
  <i @click="row.done = !row.done">{i}</i><s if="row.done">{row.label}</s>{row.done ? '' : row.label}
  <em>{i && shown[i - 1].n === row.n ? 'same' : ''}</em>
  <b each="tag in row.tags">{tag.name}</b>{row.note}<input .value="{row.label}"></li></ul><p>{s.rows.length} {s.meta.info && s.meta.info.text}</p></template>`);
window.board = {
  start(root, first) {
    const s = store(first);
    mount(root, "board", {
      s,
      get total() { return s.rows.reduce((sum, row) => sum + row.n, 0); },
      get shown() { return s.rows.filter((row) => s.filter === "all" || (s.filter === "done") === row.done); },
    });
    return { run: (op) => op(s), json: () => JSON.stringify(s) };
  },
};
