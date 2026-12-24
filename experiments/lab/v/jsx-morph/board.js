import { store, mount } from "lib";
window.board = {
  start(root, first) {
    const s = store(first);
    mount(root, () => {
      const { selected, filter } = s;
      const total = s.rows.reduce((sum, row) => sum + row.n, 0);
      const shown = s.rows.filter((row) => filter === "all" || (filter === "done") === row.done);
      return <>
        <h1 class={`t ${filter}`}>{s.title}: {total}</h1>
        <ul>{shown.map((row, i) => <li key={row.id} class={row.id === selected ? "on" : ""} hidden={row.n > 90}>
          <i onClick={() => { row.done = !row.done; }}>{i}</i>{row.done ? <s>{row.label}</s> : row.label}
          <em>{i && shown[i - 1].n === row.n ? "same" : ""}</em>
          {row.tags.map((tag) => <b>{tag.name}</b>)}{row.note}<input value={row.label} />
        </li>)}</ul>
        <p>{s.rows.length} {s.meta.info && s.meta.info.text}</p>
      </>;
    });
    return { run: (op) => op(s), json: () => JSON.stringify(s) };
  },
};
