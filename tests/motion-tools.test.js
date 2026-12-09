import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { BUILTIN_CLIPS, bakeBuiltinClip, createMannequin } from "../src/humanoid.js";
import { EFFECTORS, PosePrior, applyPose, capturePose, posesToClip, solvePose } from "../src/pose-tools.js";
import { bvhToClip, landmarksToClip, parseBvh, smoothTrack, smplMap } from "../src/video-mocap.js";
import { trimClip } from "../src/head-graft.js";
import { copyableClips, transferRig } from "../src/rig-transfer.js";
import { bakeStaticMeshes, bindAutoRig, estimateJoints } from "../src/auto-rig.js";
import { retargetClip } from "../src/retarget.js";

const wpos = (b) => b.getWorldPosition(new T.Vector3());
function rig() {
  const root = createMannequin(1.7);
  root.updateMatrixWorld(true);
  const map = root.userData.rigMap;
  const byName = {};
  root.traverse((n) => n.isBone && (byName[n.name] = n));
  const slots = Object.fromEntries(Object.entries(map).map(([k, v]) => [k, byName[v]]).filter(([, b]) => b));
  const bones = Object.values(byName);
  return { root, map, slots, bones, hips: slots.Hips };
}
const sample = (root, clip, t) => {
  const m = new T.AnimationMixer(root);
  m.clipAction(clip).play();
  m.setTime(t);
  root.updateMatrixWorld(true);
  return m;
};

test("pose to pose: clip tại chỗ, lặp về pose 1", () => {
  const r = rig();
  const k1 = capturePose(r.bones, r.hips);
  const restY = wpos(r.hips).y;
  r.hips.position.x += 0.2;
  r.hips.position.y -= 0.3;
  r.slots.LeftArm.rotateZ(-1);
  r.root.updateMatrixWorld(true);
  const lowY = wpos(r.hips).y;
  const k2 = capturePose(r.bones, r.hips);
  applyPose(k1, r.bones, r.hips);
  r.hips.parent.updateMatrixWorld(true);
  const clip = posesToClip([{ pose: k2, time: 1 }, { pose: k1, time: 0 }], { hips: r.hips.name, hipsParent: r.hips.parent.matrixWorld.clone(), loop: true });
  assert.ok(Math.abs(clip.duration - 2) < 1e-6);
  const restX = wpos(r.hips).x;
  for (const [t, y] of [[0, restY], [1, lowY], [2, restY]]) {
    sample(r.root, clip, t);
    assert.ok(Math.abs(wpos(r.hips).x - restX) < 1e-4, "hông không trôi ngang");
    assert.ok(Math.abs(wpos(r.hips).y - y) < 1e-3, "hông lên xuống theo pose");
  }
  assert.throws(() => posesToClip([{ pose: k1, time: 0 }]), /2 pose/);
  assert.throws(() => posesToClip([{ pose: k1, time: 0 }, { pose: k1, time: 1 }]), /giống hệt/);
});

test("kéo điểm: tay tới đích, chân ghim đứng yên, có prior học từ clip", () => {
  const r = rig();
  const rest = capturePose(r.bones, r.hips);
  const prior = new PosePrior(r.slots, r.root, 1.7);
  for (const def of BUILTIN_CLIPS.slice(0, 4)) {
    applyPose(rest, r.bones, r.hips);
    prior.addClip(bakeBuiltinClip(def), r.bones, r.hips);
  }
  assert.ok(prior.size > 10);
  applyPose(rest, r.bones, r.hips);
  const lf = wpos(r.slots.LeftFoot),
    rf = wpos(r.slots.RightFoot);
  const goal = wpos(r.slots.Head).add(new T.Vector3(0.15, 0.2, 0.1));
  solvePose({ slots: r.slots, bones: r.bones, hips: r.hips, base: rest, targets: { LeftHand: goal, LeftFoot: lf, RightFoot: rf }, prior, natural: 0.5, space: r.root });
  assert.ok(wpos(r.slots.LeftHand).distanceTo(goal) < 0.005);
  assert.ok(wpos(r.slots.LeftFoot).distanceTo(lf) < 0.005);
  const hipsGoal = wpos(r.hips).add(new T.Vector3(0, -0.25, 0));
  solvePose({ slots: r.slots, bones: r.bones, hips: r.hips, base: rest, targets: { Hips: hipsGoal, LeftFoot: lf, RightFoot: rf }, prior, natural: 0.5, space: r.root });
  assert.ok(wpos(r.hips).distanceTo(hipsGoal) < 1e-4);
  assert.ok(wpos(r.slots.RightFoot).distanceTo(rf) < 0.005, "ngồi xuống mà chân vẫn bám sàn");
  assert.ok(EFFECTORS.includes("Hips"));
});

// Landmarks taken from a played clip, in MediaPipe's convention.
function landmarksOf(r, clip, fps = 30) {
  const frames = [];
  const n = Math.floor(clip.duration * fps);
  const m = new T.AnimationMixer(r.root);
  m.clipAction(clip).play();
  for (let i = 0; i < n; i++) {
    m.setTime(i / fps);
    r.root.updateMatrixWorld(true);
    const g = (s) => wpos(r.slots[s]);
    const P = Array.from({ length: 33 }, () => new T.Vector3());
    const head = g("Head"),
      q = r.slots.Head.getWorldQuaternion(new T.Quaternion());
    const side = new T.Vector3(0.07, 0, 0).applyQuaternion(q);
    P[7] = head.clone().add(side);
    P[8] = head.clone().sub(side);
    const set = { 11: "LeftArm", 12: "RightArm", 13: "LeftForeArm", 14: "RightForeArm", 15: "LeftHand", 16: "RightHand", 23: "LeftUpLeg", 24: "RightUpLeg", 25: "LeftLeg", 26: "RightLeg", 27: "LeftFoot", 28: "RightFoot" };
    for (const [j, s] of Object.entries(set)) P[j] = g(s);
    for (const [j, s] of [[17, "LeftHand"], [19, "LeftHand"], [18, "RightHand"], [20, "RightHand"]]) {
      const hq = r.slots[s].getWorldQuaternion(new T.Quaternion());
      P[j] = g(s).add(new T.Vector3(0, 0.08, 0).applyQuaternion(hq));
    }
    for (const [j, s] of [[29, "LeftFoot"], [30, "RightFoot"], [31, "LeftFoot"], [32, "RightFoot"]]) P[j] = g(s).add(new T.Vector3(0, -0.05, j > 30 ? 0.1 : -0.03));
    const c = g("LeftUpLeg").add(g("RightUpLeg")).multiplyScalar(0.5);
    frames.push({ t: i / fps, world: P.map((p) => [p.x - c.x, p.y - c.y, p.z - c.z, 1]), image: null });
  }
  return { fps, frames };
}

test("video → chuyển động: landmark dựng lại đúng động tác", () => {
  const src = rig();
  const clip = bakeBuiltinClip(BUILTIN_CLIPS.find((c) => c.id === "wave") || BUILTIN_CLIPS[0]);
  const track = landmarksOf(src, clip);
  track.frames[5].world = null; // a frame where nobody was found
  const sm = smoothTrack(track, 0);
  assert.equal(sm.P.length, track.frames.length);
  const tgt = rig();
  const out = landmarksToClip(sm, { root: tgt.root, map: tgt.map }, { name: "v" });
  let worst = 0;
  for (const t of [0.2, 0.6, 1.0]) {
    sample(src.root, clip, t);
    sample(tgt.root, out, t);
    for (const s of ["LeftHand", "RightHand", "Head"]) worst = Math.max(worst, wpos(src.slots[s]).sub(wpos(src.hips)).distanceTo(wpos(tgt.slots[s]).sub(wpos(tgt.hips))));
  }
  assert.ok(worst < 0.04, "sai lệch " + worst.toFixed(3));
  assert.throws(() => smoothTrack({ fps: 30, frames: [{ world: null }] }), /Không nhận ra/);
});

test("BVH kiểu SMPL (FlowHMR/GVHMR) được nhận và chuyển sang rig", () => {
  assert.equal(smplMap(["Pelvis", "L_Hip", "L_Knee", "L_Shoulder", "L_Collar"]).LeftArm, "L_Shoulder");
  assert.equal(smplMap(["Hips", "LeftUpLeg"]), null);
  const src = rig();
  const clip = bakeBuiltinClip(BUILTIN_CLIPS[0]);
  const smpl = { Hips: "Pelvis", Spine: "Spine1", Chest: "Spine3", Neck: "Neck", Head: "Head", LeftArm: "L_Shoulder", LeftForeArm: "L_Elbow", LeftHand: "L_Wrist", RightArm: "R_Shoulder", RightForeArm: "R_Elbow", RightHand: "R_Wrist", LeftUpLeg: "L_Hip", LeftLeg: "L_Knee", LeftFoot: "L_Ankle", RightUpLeg: "R_Hip", RightLeg: "R_Knee", RightFoot: "R_Ankle", LeftShoulder: "L_Collar", RightShoulder: "R_Collar", LeftToeBase: "L_Foot", RightToeBase: "R_Foot" };
  const slotOf = new Map(Object.entries(src.map).map(([s, b]) => [b, s]));
  const nm = (b) => smpl[slotOf.get(b.name)] || b.name;
  src.root.updateMatrixWorld(true);
  const restW = new Map(src.bones.map((b) => [b, wpos(b)]));
  const restQ = new Map(src.bones.map((b) => [b, b.getWorldQuaternion(new T.Quaternion())]));
  const list = [];
  let txt = "HIERARCHY\n";
  const walk = (b, root) => {
    list.push(b);
    const o = root ? new T.Vector3() : restW.get(b).clone().sub(restW.get(b.parent));
    txt += (root ? "ROOT " : "JOINT ") + nm(b) + "\n{\nOFFSET " + [o.x, o.y, o.z].map((v) => (v * 100).toFixed(4)).join(" ") + "\nCHANNELS " + (root ? "6 Xposition Yposition Zposition " : "3 ") + "Zrotation Xrotation Yrotation\n";
    const kids = b.children.filter((c) => c.isBone);
    if (!kids.length) txt += "End Site\n{\nOFFSET 0 5 0\n}\n";
    kids.forEach((c) => walk(c, false));
    txt += "}\n";
  };
  walk(src.hips, true);
  const fps = 30,
    n = Math.floor(clip.duration * fps);
  txt += "MOTION\nFrames: " + n + "\nFrame Time: " + (1 / fps).toFixed(6) + "\n";
  const m = new T.AnimationMixer(src.root);
  m.clipAction(clip).play();
  const e = new T.Euler();
  for (let i = 0; i < n; i++) {
    m.setTime(i / fps);
    src.root.updateMatrixWorld(true);
    const row = [];
    const R = (x) => x.getWorldQuaternion(new T.Quaternion()).multiply(restQ.get(x).clone().invert());
    for (const b of list) {
      if (b === src.hips) row.push(...wpos(b).toArray().map((v) => (v * 100).toFixed(4)));
      e.setFromQuaternion(b === src.hips ? R(b) : R(b.parent).invert().multiply(R(b)), "ZXY");
      row.push(...[e.z, e.x, e.y].map((v) => ((v * 180) / Math.PI).toFixed(4)));
    }
    txt += row.join(" ") + "\n";
  }
  assert.equal(parseBvh(txt).map.LeftForeArm, "L_Elbow");
  const tgt = rig();
  const out = bvhToClip(txt, { root: tgt.root, map: tgt.map }, { name: "b" });
  let worst = 0;
  for (const t of [0.3, 0.9]) {
    sample(src.root, clip, t);
    sample(tgt.root, out, t);
    for (const s of ["LeftHand", "RightFoot", "Head"]) worst = Math.max(worst, wpos(src.slots[s]).distanceTo(wpos(tgt.slots[s])));
  }
  assert.ok(worst < 0.06, "sai lệch " + worst.toFixed(3));
});

test("cắt clip giữ đúng đoạn", () => {
  const clip = bakeBuiltinClip(BUILTIN_CLIPS[0]);
  const cut = trimClip(clip, 0.25, 0.75);
  assert.ok(Math.abs(cut.duration - 0.5) < 1e-3);
  const a = clip.tracks[0].createInterpolant().evaluate(0.5);
  const b = cut.tracks[0].createInterpolant().evaluate(0.25);
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-4);
});

test("chép rig: mesh tĩnh nhận khung xương và clip của asset nguồn", () => {
  // Source: an auto-rigged (skinned) mannequin.
  const parts = bakeStaticMeshes(createMannequin(1.7));
  const src = bindAutoRig(parts, estimateJoints(parts).joints);
  const map = src.userData.rigMap;
  const copy = transferRig(bakeStaticMeshes(createMannequin(1.7)), { root: clone(src), map });
  assert.ok(copy.userData.stats.bones > 10);
  const clip = retargetClip({ root: createMannequin(1.7), map: createMannequin(1.7).userData.rigMap, clip: bakeBuiltinClip(BUILTIN_CLIPS[0]) }, { root: clone(src), map }, { name: "c" });
  const [moved] = copyableClips([clip], copy);
  assert.ok(moved && moved.tracks.length);
  const hand = (root) => {
    let b;
    root.traverse((n) => n.isBone && n.name === map.LeftHand && (b ||= n));
    return wpos(b);
  };
  sample(src, clip, 0.5);
  sample(copy, moved, 0.5);
  assert.ok(hand(src).distanceTo(hand(copy)) < 0.03);
});
