import test from "node:test";
import assert from "node:assert/strict";
import { jsonParts, parseJsonBlob } from "../src/big-json.js";

const big = (n, c = "A") => "data:model/gltf-binary;base64," + c.repeat(n);

test("jsonParts joins to the same text as JSON.stringify", () => {
  const value = { name: "Dự án <x>", assets: [{ id: "a", data: big(1.5e6) }, { id: "b", data: "short" }], n: 3, s: 'q"\\' + " " };
  assert.equal(jsonParts(value).join(""), JSON.stringify(value));
  // A long string that needs escaping still comes out right.
  const odd = { x: 'a"b\\c\n'.repeat(300000) };
  assert.equal(jsonParts(odd).join(""), JSON.stringify(odd));
  assert.equal(jsonParts(value, { escapeLt: true }).join(""), JSON.stringify(value).replace(/</g, "\\u003c"));
});

test("parseJsonBlob reads long strings out of the stream", async () => {
  const value = {
    name: "Kỳ nghỉ \"hè\" \\ đáng nhớ",
    assets: [
      { id: "a", data: big(3e6, "B") },
      { id: "b", data: "tiny" },
      { id: "c", data: big(2e6, "C"), clips: ["Walk", "Idle"] },
      { id: "d", data: 'esc"aped\\'.repeat(200000) },
    ],
    scenes: [{ objects: [] }],
  };
  const blob = new Blob(jsonParts(value));
  const back = await parseJsonBlob(blob, 0);
  assert.deepEqual(back, value);
});

test("parseJsonBlob still parses small files directly", async () => {
  assert.deepEqual(await parseJsonBlob(new Blob(['{"a":[1,"x"]}'])), { a: [1, "x"] });
  await assert.rejects(parseJsonBlob(new Blob(['{"a":"x']), 0));
});
