import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { createMannequin } from "../src/humanoid.js";
import { connectCharacters, solveHandContacts } from "../src/contacts.js";
import { duplicate } from "../src/composition.js";
import { boneInfluence, partRegionWeights } from "../src/part-region-weight.js";
import { setJointWeight } from "../src/weight-brush.js";
import { playerParts, readBoot, scenePackage } from "../src/player-export.js";

function actor(id, x) {
  const model = createMannequin();
  const node = new T.Group();
  node.add(model);
  node.position.set(x, 0, 0);
  return { kind: "glb", model, node, o: { id, visible: true, p: [x, 0, 0] } };
}
test("paired hands meet without scaling bones and survive scene duplication", () => {
  const a = actor("A", 0),
    b = actor("B", 2);
  const items = new Map([
    ["A", a],
    ["B", b],
  ]);
  connectCharacters(a, b, "hands", true);
  a.node.position.fromArray(a.o.p);
  const pin = a.o.ikPins[0];
  const left = a.model.getObjectByName(pin.bone),
    right = b.model.getObjectByName(pin.attach.bone);
  const length = left.position.length();
  for (const offset of [0, 0.1, 0.2]) {
    b.node.position.y = offset;
    solveHandContacts(items);
    assert.ok(
      left
        .getWorldPosition(new T.Vector3())
        .distanceTo(right.getWorldPosition(new T.Vector3())) < 0.0001,
    );
    assert.equal(left.position.length(), length);
  }
  const copy = duplicate(
    { id: "scene", objects: [a.o, b.o], ui: [], sounds: [], dialogue: [] },
    "copy",
  );
  assert.equal(copy.objects[0].ikPins[0].attach.object, copy.objects[1].id);
  assert.equal(pin.attach.object, "B");
});

test("bone mask isolates neighbours and edited weights stay normalized", () => {
  const g = new T.BufferGeometry();
  g.setAttribute(
    "position",
    new T.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3),
  );
  g.setAttribute(
    "skinIndex",
    new T.Uint16BufferAttribute([0, 1, 2, 3, 1, 2, 3, 4], 4),
  );
  g.setAttribute(
    "skinWeight",
    new T.Float32BufferAttribute([1, 0, 0, 0, 0.4, 0.3, 0.2, 0.1], 4),
  );
  const region = { center: [0, 0, 0], size: [1, 1, 1], bone: 0 };
  assert.deepEqual(
    [...partRegionWeights(g.attributes.position, region, undefined, g)],
    [1, 0],
  );
  setJointWeight(g, 1, 0, 0.55, 1);
  assert.ok(Math.abs(boneInfluence(g, 0, 1) - 0.55) < 1e-6);
  setJointWeight(g, 0, 0, 0, 1);
  assert.equal(boneInfluence(g, 1, 0), 1);
  for (let i = 0; i < 2; i++)
    assert.ok(
      Math.abs(
        new T.Vector4()
          .fromBufferAttribute(g.attributes.skinWeight, i)
          .dot(new T.Vector4(1, 1, 1, 1)) - 1,
      ) < 1e-6,
    );
});

test("single-scene package follows dialogue cycles, drops unrelated assets and restores chunked GLB", () => {
  const data = "data:model/gltf-binary;base64," + "a".repeat(1100000);
  const scene = (id, nextSceneId) => ({
    id,
    name: id,
    objects: [{ asset: id }],
    ui: [],
    sounds: [],
    dialogue: [],
    interaction: { choices: [{ nextSceneId }] },
  });
  const project = {
    projectId: "demo",
    assets: [{ id: "b", data }, { id: "unused" }, { id: "a" }],
    media: [],
    story: { characters: [], backgrounds: [] },
    scenes: [scene("unused", ""), scene("a", "b"), scene("b", "a")],
  };
  const single = scenePackage(project, project.scenes[2], () => ({
    id: "entry",
  }));
  assert.deepEqual(
    single.scenes.map((s) => s.id),
    ["b", "a"],
  );
  assert.equal(single.assets.length, 2);
  const template =
    '<script id="bootData" type="application/json">null</script>';
  const text = playerParts(template, { mode: "single", project: single }).join(
    "",
  );
  const scripts = new Map(
    [...text.matchAll(/<script [^>]*id="([^"]+)"[^>]*>(.*?)<\/script>/gs)].map(
      ([, id, textContent]) => [
        id,
        {
          textContent,
          remove() {
            scripts.delete(id);
          },
        },
      ],
    ),
  );
  assert.equal(
    readBoot({ getElementById: (id) => scripts.get(id) }).project.assets[0]
      .data,
    data,
  );
  assert.equal(scripts.size, 0);
  assert.equal(project.assets[0].data, data);
});
