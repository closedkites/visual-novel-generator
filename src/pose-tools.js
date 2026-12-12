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
import { swingBone } from "./retarget.js";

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

function updateBoneTrees(bones) {
  // Each parent already visits all its descendants, including finger joints.
  const included = new Set(bones);
  for (const bone of bones)
    if (!included.has(bone.parent)) bone.updateWorldMatrix(true, true);
}

export function applyPose(pose, bones, hips) {
  for (const b of bones) {
    const v = pose.q[b.name];
    if (v) b.quaternion.fromArray(v);
  }
  if (hips && pose.hips) hips.position.fromArray(pose.hips);
  updateBoneTrees(bones);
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
  updateBoneTrees(bones);
}

// --- pose to pose clip -----------------------------------------------------

const smooth = (u) => u * u * (3 - 2 * u);
const mix = (a, b, u, m0, m1) => a + (b - a) * smooth(u) + u * (1 - u) * ((1 - u) * m0 - u * m1);
const mean = (a, b) => (a * b > 0 ? (2 * a * b) / (a + b) : 0);
const quaternion = (v) => new Quaternion().fromArray(v).normalize();

/** Reflect mapped joints relative to their own bind orientations. */
export function mirrorPose(pose, rest, { slots, bones, hips, space }) {
  const saved = capturePose(bones, hips);
  const axis = space.getWorldQuaternion(new Quaternion());
  const invAxis = axis.clone().invert();
  const world = (bone) => bone.getWorldQuaternion(new Quaternion());
  const rotations = () => Object.fromEntries(Object.entries(slots).map(([k, b]) => [k, world(b)]));
  try {
    applyPose(rest, bones, hips);
    const bind = rotations();
    const restHip = hips ? space.worldToLocal(hips.getWorldPosition(new Vector3())) : null;
    applyPose(pose, bones, hips);
    const posed = rotations();
    if (restHip) {
      const delta = space.worldToLocal(hips.getWorldPosition(new Vector3())).sub(restHip);
      delta.x *= -1;
      const reflected = space.localToWorld(restHip.add(delta));
      hips.position.copy(hips.parent.worldToLocal(reflected));
    }
    const slotOf = new Map(Object.entries(slots).map(([k, b]) => [b, k]));
    // The bones are traversed parent first. Convert each reflected world goal
    // through its already-updated parent to keep local joint offsets intact.
    for (const bone of bones) {
      const target = slotOf.get(bone);
      if (!target) continue;
      const twin = target.startsWith("Left") ? "Right" + target.slice(4) : target.startsWith("Right") ? "Left" + target.slice(5) : target;
      if (!posed[twin]) continue;
      const delta = invAxis.clone().multiply(posed[twin]).multiply(bind[twin].clone().invert()).multiply(axis);
      delta.y *= -1;
      delta.z *= -1;
      const desired = axis.clone().multiply(delta).multiply(invAxis).multiply(bind[target]);
      bone.quaternion.copy(world(bone.parent).invert().multiply(desired)).normalize();
      bone.updateMatrixWorld(true);
    }
    return capturePose(bones, hips);
  } finally {
    applyPose(saved, bones, hips);
  }
}

/** Bake poses onto shortest rotation arcs, including every authored key time. */
export function posesToClip(keys, { name = "Pose", hips = null, hipsParent = null, rest = null, inPlace = true, loop = false, loopGap = null, interpolation = "smooth", fps = 30 } = {}) {
  const list = keys.map((k) => ({ pose: k.pose, time: k.time })).sort((a, b) => a.time - b.time);
  if (list.length < 2) throw Error("Cần ít nhất 2 pose để tạo animation.");
  if (list.some((k, i) => !Number.isFinite(k.time) || (i > 0 && Math.fround(k.time - list[0].time) <= Math.fround(list[i - 1].time - list[0].time)))) {
    throw Error("Thời điểm các pose phải tăng dần.");
  }
  const t0 = list[0].time;
  for (const k of list) k.t = k.time - t0;
  const last = list[list.length - 1].t;
  if (loop) list.push({ pose: list[0].pose, t: last + Math.max(0.05, loopGap ?? last / (list.length - 1)) });
  const n = list.length - 1;
  const gaps = list.slice(1).map((k, i) => k.t - list[i].t);
  const samples = [{ i: 0, u: 0, t: 0 }];
  for (let i = 0; i < n; i++) {
    const count = Math.max(1, Math.ceil(gaps[i] * fps));
    for (let j = 1; j <= count; j++) samples.push({ i, u: j / count, t: j === count ? list[i + 1].t : list[i].t + gaps[i] * j / count });
  }
  const times = Float32Array.from(samples, (s) => s.t);
  const neighbour = (i) => (loop ? (i + n) % n : i >= 0 && i < n ? i : null);
  const timing = (u) => (interpolation === "linear" ? u : smooth(u));
  const tracks = [];
  const out = new Quaternion();
  for (const [bone, initial] of Object.entries(list[0].pose.q)) {
    const qs = list.map((k) => quaternion(k.pose.q[bone] || initial));
    const baseline = rest?.q[bone] ? quaternion(rest.q[bone]) : qs[0];
    if (qs.every((q) => q.angleTo(baseline) < 1e-6)) continue;
    const steps = qs.slice(1).map((q, i) => {
      const delta = qs[i].clone().invert().multiply(q);
      if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
      const direction = new Vector3(delta.x, delta.y, delta.z);
      const angle = 2 * Math.atan2(direction.length(), delta.w);
      return { direction: direction.normalize(), angle, speed: angle / gaps[i] };
    });
    const slopes = steps.map(({ speed, direction }, i) => {
      if (speed < 1e-8) return [0, 0];
      return [-1, 1].map((offset) => {
        const next = steps[neighbour(i + offset)];
        return next ? mean(speed, next.speed * direction.dot(next.direction)) / speed : 0;
      });
    });
    const values = new Float32Array(samples.length * 4);
    samples.forEach(({ i, u }, f) => {
      const progress = interpolation === "spline" ? mix(0, 1, u, ...slopes[i]) : timing(u);
      out.copy(qs[i]).slerp(qs[i + 1], progress).toArray(values, f * 4);
    });
    tracks.push(new QuaternionKeyframeTrack(bone + ".quaternion", times, values));
  }

  if (hips && list[0].pose.hips) {
    const toWorld = (p) => (hipsParent ? new Vector3().fromArray(p).applyMatrix4(hipsParent) : new Vector3().fromArray(p));
    const pts = list.map((k) => toWorld(k.pose.hips || list[0].pose.hips));
    if (inPlace) for (const p of pts) p.set(pts[0].x, p.y, pts[0].z);
    const baseline = rest?.hips ? toWorld(rest.hips) : pts[0];
    if (pts.some((p) => p.distanceToSquared(baseline) > 1e-12)) {
      const back = hipsParent?.clone().invert();
      const values = new Float32Array(samples.length * 3);
      const v = new Vector3();
      const axes = ["x", "y", "z"];
      const velocities = gaps.map((gap, i) => axes.map((a) => (pts[i + 1][a] - pts[i][a]) / gap));
      samples.forEach(({ i, u }, f) => {
        if (interpolation === "spline") {
          const prev = velocities[neighbour(i - 1)];
          const next = velocities[neighbour(i + 1)];
          for (const [j, a] of axes.entries()) {
            const current = velocities[i][j];
            v[a] = mix(pts[i][a], pts[i + 1][a], u, gaps[i] * mean(current, prev?.[j] ?? 0), gaps[i] * mean(current, next?.[j] ?? 0));
          }
        } else v.lerpVectors(pts[i], pts[i + 1], timing(u));
        if (back) v.applyMatrix4(back);
        v.toArray(values, f * 3);
      });
      tracks.push(new VectorKeyframeTrack(hips + ".position", times, values));
    }
  }
  if (!tracks.length) throw Error("Các pose giống hệt nhau: hãy chỉnh khác đi trước khi tạo animation.");
  return new AnimationClip(name, list[n].t, tracks);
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

/** Solve one limb without changing its lengths or the end joint's orientation. */
export function reachPoseLimb(root, mid, end, goal, preferred) {
  const a = wpos(root);
  const b = wpos(mid);
  const c = wpos(end);
  if (c.distanceToSquared(goal) < 1e-12) return;
  const upper = a.distanceTo(b);
  const lower = b.distanceTo(c);
  if (Math.min(upper, lower) < 1e-6) return;
  const axis = goal.clone().sub(a);
  const distance = axis.length();
  if (distance < 1e-6) axis.copy(c).sub(a);
  if (axis.lengthSq() < 1e-12) return;
  axis.normalize();
  const min = Math.sqrt(upper * upper + lower * lower + 2 * upper * lower * Math.cos(2.8));
  const max = upper + lower - Math.min(upper, lower) * 0.0001;
  const reach = Math.min(max, Math.max(min, distance));
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const bend = Math.sqrt(Math.max(0, upper * upper - along * along));
  const baseAxis = c.clone().sub(a).normalize();
  const pole = b.clone().sub(a).addScaledVector(baseAxis, -b.clone().sub(a).dot(baseAxis));
  if (pole.lengthSq() > 1e-10) pole.applyQuaternion(new Quaternion().setFromUnitVectors(baseAxis, axis));
  else pole.copy(preferred).addScaledVector(axis, -preferred.dot(axis));
  if (pole.lengthSq() < 1e-10) {
    pole.set(0, 1, 0).addScaledVector(axis, -axis.y);
    if (pole.lengthSq() < 1e-10) pole.set(1, 0, 0).addScaledVector(axis, -axis.x);
  }
  const keep = end.getWorldQuaternion(new Quaternion());
  swingBone(root, a, b, a.clone().addScaledVector(axis, along).addScaledVector(pole.normalize(), bend));
  swingBone(mid, wpos(mid), wpos(end), a.clone().addScaledVector(axis, reach));
  end.quaternion.copy(end.parent.getWorldQuaternion(new Quaternion()).invert().multiply(keep)).normalize();
  end.updateMatrixWorld(true);
}

/** Pose the selected joint and restore pinned endpoints through IK. */
export function solvePose({ slots, bones, hips, base, targets, active, prior = null, natural = 0.5, space }) {
  applyPose(base, bones, hips);
  const point = active && slots[active];
  const distance = point && targets[active] ? wpos(point).distanceTo(targets[active]) : Infinity;
  if (distance < 1e-6) return;
  if (targets.Hips && hips?.parent) {
    hips.position.copy(hips.parent.worldToLocal(targets.Hips.clone()));
    hips.updateMatrixWorld(true);
  }
  const orientation = space.getWorldQuaternion(new Quaternion());
  const limb = LIMBS[active];
  if (prior && natural > 0) {
    const local = Object.fromEntries(Object.entries(targets).map(([k, v]) => [k, space.worldToLocal(v.clone())]));
    const guess = prior.query(local);
    const influence = natural * Math.min(1, distance / 0.15);
    // Bias the bend on the selected chain. Keep the rest of the pose authored.
    const affected = limb || (active === "Head" ? ["Neck", "Chest"] : active ? [] : Object.keys(slots));
    for (const name of affected) {
      if (name !== "Hips" && slots[name] && guess?.pose[name]) slots[name].quaternion.slerp(guess.pose[name], influence * 0.4);
    }
    hips?.updateMatrixWorld(true);
  }
  for (const key of active ? [active] : ["LeftHand", "RightHand", "Head"]) {
    const goal = targets[key];
    if (!goal || !slots[key]) continue;
    const limb = LIMBS[key]?.map((slot) => slots[slot]);
    const arm = key.endsWith("Hand") && limb?.every(Boolean) ? limb : null;
    if (!arm && key !== "Head") continue;
    const chain = (key === "Head" ? ["Neck", "Chest", "Spine"] : ["Chest", "Spine"]).map((s) => slots[s]).filter(Boolean);
    for (const bone of chain) {
      const end = wpos(arm ? arm[0] : slots.Head);
      const reach = arm ? wpos(arm[0]).distanceTo(wpos(arm[1])) + wpos(arm[1]).distanceTo(wpos(arm[2])) : 0;
      const delta = goal.clone().sub(end);
      const short = delta.length() - reach * 0.98;
      if (short <= 1e-4) break;
      const pivot = wpos(bone);
      const wanted = end.clone().add(delta.setLength(short));
      const before = bone.quaternion.clone();
      swingBone(bone, pivot, end, wanted);
      const angle = before.angleTo(bone.quaternion);
      bone.quaternion.slerp(before, 1 - Math.min(0.65, 0.25 / Math.max(angle, 1e-6)));
      bone.updateMatrixWorld(true);
    }
  }
  for (const [key, limb] of Object.entries(LIMBS)) {
    const goal = targets[key];
    const [a, b, c] = limb.map((s) => slots[s]);
    if (goal && a && b && c) {
      const preferred = new Vector3(0, key.endsWith("Hand") ? -0.35 : 0, key.endsWith("Hand") ? -1 : 1).applyQuaternion(orientation);
      reachPoseLimb(a, b, c, goal, preferred);
    }
  }
  hips?.updateMatrixWorld(true);
}
