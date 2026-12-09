import assert from "node:assert/strict";
import test from "node:test";
import { validateCameraFxOverride } from "../src/camera-fx-data.js";
import { validateCastPose } from "../src/part-shape-data.js";
import { summerContent } from "../src/summer-content.js";
import { newSummerState, validateSummerConfig } from "../src/summer-rules.js";

const part = { path: "1/2", length: 1.6, bend: 28 };
const cameraFx = { kind: "top-down", targetId: "person:akiko", seconds: 3.2 };

function config() {
  return structuredClone(summerContent);
}

test("pose validation accepts a shape-only edit without requiring a duplicate transform", () => {
  assert.doesNotThrow(() => validateCastPose({ partShapes: [part], partShapeModel: "snowman" }, "Akiko"));
  assert.throws(() => validateCastPose({ scale: 0 }, "Akiko"), /không hợp lệ/);
  assert.throws(() => validateCastPose({ partShapeModel: "" }, "Akiko"), /không hợp lệ/);
  assert.throws(() => validateCastPose({ partShapes: [part, part] }, "Akiko"), /trùng/);
});

test("room cast shapes survive serialization and remain scoped to their occupant and room", () => {
  const project = config();
  const living = project.rooms.find(({ id }) => id === "living");
  const kitchen = project.rooms.find(({ id }) => id === "kitchen");
  living.cast = { akiko: { partShapes: [part], partShapeModel: "snowman" } };
  kitchen.cast = { akiko: { partShapes: [{ ...part, bend: -26 }] } };
  living.cameraFx = cameraFx;
  living.cameraFxOff = true;
  const saved = JSON.parse(JSON.stringify(project));
  assert.equal(validateSummerConfig(saved), saved);
  assert.doesNotThrow(() => newSummerState(saved));
  assert.equal(saved.rooms.find(({ id }) => id === "living").cast.akiko.partShapes[0].bend, 28);
  assert.equal(saved.rooms.find(({ id }) => id === "kitchen").cast.akiko.partShapes[0].bend, -26);
  assert.equal(saved.rooms.find(({ id }) => id === "living").cameraFxOff, true);
});

test("room presets reject invalid cast actor and unknown person targets", () => {
  const project = config();
  const room = project.rooms.find(({ id }) => id === "living");
  room.cast = { missing: { partShapes: [part] } };
  assert.throws(() => validateSummerConfig(project), /Thiếu nhân vật missing/);
  delete room.cast;
  room.cameraFx = { ...cameraFx, targetId: "person:missing" };
  assert.throws(() => validateSummerConfig(project), /Hiệu ứng camera/);
  room.cameraFx = cameraFx;
  room.cameraFxOff = 1;
  assert.throws(() => validateSummerConfig(project), /Trạng thái hiệu ứng camera/);
});

test("shared camera settings resolve IDs supplied by each authored stage", () => {
  assert.equal(validateCameraFxOverride({ cameraFxOff: true, cameraFx }, (id) => id === "person:akiko", "Living"), cameraFx);
  assert.throws(() => validateCameraFxOverride({ cameraFx }, () => false, "Living"), /Hiệu ứng camera/);
  assert.throws(() => validateCameraFxOverride({ cameraFx: { ...cameraFx, seconds: 0 } }, () => true, "Living"), /Hiệu ứng camera/);
});
