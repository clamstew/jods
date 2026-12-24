// src/stores/acorns.ts
import { store, computed } from "jods";

export const acorns = store({
  count: 0,
  goal: 10,
});

export const status = computed(() =>
  acorns.count === acorns.goal
    ? "Full jar!"
    : "Keep going"
);

export function addAcorn() {
  if (acorns.count < acorns.goal) {
    acorns.count++;
  }
}

export function removeAcorn() {
  if (acorns.count > 0) acorns.count--;
}

export function resetAcorns() {
  acorns.count = 0;
}
