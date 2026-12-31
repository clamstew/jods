<script setup vapor>
import { ref, shallowRef } from "vue";

const rows = shallowRef([]);
const selected = ref(0);
// Each label is a ref: then a new text changes only its own node
const live = (more) => more.map(({ id, label }) => ({ id, label: shallowRef(label) }));

const app = window.app = {
  set: (more) => { rows.value = live(more); },
  edit: (id) => { rows.value.find((row) => row.id === id).label.value += "!"; },
  tenth: () => {
    for (let i = 0; i < rows.value.length; i += 10) rows.value[i].label.value += "!";
  },
  select: (id) => { selected.value = id; },
  swap: () => {
    const next = [...rows.value];
    [next[1], next[998]] = [next[998], next[1]];
    rows.value = next;
  },
  reverse: () => { rows.value = [...rows.value].reverse(); },
  remove: (id) => { rows.value = rows.value.filter((row) => row.id !== id); },
  add: (more) => { rows.value = [...rows.value, ...live(more)]; },
};
</script>

<template>
  <table><tbody>
    <tr v-for="row of rows" :key="row.id" :class="{ on: row.id === selected }">
      <td>{{ row.id }}</td>
      <td>{{ row.label.value }}</td>
      <td><button @click="app.remove(row.id)">x</button></td>
    </tr>
  </tbody></table>
</template>
