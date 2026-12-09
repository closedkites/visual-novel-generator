import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AnimationClip,
  AnimationMixer,
  Bone,
  BoxGeometry,
  Group,
  Mesh,
  Vector3,
  VectorKeyframeTrack,
} from "three";
import {
  canDragPoseJoint,
  evaluateModelPose,
  jointAdjustmentGuide,
  poseJoints,
  sampleModelPose,
} from "../src/model-pose.js";
import { installPartEditing } from "../src/part-shapes.js";
import { validateCastPose } from "../src/part-shape-data.js";

function bone(parent, name, position) {
  const joint = new Bone();
  joint.name = name;
  joint.position.fromArray(position);
  parent.add(joint);
  return joint;
}

function modelItem(model, pose) {
  const node = new Group();
  node.add(model);
  return { kind: "glb", node, model, o: { modelPose: pose } };
}

function leg(parent, side, x) {
  const thigh = bone(parent, "Thigh_" + side, [x, 0, 0]);
  bone(thigh, "KneeFold_" + side, [0, -0.55, 0.45]);
  const knee = bone(thigh, "Shin_" + side, [0, -0.55, 0.45]);
  return { thigh, knee, foot: bone(knee, "Foot_" + side, [0, 0, -0.72]) };
}

const position = (node) => node.getWorldPosition(new Vector3());
const close = (a, b) =>
  assert.ok(a.distanceTo(b) < 1e-5, `${a.toArray()} ≠ ${b.toArray()}`);

test("the imported Root/Thigh/Shin rig raises the pelvis while kneeling feet stay planted", () => {
  const model = new Group();
  model.add(new Mesh(new BoxGeometry(1, 2, 1)));
  const root = bone(model, "Root", [0, 0.75, 0]);
  const left = leg(root, "L", 0.18);
  const right = leg(root, "R", -0.18);
  const item = modelItem(model, {
    joints: [],
    regions: [],
    adjustments: { hipRise: 8 },
  });
  const planted = [position(left.foot), position(right.foot)];
  const original = position(root);
  const mappings = poseJoints(item);
  assert.equal(mappings.find(({ name }) => name === "Root").group, "hip");
  assert.equal(mappings.find(({ name }) => name === "Shin_L").group, "knee");
  assert.equal(mappings.find(({ name }) => name === "KneeFold_L").group, "");
  const path = (name) => mappings.find((row) => row.name === name).path;
  assert.equal(canDragPoseJoint(item, path("Root"), "hipRise"), true);
  assert.equal(
    canDragPoseJoint(item, path("KneeFold_L"), "kneeOpening"),
    false,
  );
  const hipGuide = jointAdjustmentGuide(item, path("Root"), "hipRise");
  close(hipGuide.point, original);
  close(hipGuide.change, new Vector3(0, 0.02, 0));
  assert.ok(
    jointAdjustmentGuide(item, path("Shin_L"), "kneeOpening").change.x > 0,
  );
  assert.ok(
    jointAdjustmentGuide(item, path("Shin_R"), "kneeOpening").change.x < 0,
  );
  evaluateModelPose(item);
  const lifted = position(root);
  assert.ok(lifted.y > original.y + 0.12);
  close(position(left.foot), planted[0]);
  close(position(right.foot), planted[1]);
  evaluateModelPose(item);
  close(position(root), lifted);
  item.o.modelPose.adjustments = { kneeOpening: 35 };
  evaluateModelPose(item);
  assert.ok(position(left.knee).x > 0.3);
  assert.ok(position(right.knee).x < -0.3);
  close(position(root), original);
});

test("bone edits compose with the sampled animation and clear without transform accumulation", () => {
  const model = new Group();
  const joint = bone(model, "Forearm_L", [0, 1, 0]);
  const unaffected = bone(model, "Head", [0, 2, 0]);
  const track = new VectorKeyframeTrack(
    "Forearm_L.position",
    [0, 1],
    [0, 1, 0, 0, 2, 0],
  );
  const mixer = new AnimationMixer(model);
  mixer.clipAction(new AnimationClip("Move", 1, [track])).play();
  const item = modelItem(model, {
    joints: [
      { path: "0", rotation: [0, 20, 0], translation: [0.4, 0, 0] },
      { path: "1", rotation: [0, 0, 0], translation: [0, 0.1, 0] },
    ],
    regions: [],
  });
  evaluateModelPose(item, () => mixer.update(0.25));
  close(joint.position, new Vector3(0.4, 1.25, 0));
  evaluateModelPose(item, () => mixer.update(0.25));
  close(joint.position, new Vector3(0.4, 1.5, 0));
  close(unaffected.position, new Vector3(0, 2.1, 0));
  delete item.o.modelPose;
  evaluateModelPose(item, () => mixer.update(0.25));
  close(joint.position, new Vector3(0, 1.75, 0));
  close(unaffected.position, new Vector3(0, 2, 0));
  assert.equal(joint.quaternion.y, 0);
});

test("a static merged mesh keeps the shared source and vertices outside the pose region unchanged", async () => {
  class World {
    constructor() {
      this.items = new Map();
    }
    async populate(item) {
      this.items.set("cast", item);
    }
  }
  installPartEditing(World);
  const source = new BoxGeometry(2, 2, 2, 2, 2, 2);
  const model = new Group(),
    other = new Mesh(source);
  const changed = new Mesh(source);
  model.add(changed);
  const pose = {
    joints: [],
    regions: [
      {
        id: "left",
        name: "Đầu gối",
        path: "0",
        region: { center: [1, 0, 0], size: [1.5, 3, 3] },
        pivot: [1, 0, 0],
        rotation: [0, 0, 0],
        translation: [0, 0.4, 0],
      },
    ],
  };
  const world = new World();
  const item = modelItem(model, pose);
  await world.populate(item);
  assert.deepEqual(world.listPoseJoints("cast"), []);
  assert.notEqual(changed.geometry, source);
  assert.equal(other.geometry, source);
  const start = source.getAttribute("position"),
    finish = changed.geometry.getAttribute("position");
  for (let i = 0; i < start.count; i++) {
    const original = new Vector3().fromBufferAttribute(start, i);
    const posed = new Vector3().fromBufferAttribute(finish, i);
    if (original.x === 1) original.y += 0.4;
    close(posed, original);
  }
  const geometry = changed.geometry;
  world.applyModelPose("cast", null);
  assert.equal(changed.geometry, source);
  world.applyModelPose("cast");
  assert.notEqual(changed.geometry, source);
  assert.notEqual(changed.geometry, geometry);
  world.applyPartShapes("cast", [
    { path: "0", axis: "y", bendAxis: "x", length: 1.5 },
  ]);
  assert.notEqual(changed.geometry, source);
  assert.ok(changed.geometry.boundingBox.max.y > geometry.boundingBox.max.y);
});

test("serialized room and VN pose records preserve both model guard and ranges", () => {
  const pose = {
    modelPoseModel: "glb",
    modelPose: {
      adjustments: { legSpread: 18, kneeOpening: 30 },
      regions: [],
      joints: [
        { path: "0/2", rotation: [0, 0, 15], translation: [0, 0.05, 0] },
      ],
    },
  };
  validateCastPose(JSON.parse(JSON.stringify(pose)), "Character");
  assert.throws(
    () => validateCastPose({ ...pose, modelPoseModel: "" }, "Character"),
    /mô hình/,
  );
  assert.throws(
    () =>
      validateCastPose(
        {
          ...pose,
          modelPose: { ...pose.modelPose, adjustments: { hipRise: 100 } },
        },
        "Character",
      ),
    /Tư thế/,
  );
});

test("animated region masks reuse vertex buffers and restore the old mask on a scrub", async () => {
  class World {
    constructor() {
      this.items = new Map();
    }
    async populate(item) {
      this.items.set("cast", item);
    }
  }
  installPartEditing(World);
  const source = new BoxGeometry(2, 2, 2, 2, 2, 2);
  const model = new Group();
  const mesh = new Mesh(source);
  model.add(mesh);
  const pose = (side, amount) => ({
    joints: [],
    regions: [
      {
        id: "region",
        path: "0",
        region: { center: [side, 0, 0], size: [1.5, 3, 3] },
        pivot: [side, 0, 0],
        rotation: [0, 0, 0],
        translation: [0, amount, 0],
      },
    ],
  });
  const world = new World();
  const item = modelItem(model, undefined);
  item.o.poseTrack = {
    keys: [
      { time: 0, pose: pose(1, 0.4) },
      { time: 2, pose: pose(-1, 0.6) },
    ],
  };
  await world.populate(item);
  function frame(time) {
    const changed = sampleModelPose(item, time);
    if (changed) world.updatePoseTrackGeometry("cast");
    return changed;
  }
  assert.equal(frame(0), true);
  const output = mesh.geometry;
  const buffer = output.getAttribute("position");
  const original = source.getAttribute("position");
  const left = Array.from({ length: original.count }, (_, index) => index).find(
    (index) => original.getX(index) === -1,
  );
  const right = Array.from(
    { length: original.count },
    (_, index) => index,
  ).find((index) => original.getX(index) === 1);
  assert.ok(Math.abs(buffer.getY(right) - original.getY(right) - 0.4) < 1e-6);
  frame(1);
  assert.equal(mesh.geometry, output);
  assert.equal(output.getAttribute("position"), buffer);
  assert.equal(buffer.getY(right), original.getY(right));
  assert.equal(buffer.getY(left), original.getY(left));
  frame(2);
  assert.ok(Math.abs(buffer.getY(left) - original.getY(left) - 0.6) < 1e-6);
  assert.equal(frame(8), false);
  delete item.o.poseTrack;
  assert.equal(frame(8), true);
  assert.equal(mesh.geometry, source);
  assert.equal(mesh.frustumCulled, true);
});

test("sampled keyframes remain an overlay on the imported clip regardless of scrubbing order", () => {
  const model = new Group();
  const joint = bone(model, "Knee", [0, 0, 0]);
  const item = modelItem(model, undefined);
  item.o.poseTrack = {
    keys: [
      {
        time: 2,
        pose: {
          joints: [{ path: "0", rotation: [0, 0, 0], translation: [0, 4, 0] }],
          regions: [],
        },
      },
    ],
  };
  const track = new VectorKeyframeTrack(
    "Knee.position",
    [0, 2],
    [0, 0, 0, 2, 0, 0],
  );
  const mixer = new AnimationMixer(model);
  mixer.clipAction(new AnimationClip("Move", 2.1, [track])).play();
  for (const seconds of [2, 0.5, 1, 0, 1]) {
    sampleModelPose(item, seconds);
    evaluateModelPose(item, () => mixer.setTime(seconds));
    const t = seconds / 2;
    close(joint.position, new Vector3(seconds, 4 * t * t * (3 - 2 * t), 0));
  }
});
