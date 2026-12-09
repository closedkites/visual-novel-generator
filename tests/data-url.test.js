import assert from "node:assert/strict";
import test from "node:test";
import { arrayBufferOf, bytesToDataUrl, dataUrlBytes, parseDataUrl } from "../src/data-url.js";
import { packFile, unpackFile } from "../src/project-store.js";

const sample = () => {
  const bytes = new Uint8Array(70000);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + (i >> 7)) & 255;
  return bytes;
};

test("data URL ↔ bytes giữ nguyên từng byte", async () => {
  const bytes = sample();
  const url = bytesToDataUrl(bytes, "model/gltf-binary");
  assert.equal(url, "data:model/gltf-binary;base64," + Buffer.from(bytes).toString("base64"));
  const back = await dataUrlBytes(url);
  assert.deepEqual(back, bytes);
  assert.equal(parseDataUrl(url).mime, "model/gltf-binary");
  assert.equal(parseDataUrl("data:text/plain,hello"), null);
  assert.equal(arrayBufferOf(back).byteLength, bytes.length);
  const view = back.subarray(10, 20);
  assert.deepEqual(new Uint8Array(arrayBufferOf(view)), bytes.subarray(10, 20));
});

test("tệp lưu dạng nhị phân đọc lại đúng chuỗi data URL gốc", async () => {
  const url = "data:application/octet-stream;base64," + Buffer.from(sample()).toString("base64");
  const packed = packFile(url);
  assert.ok(packed.blob instanceof Blob);
  assert.equal(packed.blob.size, 70000);
  assert.equal(await unpackFile(packed), url);
  // Text saved by older versions and non-base64 URLs pass through.
  assert.equal(await unpackFile(url), url);
  assert.equal(packFile("blob:abc"), "blob:abc");
});
