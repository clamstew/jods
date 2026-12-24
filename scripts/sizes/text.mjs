// Finds a size in a Markdown page and puts the new one in its place.

const SIZE = String.raw`\d+(?:[.,]\d+)? (?:kB|ko|B|o)\b`;
const SLOTS = {
  size: SIZE,
  version: String.raw`\d+\.\d+\.\d+`,
  date: String.raw`\d{4}-\d{2}-\d{2}`,
};

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 4953 -> "4.95 kB", in French "4,95 ko". A limit such as "1.8 kB" keeps its digits.
 * @param {number | string} size
 */
export function formatSize(size, language = "en") {
  const text =
    typeof size === "string" ? size : size < 1000 ? `${size} B` : `${(Math.round(size / 10) / 100).toFixed(2)} kB`;
  if (language === "en") return text;
  const local = text.replace(".", ",");
  return language === "fr" ? local.replace("kB", "ko").replace(/ B$/, " o") : local;
}

/** Start and end of the part under the heading with `{#id}`, up to the next heading. */
function sectionOf(page, id) {
  const heading = new RegExp(`^#+ .*\\{#${escape(id)}\\}$`, "m").exec(page);
  if (!heading) throw new Error(`there is no heading with {#${id}}`);
  const start = heading.index + heading[0].length;
  const next = page.slice(start).search(/^#{1,6} /m);
  return [start, next < 0 ? page.length : start + next];
}

function onlyMatch(text, pattern, what) {
  const found = [...text.matchAll(pattern)];
  if (found.length !== 1) throw new Error(`${what} is there ${found.length} times, not once`);
  return found[0];
}

/** Replaces the first sizes, and the version if given, in the table row whose first cell is `row`. */
function writeRow(page, { row, section, version, values }) {
  const [start, end] = section ? sectionOf(page, section) : [0, page.length];
  const what = `the table row "${row}"${section ? ` under {#${section}}` : ""}`;
  const line = onlyMatch(page.slice(start, end), new RegExp(`^\\| ${escape(row)} \\|.*$`, "gm"), what);
  let done = 0;
  let written = line[0].replace(new RegExp(SIZE, "g"), (old) =>
    done < values.length ? values[done++] : old
  );
  if (done < values.length) throw new Error(`${what} has ${done} sizes, not ${values.length}`);
  if (version) {
    const old = onlyMatch(written, new RegExp(SLOTS.version, "g"), `a version in ${what}`);
    written = written.replace(old[0], version);
  }
  const at = start + line.index;
  return page.slice(0, at) + written + page.slice(at + line[0].length);
}

/** Replaces `{size}`, `{version}` and `{date}` in a sentence. */
function writeText(page, { text, values }) {
  const parts = text.split(/\{(size|version|date)\}/);
  const pattern = parts.map((part, i) => (i % 2 ? SLOTS[part] : escape(part))).join("");
  const found = onlyMatch(page, new RegExp(pattern, "g"), `the text "${text}"`);
  const written = parts.map((part, i) => (i % 2 ? values[(i - 1) / 2] : part)).join("");
  return page.slice(0, found.index) + written + page.slice(found.index + found[0].length);
}

/** Writes all places of a page. Throws when one of them is not found exactly once. */
export function writePlaces(page, places) {
  return places.reduce(
    (text, place) => (place.row ? writeRow(text, place) : writeText(text, place)),
    page
  );
}
