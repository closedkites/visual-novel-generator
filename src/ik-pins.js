// Contact pins: after each frame's animation, pull a hand, foot or joint to
// a fixed point in the room or to a point on another (animated) object.
// Pins are stored on the scene object as o.ikPins and saved with the scene.
import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import { LIMB_ENDS, SLOT_LABEL, autoMapBones, rigBones } from "./humanoid.js";
import { animatedQuaternion, jointPath, markPosed, rememberJoint } from "./model-pose.js";

const rigs = new WeakMap();
export function rigOf(item) {
  if (!item || item.kind !== "glb") return null;
  if (rigs.has(item)) return rigs.get(item);
  const bones = rigBones(item.model);
  let rig = null;
  if (bones.length) {
    const map = { ...autoMapBones(bones), ...(item.asset?.rigMap || {}) };
    const byName = new Map(bones.map((b) => [b.name, b]));
    const slotOf = new Map(Object.entries(map).map(([slot, name]) => [name, slot]));
    const mapped = Object.values(map).filter((n) => byName.has(n));
    // Use mapped humanoid joints; for unknown rigs fall back to every bone.
    const handles = (mapped.length >= 6 ? mapped : bones.slice(0, 64).map((b) => b.name)).map((name) => {
      const slot = slotOf.get(name);
      const bone = byName.get(name);
      const twoBone = slot ? LIMB_ENDS.has(slot) : !bone.children.some((c) => c.isBone) && bone.parent?.isBone && bone.parent.parent?.isBone;
      return {
        name,
        bone,
        slot,
        label: SLOT_LABEL[slot] || name,
        kind: slot === "Hips" ? "move" : twoBone ? "ik" : bone.parent?.isBone ? "aim" : "move",
      };
    });
    rig = { byName, map, handles, bones };
  }
  rigs.set(item, rig);
  return rig;
}
export function forgetRig(item) {
  rigs.delete(item);
}

const v1 = new Vector3(),
  v2 = new Vector3(),
  v3 = new Vector3(),
  q1 = new Quaternion();

function pointAt(item, joint, end, aim) {
  rememberJoint(item, joint);
  const origin = joint.getWorldPosition(new Vector3());
  const inverse = joint.getWorldQuaternion(new Quaternion()).invert();
  const from = end.getWorldPosition(new Vector3()).sub(origin).normalize().applyQuaternion(inverse);
  const to = aim.clone().sub(origin);
  if (to.lengthSq() < 1e-12 || from.lengthSq() < 1e-12) return;
  to.normalize().applyQuaternion(inverse);
  joint.quaternion.multiply(new Quaternion().setFromUnitVectors(from, to));
  joint.updateMatrixWorld(true);
}

export function solveTwoBone(item, end, target) {
  const mid = end.parent,
    root = mid?.parent;
  if (!mid?.isBone || !root?.isBone) return;
  const keep = end.getWorldQuaternion(new Quaternion());
  const a = root.getWorldPosition(new Vector3());
  const b = mid.getWorldPosition(new Vector3());
  const c = end.getWorldPosition(new Vector3());
  const l1 = a.distanceTo(b),
    l2 = b.distanceTo(c);
  if (l1 < 1e-6 || l2 < 1e-6) return;
  const axis = target.clone().sub(a);
  if (axis.lengthSq() < 1e-12) return;
  const d = Math.max(Math.abs(l1 - l2) + 1e-5, Math.min(l1 + l2 - 1e-5, axis.length()));
  axis.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const radius = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const centre = a.clone().addScaledVector(axis, along);
  // Keep the bend on the side the animation already bends to.
  const original = c.clone().sub(a).normalize();
  const pole = b.clone().sub(a);
  pole.addScaledVector(original, -pole.dot(original));
  // Near extension, numerical noise must not flip the elbow or knee.
  if (pole.lengthSq() < (l1 * 0.035) ** 2) {
    const slot = rigOf(item)?.handles.find(h => h.bone === end)?.slot;
    pole.set(0, 0, slot?.endsWith("Hand") ? -1 : 1)
      .transformDirection(item.node.matrixWorld);
  }
  pole.addScaledVector(axis, -pole.dot(axis));
  if (pole.lengthSq() < 1e-10)
    pole.set(Math.abs(axis.x) < 0.9 ? 1 : 0, Math.abs(axis.x) < 0.9 ? 0 : 1, 0).cross(axis);
  pole.normalize();
  pointAt(item, root, mid, centre.addScaledVector(pole, radius));
  pointAt(item, mid, end, a.addScaledVector(axis, d));
  rememberJoint(item, end);
  end.quaternion.copy(end.parent.getWorldQuaternion(q1).invert().multiply(keep));
  end.updateMatrixWorld(true);
}

export function pinTarget(pin, items) {
  const other = pin.attach && items.get(pin.attach.object);
  if (other) {
    let base = other.node;
    if (pin.attach.bone) base = rigOf(other)?.byName.get(pin.attach.bone) || base;
    base.updateWorldMatrix(true, false);
    return new Vector3().fromArray(pin.attach.offset).applyMatrix4(base.matrixWorld);
  }
  return new Vector3().fromArray(pin.target);
}

export function solvePins(item, items) {
  const pins = item.o?.ikPins;
  const rig = pins?.length && rigOf(item);
  if (!rig) return;
  item.node.updateMatrixWorld(true);
  const rows = pins
    .filter((p) => !p.off && !p.paired)
    .map((p) => ({ pin: p, handle: rig.handles.find((h) => h.name === p.bone) || null }))
    .filter((r) => r.handle);
  const depth = (b) => {
    let n = 0;
    for (let p = b.parent; p?.isBone; p = p.parent) n++;
    return n;
  };
  const order = { move: 0, aim: 1, ik: 2 };
  rows.sort((x, y) => order[x.handle.kind] - order[y.handle.kind] || depth(x.handle.bone) - depth(y.handle.bone));
  for (const { pin, handle } of rows) {
    const target = pinTarget(pin, items);
    const bone = handle.bone;
    if (handle.kind === "move") {
      rememberJoint(item, bone);
      const local = bone.parent.worldToLocal(target.clone());
      bone.position.copy(local);
      bone.updateMatrixWorld(true);
    } else if (handle.kind === "aim") pointAt(item, bone.parent, bone, target);
    else solveTwoBone(item, bone, target);
  }
  markPosed(item);
}

// Rotate the parent of `bone` toward `target` and store it as a permanent
// joint offset on top of the animation (o.modelPose).
export function aimOffset(item, bone, target) {
  const parent = bone.parent;
  if (!parent?.isBone) return false;
  const path = jointPath(item, parent);
  if (path == null) return false;
  const animated = animatedQuaternion(item, parent).clone();
  const saved = parent.quaternion.clone();
  const origin = parent.getWorldPosition(v1);
  const inverse = parent.getWorldQuaternion(q1).invert();
  const from = bone.getWorldPosition(v2).sub(origin).normalize().applyQuaternion(inverse);
  const to = v3.copy(target).sub(origin);
  if (to.lengthSq() < 1e-12) return false;
  to.normalize().applyQuaternion(inverse);
  const next = parent.quaternion.clone().multiply(new Quaternion().setFromUnitVectors(from, to));
  const offset = animated.invert().multiply(next);
  parent.quaternion.copy(saved);
  const e = new Euler().setFromQuaternion(offset);
  const deg = [e.x, e.y, e.z].map((r) => Math.round((r * 1800) / Math.PI) / 10);
  const o = item.o;
  o.modelPose ??= { joints: [], regions: [] };
  const row = o.modelPose.joints.find((j) => j.path === path);
  if (row) row.rotation = deg;
  else o.modelPose.joints.push({ path, rotation: deg, translation: [0, 0, 0] });
  return true;
}

// Describe where a dragged point lands: on another object's bone or body,
// or free in the room.
export function attachFor(hitItem, point) {
  if (!hitItem) return null;
  const rig = rigOf(hitItem);
  let best = null,
    bestD = Infinity;
  if (rig)
    for (const b of rig.bones) {
      const d = b.getWorldPosition(v1).distanceToSquared(point);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
  const base = best && bestD < 0.35 ** 2 ? best : hitItem.node;
  base.updateWorldMatrix(true, false);
  const offset = point.clone().applyMatrix4(new Matrix4().copy(base.matrixWorld).invert());
  return { object: hitItem.o.id, bone: base === hitItem.node ? undefined : base.name, offset: offset.toArray().map((n) => +n.toFixed(4)) };
}

export function chainReach(handle) {
  const b = handle.bone;
  if (handle.kind !== "ik") return b.parent?.isBone ? b.getWorldPosition(v1).distanceTo(b.parent.getWorldPosition(v2)) : 0.5;
  const m = b.parent,
    r = m.parent;
  return r.getWorldPosition(v1).distanceTo(m.getWorldPosition(v2)) + m.getWorldPosition(v2).distanceTo(b.getWorldPosition(v3));
}
