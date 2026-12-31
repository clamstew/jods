<script>
  // The label can change: then only its own node does
  class Row {
    label = $state.raw();
    constructor({ id, label }) {
      this.id = id;
      this.label = label;
    }
  }
  const live = (more) => more.map((row) => new Row(row));
  let rows = $state.raw([]);
  let selected = $state.raw(0);

  const app = window.app = {
    set: (more) => { rows = live(more); },
    edit: (id) => { rows.find((row) => row.id === id).label += "!"; },
    tenth: () => {
      for (let i = 0; i < rows.length; i += 10) rows[i].label += "!";
    },
    select: (id) => { selected = id; },
    swap: () => {
      const next = [...rows];
      [next[1], next[998]] = [next[998], next[1]];
      rows = next;
    },
    reverse: () => { rows = [...rows].reverse(); },
    remove: (id) => { rows = rows.filter((row) => row.id !== id); },
    add: (more) => { rows = [...rows, ...live(more)]; },
  };
</script>

<table><tbody>
  {#each rows as row (row.id)}
    <tr class={row.id === selected ? "on" : ""}>
      <td>{row.id}</td>
      <td>{row.label}</td>
      <td><button onclick={() => app.remove(row.id)}>x</button></td>
    </tr>
  {/each}
</tbody></table>
