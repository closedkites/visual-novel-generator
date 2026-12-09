// Authored projects contain JSON records, including potentially large GLB data
// strings. Share unchanged branches between checkpoints instead of serializing
// models or cloning their payloads for every small edit.
function isRecord(value) {
  return value !== null && typeof value === "object";
}

function byId(rows) {
  return new Map(
    rows
      .filter((row) => typeof row?.id === "string")
      .map((row) => [row.id, row]),
  );
}

function snapshot(value, prior) {
  if (value === prior || !isRecord(value)) return value;
  if (Array.isArray(value)) {
    const old = Array.isArray(prior) ? prior : [];
    let ids,
      same = Array.isArray(prior) && old.length === value.length;
    const result = value.map((row, i) => {
      let before = old[i];
      if (typeof row?.id === "string" && row.id !== before?.id) {
        ids ??= byId(old);
        before = ids.get(row.id);
      }
      const next = snapshot(row, before);
      if (next !== old[i]) same = false;
      return next;
    });
    return same ? prior : result;
  }
  const keys = Object.keys(value);
  let same =
    isRecord(prior) &&
    !Array.isArray(prior) &&
    keys.length === Object.keys(prior).length;
  const pairs = keys.map((key) => {
    const existed = !!prior && Object.hasOwn(prior, key);
    const next = snapshot(value[key], existed ? prior[key] : undefined);
    if (!existed || next !== prior[key]) same = false;
    return [key, next];
  });
  return same ? prior : Object.fromEntries(pairs);
}

// Keep the identities of surviving assets, instances and scenes: the renderer
// caches parsed GLBs by asset object and editor controllers reference scenes.
export function restoreData(target, saved) {
  if (target === saved || !isRecord(saved)) return saved;
  if (Array.isArray(saved)) {
    const rows = Array.isArray(target) ? target : [];
    const ids = byId(rows);
    const result = saved.map((row, i) =>
      restoreData(typeof row?.id === "string" ? ids.get(row.id) : rows[i], row),
    );
    rows.length = result.length;
    result.forEach((row, i) => {
      rows[i] = row;
    });
    return rows;
  }
  const record = isRecord(target) && !Array.isArray(target) ? target : {};
  for (const key of Object.keys(record)) {
    if (!Object.hasOwn(saved, key)) delete record[key];
  }
  for (const key of Object.keys(saved)) {
    const current = Object.hasOwn(record, key) ? record[key] : undefined;
    const value = restoreData(current, saved[key]);
    if (!Object.hasOwn(record, key) || current !== value) {
      Object.defineProperty(record, key, {
        value,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }
  }
  return record;
}

export class EditHistory {
  constructor(limit = 60) {
    this.limit = limit;
    this.entries = [];
    this.cursor = 0;
  }
  reset(value) {
    this.entries = [{ value: snapshot(value) }];
    this.cursor = 0;
  }
  get canUndo() {
    return this.cursor > 0;
  }
  get canRedo() {
    return this.cursor + 1 < this.entries.length;
  }
  peek(direction) {
    if (direction === "undo" && this.canUndo) return this.entries[this.cursor];
    if (direction === "redo" && this.canRedo)
      return this.entries[this.cursor + 1];
    return null;
  }
  record(value, metadata) {
    if (!this.entries.length) {
      this.reset(value);
      return false;
    }
    const previous = this.entries[this.cursor].value;
    const next = snapshot(value, previous);
    if (next === previous) return false;
    this.entries.splice(this.cursor + 1);
    this.entries.push({ value: next, metadata });
    if (this.entries.length > this.limit + 1) this.entries.shift();
    this.cursor = this.entries.length - 1;
    return true;
  }
  // External edits (for example, editing the script) establish a new baseline.
  // Visiting another workspace without a change keeps redo available.
  sync(value) {
    if (!this.entries.length) {
      this.reset(value);
      return;
    }
    const previous = this.entries[this.cursor].value;
    const next = snapshot(value, previous);
    if (next !== previous) {
      this.entries = [{ value: next }];
      this.cursor = 0;
    }
  }
  step(direction) {
    const entry = this.peek(direction);
    if (!entry) return null;
    this.cursor += direction === "undo" ? -1 : 1;
    return { value: this.entries[this.cursor].value, metadata: entry.metadata };
  }
}
