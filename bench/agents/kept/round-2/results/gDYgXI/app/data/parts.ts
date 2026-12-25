export type Part = {
  id: string;
  name: string;
  group: string;
  /** In cents. */
  price: number;
};

const groups = [
  ["Screws", "Wood screw"], ["Screws", "Machine screw"], ["Nuts", "Hex nut"], ["Nuts", "Wing nut"],
  ["Hooks", "Wall hook"], ["Hooks", "Ceiling hook"], ["Hinges", "Door hinge"], ["Hinges", "Box hinge"],
];
const materials = ["steel", "brass", "copper", "nylon", "black", "white"];
const sizes = [3, 4, 5, 6, 8, 10, 12, 16, 20, 25];
const packs = [1, 5, 10, 20, 25, 50, 75, 100, 200, 500];

/** All parts of the store. There are 4800. */
export const parts: Part[] = groups.flatMap(([group, kind], g) =>
  materials.flatMap((material, m) =>
    sizes.flatMap((size, s) =>
      packs.map((pack, p) => ({
        id: `${g}-${m}-${s}-${p}`,
        name: `${kind}, ${material}, ${size} mm, pack of ${pack}`,
        group,
        price: 100 + 20 * g + 10 * m + 5 * s + 100 * p,
      }))
    )
  )
);
