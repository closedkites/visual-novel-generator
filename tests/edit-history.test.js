import test from "node:test";
import assert from "node:assert/strict";
import { EditHistory, restoreData } from "../src/edit-history.js";

test("undo, redo and branching operate on complete authored transactions", () => {
  const project = { scenes: [{ id: "room", pose: { hip: 1 } }], clips: [] };
  const history = new EditHistory();
  history.reset(project);
  project.scenes[0].pose.hip = 2;
  project.clips.push({ id: "kneel" });
  assert.ok(history.record(project, { selected: "actor" }));
  assert.equal(history.record(project), false);
  const undo = history.step("undo");
  assert.deepEqual(undo.metadata, { selected: "actor" });
  restoreData(project, undo.value);
  assert.deepEqual(project, {
    scenes: [{ id: "room", pose: { hip: 1 } }],
    clips: [],
  });
  history.sync(project);
  assert.ok(history.canRedo);
  restoreData(project, history.step("redo").value);
  assert.deepEqual(project.clips, [{ id: "kneel" }]);
  assert.equal(project.scenes[0].pose.hip, 2);
  restoreData(project, history.step("undo").value);
  project.scenes[0].pose.hip = 3;
  history.record(project);
  assert.equal(history.canRedo, false);
  assert.equal(history.step("redo"), null);
});

test("restoring a deleted object, references and asset order retains live asset identities", () => {
  const actor = { id: "actor", asset: "glb" };
  const glb = { id: "glb", data: "GLB".repeat(10000) };
  const room = { id: "room" };
  const project = {
    assets: [glb, room],
    objects: [actor],
    camera: { target: "actor" },
  };
  const history = new EditHistory();
  history.reset(project);
  project.assets.reverse();
  project.objects.pop();
  delete project.camera.target;
  history.record(project);
  restoreData(project, history.step("undo").value);
  assert.equal(project.assets[0], glb);
  assert.equal(project.assets[1], room);
  assert.deepEqual(project.objects, [actor]);
  assert.equal(project.camera.target, "actor");
  project.objects[0].asset = "changed";
  restoreData(project, history.step("redo").value);
  restoreData(project, history.step("undo").value);
  assert.equal(project.objects[0].asset, "glb");
});

test("bounded history, undefined properties and external edits", () => {
  const history = new EditHistory(2);
  const doc = { value: 0, first: undefined };
  history.reset(doc);
  delete doc.first;
  doc.second = undefined;
  assert.ok(history.record(doc));
  restoreData(doc, history.step("undo").value);
  assert.deepEqual(Object.keys(doc), ["value", "first"]);
  for (let value = 1; value <= 4; value++) {
    doc.value = value;
    history.record(doc);
  }
  assert.equal(history.step("undo").value.value, 3);
  assert.equal(history.step("undo").value.value, 2);
  assert.equal(history.step("undo"), null);
  doc.value = 11;
  history.sync(doc);
  assert.equal(history.canUndo, false);
  assert.equal(history.canRedo, false);
});
