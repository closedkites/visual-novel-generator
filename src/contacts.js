import { markPosed } from "./model-pose.js";
import { Vector3 } from "three";
import { rigOf, chainReach, solveTwoBone } from "./ik-pins.js";

const position = (bone) => bone.getWorldPosition(new Vector3());
const origin = (hand) => position(hand.bone.parent.parent);

function hands(item) {
  return (
    rigOf(item)?.handles.filter(
      (h) =>
        h.kind === "ik" &&
        /^(Left|Right)Hand$/.test(h.slot) &&
        h.bone.parent?.parent?.isBone,
    ) ?? []
  );
}

export function contactPartners(item, items) {
  if (!hands(item).length) return [];
  return [...items.values()].filter(
    (other) => other !== item && other.o.visible && hands(other).length,
  );
}

// Pick the two nearest shoulders rather than wrists, which can cross in a clip.
export function connectCharacters(item, other, kind, align) {
  const candidates = [];
  for (const hand of hands(item)) {
    for (const peer of hands(other)) {
      const distance = origin(hand).distanceTo(origin(peer));
      candidates.push({ hand, peer, distance });
    }
  }
  const pair = candidates.sort((a, b) => a.distance - b.distance)[0];
  if (!pair || item === other || item.o.locked)
    throw Error("Chọn hai nhân vật có xương tay.");
  const { hand, peer } = pair;
  const together = kind === "hands";
  if (
    together &&
    (other.o.locked ||
      other.o.ikPins?.some((p) => !p.off && p.bone === peer.name))
  )
    throw Error(
      "Hãy mở khoá nhân vật và bỏ ghim bàn tay của đối phương trước.",
    );
  const anchor = together ? peer.bone : peer.bone.parent.parent;
  const target = position(anchor);
  const reach = chainReach(hand) + (together ? chainReach(peer) : 0);
  const delta = origin(peer).sub(origin(hand));
  const vertical = delta.y;
  if (align && delta.length() > reach * 0.86) {
    if (Math.abs(vertical) >= reach)
      throw Error(
        "Hai vai lệch độ cao quá tầm tay. Hãy chỉnh chiều cao trước.",
      );
    delta.y = 0;
    const gap = Math.sqrt(Math.max(0, (reach * 0.86) ** 2 - vertical ** 2));
    const move = delta.length() - gap;
    const shift = delta.normalize().multiplyScalar(move);
    item.o.p[0] += shift.x;
    item.o.p[2] += shift.z;
  }
  const pin = {
    bone: hand.name,
    target: target.toArray(),
    attach: { object: other.o.id, bone: anchor.name, offset: [0, 0, 0] },
    ...(together ? { paired: true } : {}),
  };
  item.o.ikPins = [
    ...(item.o.ikPins || []).filter((p) => p.bone !== hand.name),
    pin,
  ];
  return pair.distance <= reach || align;
}

// Solve both arms against a single point after ordinary pins and animation.
// The two reachable spheres define the possible shared wrist positions.
export function solveHandContacts(items) {
  for (const item of items.values()) {
    if (!item.o.visible || !item.o.ikPins) continue;
    for (const pin of item.o.ikPins) {
      if (!pin.paired || pin.off) continue;
      const peer = items.get(pin.attach?.object);
      if (!peer?.o.visible || peer.o.locked || peer === item) continue;
      const a = hands(item).find((h) => h.name === pin.bone);
      const b = hands(peer).find((h) => h.name === pin.attach.bone);
      if (!a || !b || peer.o.ikPins?.some((p) => !p.off && p.bone === b.name))
        continue;
      const start = origin(a),
        end = origin(b);
      const left = chainReach(a),
        right = chainReach(b);
      const center = start
        .clone()
        .lerp(end, left / Math.max(1e-6, left + right));
      const radius = Math.sqrt(
        Math.max(
          0,
          Math.min(
            left ** 2 - center.distanceToSquared(start),
            right ** 2 - center.distanceToSquared(end),
          ),
        ),
      );
      const axis = end.sub(start).normalize();
      const swing = position(a.bone).lerp(position(b.bone), 0.5).sub(center);
      swing
        .addScaledVector(axis, -swing.dot(axis))
        .clampLength(0, radius * 0.94);
      center.add(swing);
      solveTwoBone(item, a.bone, center);
      solveTwoBone(peer, b.bone, center);
      markPosed(item);
      markPosed(peer);
    }
  }
}
