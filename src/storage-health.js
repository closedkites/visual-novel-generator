// Room in the browser's storage before importing large models, and a request
// that the browser keep the projects.
//
// Projects live in IndexedDB of the page's origin. Opened online, browsers may
// clear that data when the disk runs low (Chrome, Firefox) or after a week
// without a visit (Safari), unless the site holds persistent storage.

const MB = 1e6;
export const fmtMB = (bytes) => (bytes >= 1e9 ? (bytes / 1e9).toFixed(1).replace(".", ",") + " GB" : Math.round(bytes / MB) + " MB");

let asked = false;
/** Ask once per session to keep this site's data. Resolves to true when kept. */
export async function keepStorage() {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    if (asked) return false;
    asked = true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function storageState() {
  try {
    const e = await navigator.storage?.estimate?.();
    if (!e) return null;
    return { usage: e.usage || 0, quota: e.quota || 0, free: Math.max(0, (e.quota || 0) - (e.usage || 0)), persisted: (await navigator.storage.persisted?.()) || false };
  } catch {
    return null;
  }
}

// Phones and tablets: a coarse primary pointer and no hover.
export const touchDevice = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches && !matchMedia("(hover: hover)").matches;
// Above this, a model is likely to run a phone's tab out of memory once parsed
// (a 100 MB GLB with blend shapes takes 400-500 MB in the page).
export const PHONE_MODEL_LIMIT = 60 * MB;

/**
 * Problems with importing these files, as sentences for the user: not enough
 * storage left, or models too heavy for a phone. Empty when all is fine.
 */
export function importWarnings(files, state, onTouch) {
  const out = [];
  const total = files.reduce((n, f) => n + (f.size || 0), 0);
  // A file is stored once as binary; keep a margin for the project record.
  if (state && state.quota && total * 1.15 > state.free)
    out.push("Bộ nhớ trình duyệt cho trang này còn khoảng " + fmtMB(state.free) + ", các tệp cần khoảng " + fmtMB(total * 1.15) + ". Project có thể không lưu được.");
  if (onTouch) {
    const heavy = files.filter((f) => f.size > PHONE_MODEL_LIMIT);
    if (heavy.length)
      out.push(
        heavy.map((f) => f.name + " (" + fmtMB(f.size) + ")").join(", ") +
          " khá nặng cho điện thoại: trình duyệt có thể tự tải lại trang vì thiếu RAM. Nên dùng bản model nhẹ hơn (ít blend shape, texture 2K) khi làm việc trên điện thoại.",
      );
  }
  return out;
}

/** Confirm with the user when importing these files may not work out. */
export async function roomForFiles(files, ask = (text) => confirm(text)) {
  keepStorage();
  const warnings = importWarnings(files, await storageState(), touchDevice());
  if (!warnings.length) return true;
  return ask(warnings.join("\n\n") + "\n\nVẫn nhập?");
}
