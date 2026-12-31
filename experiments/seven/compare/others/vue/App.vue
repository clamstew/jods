<script setup>
import { ref, shallowRef, triggerRef } from "vue";

const rows = shallowRef([]);
const selected = ref(0);

const app = window.app = {
  set: (more) => { rows.value = more; },
  edit: (id) => {
    rows.value.find((row) => row.id === id).label += "!";
    triggerRef(rows);
  },
  tenth: () => {
    for (let i = 0; i < rows.value.length; i += 10) rows.value[i].label += "!";
    triggerRef(rows);
  },
  select: (id) => { selected.value = id; },
  swap: () => {
    const next = [...rows.value];
    [next[1], next[998]] = [next[998], next[1]];
    rows.value = next;
  },
  reverse: () => { rows.value = [...rows.value].reverse(); },
  remove: (id) => { rows.value = rows.value.filter((row) => row.id !== id); },
  add: (more) => { rows.value = [...rows.value, ...more]; },
};
</script>

<template>
  <table><tbody>
    <tr v-for="row of rows" :key="row.id" v-memo="[row.label, row.id === selected]" :class="{ on: row.id === selected }">
      <td>{{ row.id }}</td>
      <td>{{ row.label }}</td>
      <td><button @click="app.remove(row.id)">x</button></td>
    </tr>
  </tbody></table>
</template>
