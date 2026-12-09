// Copy an animation from one humanoid rig to another. Each mapped bone takes
// the source bone's world direction (so T-pose and A-pose rigs agree) plus
// its twist; the hips move by the source's hip motion scaled to leg length.
// Hips and chest also copy the source's left/right axis, so lying, rolling
// and turning poses keep their facing whatever the rest pose of either rig.
// Finally feet are planted and touching hands are kept together with
// two-bone IK, so different body proportions do not break contacts.
import {
  AnimationClip,
  AnimationMixer,
  LoopOnce,
  Matrix4,
  PropertyBinding,
  Quaternion,
  QuaternionKeyframeTrack,
  Vector3,
  VectorKeyframeTrack,
} from "three";
import { SLOTS, SLOT_CHILD } from "./humanoid.js";

function resolve(root, map) {
  const bones = {};
  const byName = new Map();
  root.traverse((n) => n.isBone && byName.set(n.name, n));
  for (const [slot] of SLOTS) {
    const b = map?.[slot] && byName.get(map[slot]);
    if (b) bones[slot] = b;
  }
  return bones;
}
const depth = (n) => {
  let d = 0;
  for (let p = n.parent; p; p = p.parent) d++;
  return d;
};
function snapshot(bones) {
  const out = {};
  for (const [slot, b] of Object.entries(bones))
    out[slot] = {
      q: b.getWorldQuaternion(new Quaternion()),
      p: b.getWorldPosition(new Vector3()),
    };
  return out;
}
// Lowest foot joint. Pass the slots both rigs share: a rig with toe bones
// would otherwise measure to the toes and the other to the ankles, which
// skews the leg ratio by the height of the ankle.
function footY(snap, slots = ["LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase"]) {
  const ys = slots
    .map((s) => snap[s]?.p.y)
    .filter(Number.isFinite);
  return ys.length ? Math.min(...ys) : 0;
}

// Put every bone that hangs under another skinned bone into its bind pose
// (the pose the mesh was modelled in). Node transforms stored in a GLB are
// sometimes the first frame of an animation, e.g. already lying down, which
// would make that frame look like "no motion" to the retargeter.
function bindLocals(root) {
  root.updateMatrixWorld(true);
  const inverses = new Map();
  root.traverse((n) => {
    if (!n.isSkinnedMesh || !n.skeleton) return;
    n.skeleton.bones.forEach((b, i) => {
      if (b && !inverses.has(b)) inverses.set(b, n.skeleton.boneInverses[i]);
    });
  });
  const m = new Matrix4();
  const bones = [...inverses.keys()].sort((a, b) => depth(a) - depth(b));
  for (const b of bones) {
    const parent = inverses.get(b.parent);
    if (!parent) continue;
    m.copy(inverses.get(b)).invert().premultiply(parent);
    m.decompose(b.position, b.quaternion, b.scale);
  }
  root.updateMatrixWorld(true);
}

// Turn `want` about `axis` so `from` (already rotated by want) lines up
// with `to` in the plane perpendicular to the axis.
function alignAbout(want, axis, from, to) {
  const a = from.clone().addScaledVector(axis, -from.dot(axis));
  const b = to.clone().addScaledVector(axis, -to.dot(axis));
  if (a.lengthSq() < 1e-10 || b.lengthSq() < 1e-10) return;
  a.normalize();
  b.normalize();
  const angle = Math.atan2(axis.dot(a.clone().cross(b)), a.dot(b));
  want.premultiply(new Quaternion().setFromAxisAngle(axis, angle));
}

// Rotate `bone` in world space so `from` moves toward `to` around `pivot`.
export function swingBone(bone, pivot, from, to) {
  const v1 = from.clone().sub(pivot),
    v2 = to.clone().sub(pivot);
  if (v1.lengthSq() < 1e-12 || v2.lengthSq() < 1e-12) return;
  const turn = new Quaternion().setFromUnitVectors(v1.normalize(), v2.normalize());
  const world = turn.multiply(bone.getWorldQuaternion(new Quaternion()));
  const parent = bone.parent ? bone.parent.getWorldQuaternion(new Quaternion()) : new Quaternion();
  bone.quaternion.copy(parent.invert().multiply(world));
  bone.updateMatrixWorld(true);
}
const wpos = (b) => b.getWorldPosition(new Vector3());
// Two-bone IK that keeps the current bend side and the end's world rotation.
export function reachTwoBone(root, mid, end, goal) {
  const keep = end.getWorldQuaternion(new Quaternion());
  const a = wpos(root),
    b = wpos(mid),
    c = wpos(end);
  const l1 = a.distanceTo(b),
    l2 = b.distanceTo(c);
  const axis = goal.clone().sub(a);
  if (l1 < 1e-6 || l2 < 1e-6 || axis.lengthSq() < 1e-12) return;
  const d = Math.max(Math.abs(l1 - l2) + 1e-5, Math.min(l1 + l2 - 1e-5, axis.length()));
  axis.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const radius = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const pole = b.clone().sub(a);
  pole.addScaledVector(axis, -pole.dot(axis));
  if (pole.lengthSq() < 1e-10) pole.copy(c).sub(a).cross(axis);
  if (pole.lengthSq() < 1e-10) return;
  pole.normalize();
  swingBone(root, a, b, a.clone().addScaledVector(axis, along).addScaledVector(pole, radius));
  swingBone(mid, wpos(mid), wpos(end), a.clone().addScaledVector(axis, d));
  const parent = end.parent.getWorldQuaternion(new Quaternion());
  end.quaternion.copy(parent.invert().multiply(keep));
  end.updateMatrixWorld(true);
}
const chainLength = (snap, slots) => {
  let n = 0;
  for (let i = 1; i < slots.length; i++) {
    if (!snap[slots[i]] || !snap[slots[i - 1]]) return 0;
    n += snap[slots[i]].p.distanceTo(snap[slots[i - 1]].p);
  }
  return n;
};
const bodyHeight = (snap, feet) => (snap.Head ? snap.Head.p.y - footY(snap, feet) : 0);
const CONTACT_JOINTS = ["Head", "Neck", "Chest", "Spine", "Hips", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg"];

/**
 * @param source {root, map, clip}  root must be a fresh clone in rest pose
 * @param target {root, map}        fresh clone in rest (bind) pose
 * @param options.ik  plant feet and keep hand contacts (default true)
 */
export function retargetClip(source, target, { fps = 30, name, ik = true } = {}) {
  const sRoot = source.root,
    tRoot = target.root;
  bindLocals(sRoot);
  bindLocals(tRoot);
  const sb = resolve(sRoot, source.map);
  const tb = resolve(tRoot, target.map);
  const slots = SLOTS.map(([s]) => s).filter((s) => sb[s] && tb[s]);
  if (!slots.includes("Hips")) throw Error("Cả hai rig cần có xương Hông.");
  const clipName = name || source.clip.name;
  const bound = source.clip.tracks.some((t) =>
    PropertyBinding.findNode(sRoot, PropertyBinding.parseTrackName(t.name).nodeName),
  );
  if (!bound)
    throw Error("Clip “" + clipName + "” không gắn được vào node nào của asset nguồn (tên xương trong animation không khớp với mô hình).");
  const sRest = snapshot(sb);
  const tRest = snapshot(tb);
  const tLocalRest = new Map(
    Object.values(tb).map((b) => [b, { q: b.quaternion.clone(), p: b.position.clone() }]),
  );
  const restDir = (snap, slot) => {
    const child = SLOT_CHILD[slot];
    if (!child || !snap[child]) return null;
    const d = snap[child].p.clone().sub(snap[slot].p);
    return d.lengthSq() > 1e-12 ? d.normalize() : null;
  };
  const lateral = (snap, slot) => {
    const pairs =
      slot === "Hips"
        ? [["LeftUpLeg", "RightUpLeg"]]
        : slot === "Chest"
          ? [["LeftShoulder", "RightShoulder"], ["LeftArm", "RightArm"]]
          : [];
    for (const [l, r] of pairs)
      if (snap[l] && snap[r] && sb[l] && sb[r] && tb[l] && tb[r]) return snap[l].p.clone().sub(snap[r].p);
    return null;
  };
  const feet = ["LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase"].filter((s) => slots.includes(s));
  const hipScale =
    (tRest.Hips.p.y - footY(tRest, feet)) / Math.max(1e-4, sRest.Hips.p.y - footY(sRest, feet)) || 1;
  const sFloor = footY(sRest, feet),
    tFloor = footY(tRest, feet);
  const heightRatio = bodyHeight(tRest, feet) / Math.max(1e-4, bodyHeight(sRest, feet)) || hipScale;

  const mixer = new AnimationMixer(sRoot);
  const action = mixer.clipAction(source.clip);
  action.setLoop(LoopOnce, 1).play();
  action.paused = true;
  const duration = Math.max(source.clip.duration, 1 / fps);
  const frames = Math.max(2, Math.round(duration * fps) + 1);
  const ordered = slots.slice().sort((a, b) => depth(tb[a]) - depth(tb[b]));
  const times = [],
    qv = Object.fromEntries(ordered.map((s) => [s, []])),
    hipValues = [];
  const tmp = new Quaternion();
  let moved = 0;
  for (let f = 0; f < frames; f++) {
    const t = (f / (frames - 1)) * duration;
    times.push(t);
    action.time = t;
    mixer.update(0);
    sRoot.updateMatrixWorld(true);
    // Reset the target to its rest pose before solving the frame.
    for (const [b, r] of tLocalRest) {
      b.quaternion.copy(r.q);
      b.position.copy(r.p);
    }
    tRoot.updateMatrixWorld(true);
    const sNow = snapshot(sb);
    for (const slot of slots)
      moved = Math.max(moved, 1 - Math.abs(sNow[slot].q.dot(sRest[slot].q)), sNow[slot].p.distanceTo(sRest[slot].p) / Math.max(1e-4, bodyHeight(sRest, feet)));
    // Hips position in the target's parent space.
    const hipDelta = sNow.Hips.p.clone().sub(sRest.Hips.p).multiplyScalar(hipScale);
    const hipWorld = tRest.Hips.p.clone().add(hipDelta);
    const hips = tb.Hips;
    hips.position.copy(hips.parent ? hips.parent.worldToLocal(hipWorld.clone()) : hipWorld);
    hipValues.push(hips.position.x, hips.position.y, hips.position.z);
    for (const slot of ordered) {
      const bone = tb[slot];
      const delta = sNow[slot].q.clone().multiply(tmp.copy(sRest[slot].q).invert());
      const want = delta.clone().multiply(tRest[slot].q);
      const sDir = restDir(sNow, slot),
        tDir = restDir(tRest, slot);
      if (sDir && tDir) {
        const now = tDir.clone().applyQuaternion(delta);
        want.premultiply(new Quaternion().setFromUnitVectors(now.normalize(), sDir));
        const sLat = lateral(sNow, slot),
          tLat = lateral(tRest, slot);
        if (sLat && tLat)
          alignAbout(want, sDir, tLat.applyQuaternion(want.clone().multiply(tmp.copy(tRest[slot].q).invert())), sLat);
      }
      const parentQ = bone.parent
        ? bone.parent.getWorldQuaternion(new Quaternion())
        : new Quaternion();
      bone.quaternion.copy(parentQ.invert().multiply(want));
      bone.updateMatrixWorld(true);
    }
    if (ik) solveContacts(sNow);
    for (const slot of ordered) {
      const q = tb[slot].quaternion;
      qv[slot].push(q.x, q.y, q.z, q.w);
    }
  }

  // Feet keep their height over the floor and their stance; a hand near the
  // body or the other hand keeps that contact on the target's proportions.
  function solveContacts(sNow) {
    for (const side of ["Left", "Right"]) {
      const chain = [side + "UpLeg", side + "Leg", side + "Foot"];
      if (!chain.every((s) => tb[s] && sb[s])) continue;
      const ratio = chainLength(tRest, chain) / Math.max(1e-4, chainLength(sRest, chain));
      const goal = wpos(tb[chain[0]]).add(sNow[chain[2]].p.clone().sub(sNow[chain[0]].p).multiplyScalar(ratio));
      goal.y = tRest[chain[2]].p.y + (sNow[chain[2]].p.y - sRest[chain[2]].p.y) * hipScale;
      reachTwoBone(tb[chain[0]], tb[chain[1]], tb[chain[2]], goal);
    }
    const sH = bodyHeight(sRest, feet);
    if (!sH) return;
    const threshold = 0.12 * sH;
    const floorReach = 0.1 * sH;
    const handsT = {},
      goals = {};
    for (const side of ["Left", "Right"]) if (tb[side + "Hand"]) handsT[side] = wpos(tb[side + "Hand"]);
    for (const side of ["Left", "Right"]) {
      const hand = side + "Hand",
        other = (side === "Left" ? "Right" : "Left") + "Hand";
      if (!sb[hand] || !tb[hand] || !tb[side + "ForeArm"] || !tb[side + "Arm"]) continue;
      const sHand = sNow[hand].p;
      let best = null,
        dist = threshold;
      if (sb[other] && handsT[side === "Left" ? "Right" : "Left"]) {
        const d = sHand.distanceTo(sNow[other].p);
        if (d < dist) {
          dist = d;
          best = "hands";
        }
      }
      for (const j of CONTACT_JOINTS) {
        if (!sb[j] || !tb[j]) continue;
        const d = sHand.distanceTo(sNow[j].p) - (j === "Head" ? 0.06 * sH : 0);
        if (d < dist) {
          dist = d;
          best = j;
        }
      }
      if (!best) {
        // A hand resting near the floor (lying, kneeling, pushing up) keeps
        // its clearance over the floor instead of sinking into it.
        const sLift = sHand.y - sFloor;
        if (sLift > floorReach) continue;
        const goal = handsT[side].clone();
        goal.y = tFloor + sLift * hipScale;
        const w = Math.min(1, (floorReach - sLift) / (floorReach * 0.5));
        goals[side] = handsT[side].clone().lerp(goal, w);
        continue;
      }
      let contact;
      if (best === "hands") {
        const sMid = sHand.clone().add(sNow[other].p).multiplyScalar(0.5);
        const tMid = handsT.Left.clone().add(handsT.Right).multiplyScalar(0.5);
        contact = tMid.add(sHand.clone().sub(sMid).multiplyScalar(heightRatio));
      } else contact = wpos(tb[best]).add(sHand.clone().sub(sNow[best].p).multiplyScalar(heightRatio));
      const w = Math.min(1, Math.max(0, (threshold - dist) / (threshold * 0.5)));
      goals[side] = handsT[side].clone().lerp(contact, w);
    }
    for (const [side, goal] of Object.entries(goals))
      reachTwoBone(tb[side + "Arm"], tb[side + "ForeArm"], tb[side + "Hand"], goal);
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(sRoot);
  for (const [b, r] of tLocalRest) {
    b.quaternion.copy(r.q);
    b.position.copy(r.p);
  }
  if (moved < 1e-6)
    throw Error("Clip “" + clipName + "” không làm xương nào của asset nguồn chuyển động.");
  // Keep quaternions on the short path between frames.
  for (const slot of ordered) {
    const a = qv[slot];
    for (let i = 4; i < a.length; i += 4)
      if (a[i] * a[i - 4] + a[i + 1] * a[i - 3] + a[i + 2] * a[i - 2] + a[i + 3] * a[i - 1] < 0)
        for (let k = 0; k < 4; k++) a[i + k] = -a[i + k];
  }
  const tracks = ordered.map(
    (s) => new QuaternionKeyframeTrack(tb[s].name + ".quaternion", times, qv[s]),
  );
  tracks.push(new VectorKeyframeTrack(tb.Hips.name + ".position", times, hipValues));
  const clip = new AnimationClip(clipName, duration, tracks);
  clip.optimize();
  return clip;
}
