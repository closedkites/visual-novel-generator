import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import {
  SLOTS,
  SLOT_CHILD,
  BUILTIN_CLIPS,
  autoMapBones,
  bakeBuiltinClip,
  createMannequin,
  faceOnlyClips,
  missingCore,
  rigBones,
} from "../src/humanoid.js";
import { retargetClip } from "../src/retarget.js";
import { bakeStaticMeshes, bindAutoRig, estimateJoints } from "../src/auto-rig.js";

const tree = ([name, ...kids]) => {
  const b = new T.Bone();
  b.name = name;
  kids.forEach((k) => b.add(tree(k)));
  return b;
};

test("autoMapBones nhận Mixamo, Unreal và rig đặt tên số", () => {
  const mixamo = ["mixamorig_Hips", ["mixamorig_Spine", ["mixamorig_Spine1", ["mixamorig_Spine2", ["mixamorig_Neck", ["mixamorig_Head"]], ["mixamorig_LeftShoulder", ["mixamorig_LeftArm", ["mixamorig_LeftForeArm", ["mixamorig_LeftHand"]]]], ["mixamorig_RightShoulder", ["mixamorig_RightArm", ["mixamorig_RightForeArm", ["mixamorig_RightHand"]]]]]]], ["mixamorig_LeftUpLeg", ["mixamorig_LeftLeg", ["mixamorig_LeftFoot", ["mixamorig_LeftToeBase"]]]], ["mixamorig_RightUpLeg", ["mixamorig_RightLeg", ["mixamorig_RightFoot", ["mixamorig_RightToeBase"]]]]];
  const m = autoMapBones(rigBones(tree(mixamo)));
  assert.deepEqual(missingCore(m), []);
  assert.equal(m.LeftHand, "mixamorig_LeftHand");
  assert.equal(m.RightUpLeg, "mixamorig_RightUpLeg");

  const unreal = ["pelvis", ["spine_01", ["spine_02", ["spine_03", ["neck_01", ["head"]], ["clavicle_l", ["upperarm_l", ["lowerarm_l", ["hand_l"]]]], ["clavicle_r", ["upperarm_r", ["lowerarm_r", ["hand_r"]]]]]]], ["thigh_l", ["calf_l", ["foot_l", ["ball_l"]]]], ["thigh_r", ["calf_r", ["foot_r", ["ball_r"]]]]];
  const u = autoMapBones(rigBones(tree(unreal)));
  assert.deepEqual(missingCore(u), []);
  assert.equal(u.LeftForeArm, "lowerarm_l");
  assert.equal(u.RightLeg, "calf_r");

  const mq = createMannequin();
  let i = 0;
  mq.traverse((n) => n.isBone && (n.name = "Bone" + i++));
  const s = autoMapBones(rigBones(mq));
  assert.deepEqual(missingCore(s), []);
  assert.equal(s.LeftHand, mq.userData.bones.LeftHand.name);
});

test("các clip có sẵn hợp lệ", () => {
  for (const def of BUILTIN_CLIPS) assert.ok(bakeBuiltinClip(def).validate(), def.id);
});

test("retarget giữ hướng xương giữa rig T-pose và A-pose khác cỡ", () => {
  const src = createMannequin(1.7);
  const tgt = createMannequin(1.2);
  const b = tgt.userData.bones;
  const map = {};
  for (const [s] of SLOTS) {
    b[s].name = "X_" + s;
    map[s] = "X_" + s;
  }
  const restArms = () => {
    b.LeftArm.quaternion.setFromAxisAngle(new T.Vector3(0, 0, 1), -0.9);
    b.RightArm.quaternion.setFromAxisAngle(new T.Vector3(0, 0, 1), 0.9);
  };
  restArms();
  const v1 = new T.Vector3(),
    v2 = new T.Vector3(),
    v3 = new T.Vector3(),
    v4 = new T.Vector3();
  for (const name of ["wave", "walk"]) {
    const clip = bakeBuiltinClip(BUILTIN_CLIPS.find((c) => c.id === name));
    const out = retargetClip({ root: src, map: src.userData.rigMap, clip }, { root: tgt, map }, {});
    const t = Math.min(0.37, clip.duration);
    const ms = new T.AnimationMixer(src);
    const mt = new T.AnimationMixer(tgt);
    for (const [mixer, c] of [[ms, clip], [mt, out]]) {
      const a = mixer.clipAction(c);
      a.play();
      a.time = t;
      mixer.update(0);
    }
    src.updateMatrixWorld(true);
    tgt.updateMatrixWorld(true);
    let worst = 0;
    for (const [slot, child] of Object.entries(SLOT_CHILD)) {
      const sb = src.userData.bones;
      const d1 = sb[child].getWorldPosition(v1).sub(sb[slot].getWorldPosition(v2)).normalize();
      const d2 = b[child].getWorldPosition(v3).sub(b[slot].getWorldPosition(v4)).normalize();
      worst = Math.max(worst, d1.angleTo(d2));
    }
    assert.ok(worst < (2 * Math.PI) / 180, name + " lệch " + ((worst * 180) / Math.PI).toFixed(2) + "°");
    ms.stopAllAction();
    mt.stopAllAction();
  }
});

test("auto-rig ước lượng khớp đúng dù đơn vị mô hình lạ, rồi gắn xương", () => {
  const mq = createMannequin(1.7);
  mq.scale.setScalar(37);
  const wrap = new T.Group();
  wrap.add(mq);
  const parts = bakeStaticMeshes(wrap);
  const est = estimateJoints(parts);
  mq.updateMatrixWorld(true);
  for (const [s] of SLOTS) {
    const truth = mq.userData.bones[s].getWorldPosition(new T.Vector3());
    const err = new T.Vector3().fromArray(est.joints[s]).distanceTo(truth) / est.height;
    assert.ok(err < 0.06, s + " lệch " + (err * 100).toFixed(1) + "% chiều cao");
  }
  const rig = bindAutoRig(parts, est.joints);
  assert.ok(rig.children.some((c) => c.isSkinnedMesh));
  assert.deepEqual(missingCore(rig.userData.rigMap), []);
});

const wp = (b) => b.getWorldPosition(new T.Vector3());
function sample(root, clip, t) {
  const mixer = new T.AnimationMixer(root);
  const a = mixer.clipAction(clip);
  a.play();
  a.time = t;
  mixer.update(0);
  root.updateMatrixWorld(true);
  return mixer;
}

test("retarget giữ tư thế nằm, kể cả khi rig nguồn có Armature xoay và thu nhỏ", () => {
  const src = new T.Group();
  const mq = createMannequin(1.7);
  src.add(mq);
  const arm = new T.Group();
  arm.name = "Armature";
  arm.rotation.x = Math.PI / 2;
  arm.scale.setScalar(0.01);
  src.add(arm);
  src.updateMatrixWorld(true);
  const hips = mq.userData.bones.Hips;
  arm.attach(hips);
  src.updateMatrixWorld(true);
  const lie = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2).multiply(hips.getWorldQuaternion(new T.Quaternion()));
  const local = hips.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(lie);
  const lp = hips.parent.worldToLocal(new T.Vector3(0, 0.15, 0));
  const clip = new T.AnimationClip("Nằm", 1, [
    new T.QuaternionKeyframeTrack(hips.name + ".quaternion", [0, 1], [...local.toArray(), ...local.toArray()]),
    new T.VectorKeyframeTrack(hips.name + ".position", [0, 1], [...lp.toArray(), ...lp.toArray()]),
  ]);
  const tgt = createMannequin(1.2);
  const out = retargetClip({ root: src, map: mq.userData.rigMap, clip }, { root: tgt, map: tgt.userData.rigMap }, {});
  sample(tgt, out, 0.5);
  const b = tgt.userData.bones;
  const spine = wp(b.Head).sub(wp(b.Hips)).normalize();
  assert.ok(Math.abs(spine.y) < 0.1, "thân phải nằm ngang, y=" + spine.y.toFixed(2));
  assert.ok(wp(b.Hips).y < 0.3);
});

test("retarget báo lỗi khi clip không gắn được vào xương nào", () => {
  const src = createMannequin(1.7);
  const tgt = createMannequin(1.2);
  const clip = new T.AnimationClip("Lạc", 1, [new T.QuaternionKeyframeTrack("KhongCo.quaternion", [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]);
  assert.throws(() => retargetClip({ root: src, map: src.userData.rigMap, clip }, { root: tgt, map: tgt.userData.rigMap }, {}), /không gắn được/);
});

test("vỗ tay vẫn chạm tay trên nhân vật vai rộng hơn", () => {
  const src = createMannequin(1.7);
  const clip = bakeBuiltinClip(BUILTIN_CLIPS.find((c) => c.id === "clap"));
  // Find the clap moment on the source.
  let best = { d: Infinity, t: 0 };
  for (let t = 0; t <= clip.duration; t += clip.duration / 40) {
    const m = sample(src, clip, t);
    const d = wp(src.userData.bones.LeftHand).distanceTo(wp(src.userData.bones.RightHand));
    if (d < best.d) best = { d, t };
    m.stopAllAction();
    m.uncacheRoot(src);
  }
  const src2 = createMannequin(1.7);
  const make = () => {
    const tgt = createMannequin(1.5);
    tgt.userData.bones.LeftShoulder.position.x += 0.06;
    tgt.userData.bones.RightShoulder.position.x -= 0.06;
    tgt.updateMatrixWorld(true);
    return tgt;
  };
  const gap = (ik) => {
    const tgt = make();
    const out = retargetClip({ root: src2, map: src2.userData.rigMap, clip }, { root: tgt, map: tgt.userData.rigMap }, { ik });
    sample(tgt, out, best.t);
    return wp(tgt.userData.bones.LeftHand).distanceTo(wp(tgt.userData.bones.RightHand));
  };
  const without = gap(false),
    withIk = gap(true);
  assert.ok(withIk < without, "IK phải kéo hai tay lại gần: " + withIk.toFixed(3) + " / " + without.toFixed(3));
  assert.ok(withIk < best.d * (1.5 / 1.7) + 0.03, "hai tay cách " + withIk.toFixed(3));
});

test("retarget giữ độ cao hông khi chỉ một rig có xương ngón chân", () => {
  const src = createMannequin(1.7);
  const srcMap = { ...src.userData.rigMap };
  delete srcMap.LeftToeBase;
  delete srcMap.RightToeBase;
  const hips = src.userData.bones.Hips;
  const rest = hips.position.clone();
  const low = rest.clone();
  low.y = 0.2;
  const clip = new T.AnimationClip("Hạ hông", 1, [
    new T.VectorKeyframeTrack(hips.name + ".position", [0, 1], [...low.toArray(), ...low.toArray()]),
  ]);
  const tgt = createMannequin(1.7);
  const out = retargetClip({ root: src, map: srcMap, clip }, { root: tgt, map: tgt.userData.rigMap }, { ik: false });
  sample(tgt, out, 0.5);
  const m = sample(src, clip, 0.5);
  const sy = wp(src.userData.bones.Hips).y,
    ty = wp(tgt.userData.bones.Hips).y;
  m.stopAllAction();
  assert.ok(Math.abs(sy - ty) < 0.01, "hông nguồn " + sy.toFixed(3) + " / đích " + ty.toFixed(3));
});

test("autoMapBones: rig không có xương cổ, mỗi xương chỉ nhận một vị trí", () => {
  const rig = tree(["Root", ["Spine_01", ["Spine_02", ["Head_jnt", ["Hair_A"]],
    ["Clavicle_L", ["UpperArm_L", ["Forearm_L", ["Hand_L"]]]],
    ["Clavicle_R", ["UpperArm_R", ["Forearm_R", ["Hand_R"]]]]]],
    ["Thigh_L", ["Shin_L", ["Foot_L"]]], ["Thigh_R", ["Shin_R", ["Foot_R"]]]]);
  const map = autoMapBones(rigBones(rig));
  const used = Object.values(map);
  assert.equal(new Set(used).size, used.length, "trùng xương: " + JSON.stringify(map));
  assert.deepEqual(missingCore(map), []);
  assert.notEqual(map.Neck, map.Head);
});

test("faceOnlyClips nhận ra clip chỉ đổi biểu cảm", () => {
  const face = new T.AnimationClip("Cười", 1, [new T.NumberKeyframeTrack("Face.morphTargetInfluences[0]", [0, 1], [0, 1])]);
  const walk = new T.AnimationClip("Đi", 1, [new T.QuaternionKeyframeTrack("Hips.quaternion", [0, 1], [0, 0, 0, 1, 0, 0, 0, 1])]);
  assert.deepEqual(faceOnlyClips([face, walk]), ["Cười"]);
});
