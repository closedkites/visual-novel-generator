// Fast conversions between base64 data URLs and bytes.
// fetch(dataUrl) decodes an 88 MB GLB in about 0.7 s; Uint8Array.fromBase64
// does it in about 20 ms, and toBase64 encodes it back in about 10 ms. Older
// browsers fall back to atob/btoa in chunks.

const DATA_URL = /^data:([^;,]*)(;[^,]*)?,/;

function fromBase64(text) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
function toBase64(bytes) {
  if (bytes.toBase64) return bytes.toBase64();
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 24576)
    chunks.push(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))));
  return chunks.join("");
}

// MIME type and bytes of a base64 data URL, or null for anything else.
export function parseDataUrl(url) {
  if (typeof url !== "string") return null;
  const m = DATA_URL.exec(url.slice(0, 256));
  if (!m || !/;base64$/i.test(m[2] || "")) return null;
  return { mime: m[1] || "application/octet-stream", bytes: fromBase64(url.slice(m[0].length)) };
}

// Bytes behind any URL a project stores: base64 data URLs are decoded in
// place, other URLs are fetched.
export async function dataUrlBytes(url) {
  const parsed = parseDataUrl(url);
  if (parsed) return parsed.bytes;
  return new Uint8Array(await (await fetch(url)).arrayBuffer());
}

export function bytesToDataUrl(bytes, mime = "application/octet-stream") {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return "data:" + mime + ";base64," + toBase64(view);
}

// The ArrayBuffer of a byte view, without a copy when the view covers it.
export function arrayBufferOf(bytes) {
  return bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
    ? bytes.buffer
    : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}
