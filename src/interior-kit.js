import kit from "./interior-kit.json";

// Reconstitute a standalone GLB only for props placed into the project. Identical
// images and attribute buffers are stored once in the offline template library.
const cached = new Map();
function bytes(base64) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(base64);
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}
function encode(buffer) {
  if (buffer.toBase64) return buffer.toBase64();
  const chunks = [];
  for (let i = 0; i < buffer.length; i += 24576)
    chunks.push(btoa(String.fromCharCode(...buffer.subarray(i, i + 24576))));
  return chunks.join("");
}
export function interiorModel(key) {
  if (cached.has(key)) return cached.get(key);
  const spec = kit.models[key];
  if (!spec) throw new Error("Thiếu mô hình phòng " + key);
  const json = new TextEncoder().encode(JSON.stringify(spec.gltf));
  const headerSize = (json.length + 3) & ~3;
  const payloadSize = spec.gltf.buffers[0].byteLength;
  const out = new Uint8Array(28 + headerSize + payloadSize);
  const h = new DataView(out.buffer);
  [0x46546c67, 2, out.length, headerSize, 0x4e4f534a].forEach((v, i) =>
    h.setUint32(i * 4, v, true),
  );
  out.fill(32, 20, 20 + headerSize);
  out.set(json, 20);
  h.setUint32(20 + headerSize, payloadSize, true);
  h.setUint32(24 + headerSize, 0x004e4942, true);
  for (let i = 0; i < spec.blocks.length; i++) {
    const view = spec.gltf.bufferViews[i];
    out.set(
      bytes(kit.blocks[spec.blocks[i]]),
      28 + headerSize + (view.byteOffset || 0),
    );
  }
  const uri = "data:model/gltf-binary;base64," + encode(out);
  cached.set(key, uri);
  return uri;
}
