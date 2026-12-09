import { bytesToDataUrl, parseDataUrl } from "./data-url.js";

let database;
function db() {
  return (database ??= new Promise((resolve, reject) => {
    const req = indexedDB.open("canh-studio-v1", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("state");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}
async function request(make) {
  const database = await db();
  return new Promise((resolve, reject) => {
    const req = make(database.transaction("state").objectStore("state"));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const get = (k) => request((store) => store.get(k));

// Large embedded files (GLB, image and audio data URLs) live under their own
// keys. A project record then stays small, and saving after a small edit does
// not copy tens of megabytes again: a file is only rewritten when its data
// changed. Files are stored as binary Blobs, a quarter smaller than base64
// text and about four times faster to write; the data URL is rebuilt on load.
const BIG = 32 * 1024;
const dataKey = (projectId, assetId) => "vn-data:" + projectId + ":" + assetId;
const dataRange = (projectId) => IDBKeyRange.bound("vn-data:" + projectId + ":", "vn-data:" + projectId + ":\uffff");
const written = new Map(); // key -> data string last written in this tab
// What goes into the store for a file: its bytes, and the exact data URL
// head so the string read back is identical to the one written.
export function packFile(data) {
  const parsed = parseDataUrl(data);
  if (!parsed) return data;
  const head = data.slice(0, data.indexOf(",") + 1);
  return { head, blob: new Blob([parsed.bytes], { type: parsed.mime }) };
}
export async function unpackFile(value) {
  if (typeof value === "string") return value;
  if (value?.blob instanceof Blob && typeof value.head === "string") {
    const text = bytesToDataUrl(new Uint8Array(await value.blob.arrayBuffer()));
    return value.head + text.slice(text.indexOf(",") + 1);
  }
  return null;
}
function split(p) {
  const files = [];
  if (!Array.isArray(p.assets)) return { record: p, files };
  const assets = p.assets.map((a) => {
    if (typeof a?.data !== "string" || a.data.length < BIG || typeof a.id !== "string") return a;
    const key = dataKey(p.projectId, a.id);
    files.push([key, a.data]);
    const { data, ...rest } = a;
    return { ...rest, dataRef: key };
  });
  return { record: { ...p, assets }, files };
}
async function inflate(p) {
  if (!p || !Array.isArray(p.assets) || !p.assets.some((a) => a?.dataRef)) return p;
  const d = await db();
  const stored = new Map();
  await new Promise((resolve, reject) => {
    const tx = d.transaction("state"),
      st = tx.objectStore("state");
    for (const a of p.assets) {
      if (!a?.dataRef) continue;
      const req = st.get(a.dataRef);
      req.onsuccess = () => stored.set(a, req.result);
    }
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  await Promise.all(
    [...stored].map(async ([a, value]) => {
      const data = await unpackFile(value);
      if (typeof data === "string") {
        a.data = data;
        // Files saved as text by older versions are rewritten as binary on
        // the next save.
        if (typeof value !== "string") written.set(a.dataRef, data);
      }
      delete a.dataRef;
    }),
  );
  return p;
}
export const loadProject = async (id) => inflate(await get("vn:" + id));
export async function currentProject() {
  const id = await get("vn-active");
  return (id && (await loadProject(id))) || (await inflate(await get("project")));
}
export async function projects() {
  const rows = await request((store) =>
    store.getAll(IDBKeyRange.bound("vn-name:", "vn-name:\uffff")),
  );
  return rows.sort((a, b) => b.updated - a.updated);
}
export async function storeProject(p, activate = false) {
  const d = await db();
  const { record, files } = split(p);
  // Encode changed files before the transaction: it must not wait on work.
  const changed = files.filter(([key, data]) => written.get(key) !== data).map(([key, data]) => [key, data, packFile(data)]);
  return new Promise((resolve, reject) => {
    const tx = d.transaction("state", "readwrite"),
      st = tx.objectStore("state");
    const keep = new Set(files.map(([k]) => k));
    for (const [key, data, value] of changed) {
      st.put(value, key);
      written.set(key, data);
    }
    // Drop files of assets that left the project.
    const old = st.getAllKeys(dataRange(p.projectId));
    old.onsuccess = () => {
      for (const key of old.result)
        if (!keep.has(key)) {
          st.delete(key);
          written.delete(key);
        }
    };
    st.put(record, "vn:" + p.projectId);
    st.put(
      { id: p.projectId, name: p.name, updated: Date.now() },
      "vn-name:" + p.projectId,
    );
    if (activate) st.put(p.projectId, "vn-active");
    tx.oncomplete = resolve;
    tx.onerror = () => {
      // A failed write leaves the stored file unknown; write it next time.
      for (const [key] of files) written.delete(key);
      reject(tx.error);
    };
    tx.onabort = () => {
      for (const [key] of files) written.delete(key);
      reject(tx.error);
    };
  });
}

export async function deleteProject(id) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction("state", "readwrite"),
      st = tx.objectStore("state");
    st.delete("vn:" + id);
    st.delete("vn-name:" + id);
    st.delete(dataRange(id));
    const active = st.get("vn-active");
    active.onsuccess = () => {
      if (active.result === id) st.delete("vn-active");
    };
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// A bundled project is installed once per library. Recheck inside the write
// transaction so opening two Studio tabs cannot replace someone's saved edits.
export async function ensureLibraryProject(id, create) {
  const existing = await loadProject(id);
  if (existing) return existing;
  const candidate = create(id);
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction("state", "readwrite"),
      store = tx.objectStore("state");
    let result;
    const check = store.get("vn:" + id);
    check.onsuccess = () => {
      result = check.result || candidate;
      if (check.result) return;
      const { record, files } = split(candidate);
      for (const [key, data] of files) store.put(packFile(data), key);
      store.add(record, "vn:" + id);
      store.add(
        { id, name: candidate.name, updated: Date.now() },
        "vn-name:" + id,
      );
    };
    tx.oncomplete = () => resolve(result === candidate ? result : inflate(result));
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
