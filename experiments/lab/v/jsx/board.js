import { store, mount, each, computed } from "lib";
window.board = {
  start(root, first) {
    const s = store(first);
    mount(root, () => {
      const total = () => s.rows.reduce((sum, row) => sum + row.n, 0);
      const shown = computed(() => s.rows.filter((row) => s.filter === "all" || (s.filter === "done") === row.done));
      return <>
        <h1 class={() => `t ${s.filter}`}>{() => s.title}: {total}</h1>
        <ul>{each(shown, (row) => row.id, (row, i) => <li class={() => (row().id === s.selected ? "on" : "")} hidden={() => row().n > 90}>
          <i onClick={() => { row().done = !row().done; }}>{i}</i>{() => (row().done ? <s>{() => row().label}</s> : row().label)}
          <em>{() => (i() && shown()[i() - 1].n === row().n ? "same" : "")}</em>
          {() => row().tags.map((tag) => <b>{() => tag.name}</b>)}{() => row().note}<input value={() => row().label} />
        </li>)}</ul>
        <p>{() => s.rows.length} {() => s.meta.info && s.meta.info.text}</p>
      </>;
    });
    return { run: (op) => op(s), json: () => JSON.stringify(s) };
  },
};
