import assert from "node:assert/strict";
import test from "node:test";
import { Quaternion, Vector3 } from "three";
import { createMannequin, rigBones } from "../src/humanoid.js";
import { applyPose, capturePose, mirrorPose, poseFromClip, posesToClip, solvePose } from "../src/pose-tools.js";

function rig() {
  const space = createMannequin(1.7);
  const bones = rigBones(space);
  const byName = new Map(bones.map((bone) => [bone.name, bone]));
  const slots = Object.fromEntries(Object.entries(space.userData.rigMap).map(([slot, name]) => [slot, byName.get(name)]));
  return { space, bones, slots, hips: slots.Hips };
}

const world = (bone) => bone.getWorldPosition(new Vector3());
const orientation = (bone) => bone.getWorldQuaternion(new Quaternion());

test("reflects motion relative to an asymmetric rig in its own model space", () => {
  const character = rig();
  const { space, bones, slots, hips } = character;
  space.rotateY(0.6);
  slots.RightArm.rotateX(0.2);
  const rest = capturePose(bones, hips);
  const bind = orientation(slots.RightArm);
  slots.LeftArm.rotateY(0.7);
  hips.position.x += 0.2;
  const pose = capturePose(bones, hips);
  const reflected = mirrorPose(pose, rest, character);
  assert.deepEqual(capturePose(bones, hips), pose, "reflection preserves the current viewport pose");
  applyPose(reflected, bones, hips);
  assert.ok(orientation(slots.RightArm).angleTo(bind) > 0.6);
  assert.ok(Math.abs(hips.position.x - rest.hips[0] + 0.2) < 1e-7);
  const twice = mirrorPose(reflected, rest, character);
  for (const name in pose.q) {
    const a = new Quaternion().fromArray(twice.q[name]).normalize();
    const b = new Quaternion().fromArray(pose.q[name]).normalize();
    assert.ok(a.angleTo(b) < 1e-6, name);
  }
});

test("keeps exact authored frames, static authored joints, and bounded spline segments", () => {
  const character = rig();
  const { bones, hips, slots } = character;
  const rest = capturePose(bones, hips);
  const keys = [0, 0.317, 0.931, 1.219].map((time, i) => {
    slots.LeftArm.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), 0.4);
    slots.RightForeArm.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), [0.4, 0.5, 0.5, 1][i]);
    hips.position.y = rest.hips[1] + [0, 0.1, 0.1, 0.6][i];
    return { time, pose: capturePose(bones, hips) };
  });
  const clip = posesToClip(keys, { hips: hips.name, rest, interpolation: "spline" });
  applyPose(rest, bones, hips);
  for (const { time, pose } of keys) {
    poseFromClip(clip, time, bones, hips);
    const q = new Quaternion().fromArray(pose.q[slots.RightForeArm.name]);
    assert.ok(slots.RightForeArm.quaternion.angleTo(q) < 1e-6);
    assert.ok(Math.abs(hips.position.y - pose.hips[1]) < 1e-6);
  }
  for (const time of [0.4, 0.5, 0.6, 0.7, 0.8]) {
    poseFromClip(clip, time, bones, hips);
    assert.ok(Math.abs(slots.RightForeArm.quaternion.angleTo(new Quaternion()) - 0.5) < 1e-6);
    assert.ok(Math.abs(hips.position.y - keys[1].pose.hips[1]) < 1e-6);
  }
  assert.ok(Math.abs(slots.LeftArm.quaternion.angleTo(new Quaternion()) - 0.4) < 1e-6);
  assert.throws(() => posesToClip([keys[0], keys[0], keys[1]]), /phải tăng dần/);
});

test("pulling a straight limb can bend it while preserving lengths and the pinned foot", () => {
  const character = rig();
  const { bones, hips, slots } = character;
  const rest = capturePose(bones, hips);
  const hand = world(slots.LeftHand);
  const shoulder = world(slots.LeftArm);
  const elbow = world(slots.LeftForeArm);
  const pinnedFoot = world(slots.LeftFoot);
  const goal = hand.clone().lerp(shoulder, 0.25);
  solvePose({ ...character, base: rest, targets: { LeftHand: goal, LeftFoot: pinnedFoot }, active: "LeftHand" });
  assert.ok(world(slots.LeftHand).distanceTo(goal) < 1e-6);
  assert.ok(world(slots.LeftFoot).distanceTo(pinnedFoot) < 1e-6);
  assert.ok(Math.abs(world(slots.LeftArm).distanceTo(world(slots.LeftForeArm)) - shoulder.distanceTo(elbow)) < 1e-6);
  assert.ok(Math.abs(world(slots.LeftHand).distanceTo(world(slots.LeftForeArm)) - hand.distanceTo(elbow)) < 1e-6);
});
