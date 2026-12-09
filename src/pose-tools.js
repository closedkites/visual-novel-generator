// Posing and pose-to-pose animation.
//
// - A pose is the local rotation of every bone plus the local position of
//   the hips bone. Poses with times become an in-place clip.
// - Dragging a hand, foot, the hips or the head solves the body the way the
//   Animatica / "neural pose editing" tools do it in spirit: a pose prior
//   proposes the whole body for the dragged and pinned points, then IK makes
//   those points exact. Here the prior is a nearest-neighbour model learnt
//   from the character's own clips (no trained network), so it proposes
//   poses this character already makes.
import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from "three";
import { reachTwoBone, swingBone } from "./retarget.js";

export const LIMBS = {
  LeftHand: ["LeftArm", "LeftForeArm", "LeftHand"],
  RightHand: ["RightArm", "RightForeArm", "RightHand"],
  LeftFoot: ["LeftUpLeg", "LeftLeg", "LeftFoot"],
  RightFoot: ["RightUpLeg", "RightLeg", "RightFoot"],
};
// Points the author can drag in "pull" mode.
export const EFFECTORS = ["Hips", "Head", "LeftHand", "RightHand", "LeftFoot", "RightFoot"];
const FEATURES = EFFECTORS;

// --- poses -----------------------------------------------------------------

export function capturePose(bones, hips) {
  const q = {};
  for (const b of bones) q[b.name] = b.quaternion.toArray();
  return { q, hips: hips ? hips.position.toArray() : null };
}

export function applyPose(pose, bones, hips) {
  for (const b of bones) {
    const v = pose.q[b.name];
    if (v) b.quaternion.fromArray(v);
  }
  if (hips && pose.hips) hips.position.fromArray(pose.hips);
  bones[0]?.parent?.updateMatrixWorld(true);
  for (const b of bones) b.updateMatrixWorld(true);
}

// Pose of a clip at time t, without a mixer (tracks evaluated directly).
export function poseFromClip(clip, t, bones, hips) {
  const byName = new Map(bones.map((b) => [b.name, b]));
  for (const track of clip.tracks) {
    const dot = track.name.lastIndexOf(".");
    const bone = byName.get(track.name.slice(0, dot));
    const prop = track.name.slice(dot + 1);
    if (!bone) continue;
    const v = track.createInterpolant().evaluate(Math.min(t, clip.duration));
    if (prop === "quaternion") bone.quaternion.fromArray(v).normalize();
    else if (prop === "position" && bone === hips) bone.position.fromArray(v);
  }
  for (const b of bones) b.updateMatrixWorld(true);
}

// --- pose to pose clip -----------------------------------------------------

const ease = {
  linear: (u) => u,
  smooth: (u) => u * u * (3 - 2 * u),
};

function catmull(p0, p1, p2, p3, u) {
  const u2 = u * u,
    u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}

/**
 * Bake keyed poses into a clip.
 * @param keys      [{pose, time}] (time in seconds, sorted or not)
 * @param options.hips          name of the hips bone (its position is keyed)
 * @param options.hipsParent    world matrix of the hips' parent at rest, so
 *                              "in place" means no horizontal travel in the world
 * @param options.inPlace       lock the hips' horizontal position to pose 1
 * @param options.loop          return to pose 1 after the last pose
 * @param options.loopGap       seconds from the last pose back to pose 1
 * @param options.interpolation "linear" | "smooth" (ease in/out) | "spline"
 */
export function posesToClip(keys, { name = "Pose", hips = null, hipsParent = null, inPlace = true, loop = false, loopGap = null, interpolation = "smooth", fps = 30 } = {}) {
  const list = keys.map((k) => ({ pose: k.pose, time: k.time })).sort((a, b) => a.time - b.time);
  if (list.length < 2) throw Error("Cần ít nhất 2 pose để tạo animation.");
  const t0 = list[0].time;
  for (const k of list) k.t = k.time - t0;
  if (loop) {
    const gaps = list.slice(1).map((k, i) => k.t - list[i].t);
    const gap = loopGap ?? gaps.reduce((a, b) => a + b, 0) / gaps.length;
    list.push({ pose: list[0].pose, t: list[list.length - 1].t + Math.max(0.05, gap) });
  }
  const duration = list[list.length - 1].t;
  if (!(duration > 0)) throw Error("Thời điểm các pose phải tăng dần.");
  const frames = Math.max(2, Math.round(duration * fps) + 1);
  const times = Float32Array.from({ length: frames }, (_, i) => (i / (frames - 1)) * duration);
  const n = list.length;
  // Segment and local parameter of a time.
  const at = (t) => {
    let i = 0;
    while (i < n - 2 && t > list[i + 1].t) i++;
    const span = list[i + 1].t - list[i].t;
    return [i, span > 0 ? Math.min(1, Math.max(0, (t - list[i].t) / span)) : 0];
  };
  const neighbour = (i) => {
    if (loop) return list[((i % (n - 1)) + (n - 1)) % (n - 1)];
    return list[Math.max(0, Math.min(n - 1, i))];
  };

  const tracks = [];
  const boneNames = Object.keys(list[0].pose.q);
  const qa = new Quaternion(),
    qb = new Quaternion();
  for (const bone of boneNames) {
    const qs = list.map((k) => new Quaternion().fromArray(k.pose.q[bone] || list[0].pose.q[bone]));
    // Same hemisphere along the sequence, so interpolation takes the short way.
    for (let i = 1; i < n; i++) if (qs[i].dot(qs[i - 1]) < 0) qs[i].set(-qs[i].x, -qs[i].y, -qs[i].z, -qs[i].w);
    if (qs.every((q) => Math.abs(q.dot(qs[0])) > 1 - 1e-9)) continue; // never moves
    const values = new Float32Array(frames * 4);
    times.forEach((t, f) => {
      const [i, u] = at(t);
      if (interpolation === "spline") {
        const idx = (j) => (loop ? j : Math.max(0, Math.min(n - 1, j)));
        const q = [idx(i - 1), i, i + 1, idx(i + 2)].map((j) => {
          const src = loop ? new Quaternion().fromArray(neighbour(j).pose.q[bone] || list[0].pose.q[bone]) : qs[j];
          return src;
        });
        for (let k = 1; k < 4; k++) if (q[k].dot(q[k - 1]) < 0) q[k] = new Quaternion(-q[k].x, -q[k].y, -q[k].z, -q[k].w);
        const out = new Quaternion(
          catmull(q[0].x, q[1].x, q[2].x, q[3].x, u),
          catmull(q[0].y, q[1].y, q[2].y, q[3].y, u),
          catmull(q[0].z, q[1].z, q[2].z, q[3].z, u),
          catmull(q[0].w, q[1].w, q[2].w, q[3].w, u),
        ).normalize();
        out.toArray(values, f * 4);
      } else {
        qa.copy(qs[i]).slerp(qb.copy(qs[i + 1]), ease[interpolation === "linear" ? "linear" : "smooth"](u));
        qa.toArray(values, f * 4);
      }
    });
    tracks.push(new QuaternionKeyframeTrack(bone + ".quaternion", times, values));
  }

  if (hips && list[0].pose.hips) {
    const toWorld = (p) => (hipsParent ? new Vector3().fromArray(p).applyMatrix4(hipsParent) : new Vector3().fromArray(p));
    const pts = list.map((k) => toWorld(k.pose.hips || list[0].pose.hips));
    if (inPlace) for (const p of pts) (p.x = pts[0].x), (p.z = pts[0].z);
    const back = hipsParent ? hipsParent.clone().invert() : null;
    const values = new Float32Array(frames * 3);
    const v = new Vector3();
    times.forEach((t, f) => {
      const [i, u] = at(t);
      if (interpolation === "spline") {
        const P = (j) => pts[loop ? ((j % (n - 1)) + (n - 1)) % (n - 1) : Math.max(0, Math.min(n - 1, j))];
        const p0 = P(i - 1),
          p1 = pts[i],
          p2 = pts[i + 1],
          p3 = P(i + 2);
        v.set(catmull(p0.x, p1.x, p2.x, p3.x, u), catmull(p0.y, p1.y, p2.y, p3.y, u), catmull(p0.z, p1.z, p2.z, p3.z, u));
      } else v.lerpVectors(pts[i], pts[i + 1], ease[interpolation === "linear" ? "linear" : "smooth"](u));
      if (back) v.applyMatrix4(back);
      v.toArray(values, f * 3);
    });
    const moves = pts.some((p) => p.distanceToSquared(pts[0]) > 1e-12);
    if (moves) tracks.push(new VectorKeyframeTrack(hips + ".position", times, values));
  }
  if (!tracks.length) throw Error("Các pose giống hệt nhau: hãy chỉnh khác đi trước khi tạo animation.");
  return new AnimationClip(name, duration, tracks);
}

// --- pose prior ------------------------------------------------------------

/**
 * Nearest-neighbour pose prior. `slots` maps humanoid slots to bones of the
 * character; `space` is the object whose local frame features are taken in
 * (the character root), `height` its body height.
 */
export class PosePrior {
  constructor(slots, space, height) {
    this.slots = slots;
    this.space = space;
    this.height = height || 1;
    this.names = Object.keys(slots).filter((k) => slots[k]);
    this.features = [];
    this.poses = [];
  }
  get size() {
    return this.poses.length;
  }
  // Features: every effector relative to the hips horizontally, absolute in
  // height, in body heights.
  feature(positions) {
    const h = positions.Hips;
    const f = new Float32Array(FEATURES.length * 3);
    FEATURES.forEach((k, i) => {
      const p = positions[k];
      if (!p) return;
      f[i * 3] = (p.x - h.x) / this.height;
      f[i * 3 + 1] = p.y / this.height;
      f[i * 3 + 2] = (p.z - h.z) / this.height;
    });
    return f;
  }
  positions() {
    this.space.updateMatrixWorld(true);
    const inv = this.space.matrixWorld.clone().invert();
    const out = {};
    for (const k of FEATURES) if (this.slots[k]) out[k] = this.slots[k].getWorldPosition(new Vector3()).applyMatrix4(inv);
    return out;
  }
  // Sample a clip (bones must be in rest pose before; they are left posed).
  addClip(clip, bones, hips, fps = 8) {
    const steps = Math.max(1, Math.floor(clip.duration * fps));
    for (let s = 0; s <= steps; s++) {
      poseFromClip(clip, (s / steps) * clip.duration, bones, hips);
      if (!this.slots.Hips) return;
      this.features.push(this.feature(this.positions()));
      this.poses.push(Object.fromEntries(this.names.map((k) => [k, this.slots[k].quaternion.clone()])));
    }
  }
  /**
   * Blend of the k poses that best match the constrained points.
   * @param targets {slot: Vector3 in the space's local frame}
   */
  query(targets, k = 6) {
    if (!this.poses.length) return null;
    const h = targets.Hips || this.positions().Hips;
    const want = this.feature({ ...targets, Hips: h });
    const used = FEATURES.map((s, i) => (targets[s] ? i : -1)).filter((i) => i >= 0);
    if (!used.length) return null;
    const best = [];
    for (let j = 0; j < this.features.length; j++) {
      const f = this.features[j];
      let d = 0;
      for (const i of used)
        for (let c = 0; c < 3; c++) {
          if (FEATURES[i] === "Hips" && c !== 1) continue;
          const e = f[i * 3 + c] - want[i * 3 + c];
          d += e * e;
        }
      if (best.length < k || d < best[best.length - 1][0]) {
        best.push([d, j]);
        best.sort((a, b) => a[0] - b[0]);
        if (best.length > k) best.pop();
      }
    }
    const out = {};
    for (const name of this.names) {
      const ref = this.poses[best[0][1]][name];
      const acc = new Quaternion(0, 0, 0, 0);
      for (const [d, j] of best) {
        const q = this.poses[j][name];
        const w = 1 / (Math.sqrt(d) + 0.01);
        const s = q.dot(ref) < 0 ? -w : w;
        acc.x += q.x * s;
        acc.y += q.y * s;
        acc.z += q.z * s;
        acc.w += q.w * s;
      }
      out[name] = acc.normalize();
    }
    return { pose: out, distance: Math.sqrt(best[0][0]) };
  }
}

// --- solver ------------------------------------------------------------------

const wpos = (b) => b.getWorldPosition(new Vector3());

/**
 * Pose the body so the targeted points (world positions) are reached.
 * @param slots    {slot: Bone}
 * @param base     pose captured when the drag started (bones array order)
 * @param targets  {slot: Vector3 world}  dragged point and pinned points
 * @param prior    PosePrior or null
 * @param natural  0..1, how far the free bones lean to the prior's proposal
 */
export function solvePose({ slots, bones, hips, base, targets, prior = null, natural = 0.5, space }) {
  applyPose(base, bones, hips);
  // 1. Hips: move the hips bone itself.
  if (targets.Hips && slots.Hips) {
    const parent = slots.Hips.parent;
    parent.updateMatrixWorld(true);
    slots.Hips.position.copy(parent.worldToLocal(targets.Hips.clone()));
    slots.Hips.updateMatrixWorld(true);
  }
  // 2. Prior: lean every bone toward the proposal for these targets.
  if (prior && natural > 0) {
    space.updateMatrixWorld(true);
    const inv = space.matrixWorld.clone().invert();
    const local = Object.fromEntries(Object.entries(targets).map(([k, v]) => [k, v.clone().applyMatrix4(inv)]));
    const guess = prior.query(local);
    if (guess)
      for (const [name, q] of Object.entries(guess.pose)) {
        if (name === "Hips" && !targets.Hips) continue;
        slots[name]?.quaternion.slerp(q, natural);
      }
    slots.Hips?.updateMatrixWorld(true);
  }
  // 3. Reach: when a hand or the head is out of range, bend the spine.
  for (const key of ["LeftHand", "RightHand", "Head"]) {
    const goal = targets[key];
    if (!goal || !slots[key]) continue;
    const chain = ["Spine", "Chest", key === "Head" ? "Neck" : null].map((s) => s && slots[s]).filter(Boolean);
    const limb = LIMBS[key];
    const reach = limb ? wpos(slots[limb[0]]).distanceTo(wpos(slots[limb[1]])) + wpos(slots[limb[1]]).distanceTo(wpos(slots[limb[2]])) : 0;
    for (let it = 0; it < 4; it++) {
      const end = wpos(slots[key]);
      const root = limb ? wpos(slots[limb[0]]) : end;
      const short = limb ? root.distanceTo(goal) - reach * 0.97 : end.distanceTo(goal);
      if (short <= 1e-4) break;
      for (const b of chain.slice().reverse()) {
        const pivot = wpos(b);
        const from = limb ? root : end;
        const to = limb ? goal.clone().sub(root).setLength(short).add(root) : goal;
        // Half way each time: the spine shares the bend.
        const half = from.clone().lerp(to, 0.5);
        swingBone(b, pivot, from, half);
      }
    }
  }
  // 4. Limbs: exact two-bone IK, keeping the current bend side.
  for (const [key, limb] of Object.entries(LIMBS)) {
    const goal = targets[key];
    const [a, b, c] = limb.map((s) => slots[s]);
    if (goal && a && b && c) reachTwoBone(a, b, c, goal);
  }
  slots.Hips?.updateMatrixWorld(true);
}
