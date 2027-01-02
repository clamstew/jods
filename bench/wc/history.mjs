export const RUNTIME_NOTE = "Runtime table fixture: ";

// jods has more than one variant. Other libraries have one scorecard row each,
// even when their size and runtime fixtures import different entries.
export function findLibraryRow(rows, lib) {
  const exact = rows.find((row) => row.name === lib.name && row.entry === lib.entry);
  if (exact) return exact;
  if (lib.name === "jods") return undefined;
  const matches = rows.filter((row) => row.name === lib.name);
  return matches.length === 1 ? matches[0] : undefined;
}

const sizeKnown = (row) =>
  ["size_gzip_b", "loc"].some((key) => Object.values(row[key] ?? {}).some((value) => value != null));

export function runtimeNotes(notes = "") {
  const i = notes.indexOf(RUNTIME_NOTE);
  return i < 0 ? "" : notes.slice(i);
}

export function mergeRuntimeHistory(history, releaseEntry) {
  const idx = history.releases.findIndex((r) => r.jods_version === releaseEntry.jods_version);
  if (idx < 0) {
    history.releases.push(releaseEntry);
  } else {
    const existing = history.releases[idx];
    const hasSize = existing.libraries.some(sizeKnown);
    const libraries = [...existing.libraries];

    for (const row of releaseEntry.libraries) {
      const prev = findLibraryRow(libraries, row);
      let merged;
      if (prev && sizeKnown(prev) && prev.version !== row.version) {
        throw new Error(
          prev.name + " version differs between size (" + prev.version + ") and runtime (" + row.version +
          ") for jods " + releaseEntry.jods_version + ". Align the pinned versions before recording."
        );
      }

      if (prev && sizeKnown(prev)) {
        const notMeasured = [
          ...(prev.not_measured ?? []).filter((item) => !item.field.startsWith("runtime")),
          ...row.not_measured.filter((item) => item.field.startsWith("runtime")),
        ];
        const base = stripRuntimeNote(prev.notes);
        const note = RUNTIME_NOTE + describeRuntime(row, releaseEntry);
        merged = {
          ...prev,
          runtime: row.runtime,
          not_measured: notMeasured,
          notes: base ? base + " " + note : note,
        };
      } else {
        merged = { ...row };
        if (hasSize) merged.notes = RUNTIME_NOTE + describeRuntime(row, releaseEntry);
      }

      if (prev) libraries[libraries.indexOf(prev)] = merged;
      else libraries.push(merged);
    }

    history.releases[idx] = hasSize ? { ...existing, libraries } : { ...releaseEntry, libraries };
  }

  history.releases.sort((a, b) => a.jods_version.localeCompare(b.jods_version, "en", { numeric: true }));
  return history;
}

function stripRuntimeNote(notes = "") {
  const i = notes.indexOf(RUNTIME_NOTE);
  return (i < 0 ? notes : notes.slice(0, i)).trimEnd();
}

export function describeRuntime(row, releaseEntry) {
  return (
    "jods " + releaseEntry.jods_version + " at " + releaseEntry.jods_commit +
    ", imports " + row.entry +
    ", " + row.name + " " + row.version +
    ", shared store: " + (row.includes_store ? "yes" : "no") +
    ". " + row.notes
  );
}
