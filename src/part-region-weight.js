import { Box3, Vector3 } from "three";

export function partRegionBox(region) {
  if (!region) return null;
  return new Box3().setFromCenterAndSize(
    new Vector3().fromArray(region.center),
    new Vector3().fromArray(region.size),
  );
}

export function partRegionWeight(point, box, falloff, size) {
  if (!box) return 1;
  if (!box.containsPoint(point)) return 0;
  if (!falloff) return 1;
  let weight = 1;
  for (let axis = 0; axis < 3; axis++) {
    const coordinate = point.getComponent(axis);
    const edge = Math.min(
      coordinate - box.min.getComponent(axis),
      box.max.getComponent(axis) - coordinate,
    );
    weight = Math.min(weight, edge / (size[axis] * falloff));
  }
  return weight * weight * (3 - 2 * weight);
}

// A spatial box alone can include a neighbouring limb on a fused mesh.
export function boneInfluence(geometry, bone, index) {
  if (bone == null) return 1;
  const joints = geometry?.attributes.skinIndex,
    weights = geometry?.attributes.skinWeight;
  if (!joints || !weights) return 0;
  let influence = 0;
  for (let k = 0; k < joints.itemSize; k++)
    if (joints.getComponent(index, k) === bone)
      influence += weights.getComponent(index, k);
  return Math.min(1, influence);
}

export function pickedBone(mesh, face, barycoord) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  if (!face || !skinIndex || !skinWeight || !mesh.skeleton) return;
  const scores = new Map();
  for (const [i, v] of [face.a, face.b, face.c].entries()) {
    for (let k = 0; k < skinIndex.itemSize; k++) {
      const id = skinIndex.getComponent(v, k);
      const value =
        skinWeight.getComponent(v, k) * (barycoord?.getComponent(i) ?? 1 / 3);
      if (value > 0) scores.set(id, (scores.get(id) || 0) + value);
    }
  }
  const [bone] = [...scores].sort((a, b) => b[1] - a[1])[0] || [];
  const joint = mesh.skeleton.bones[bone];
  if (joint) return { bone, name: joint.name };
}

export function partRegionWeights(
  positions,
  region,
  weights = new Float32Array(positions.count),
  geometry,
) {
  if (!region) return weights.fill(1);
  const box = partRegionBox(region);
  const falloff = region.falloff ?? 0.12;
  const point = new Vector3();
  for (let index = 0; index < positions.count; index++) {
    weights[index] =
      boneInfluence(geometry, region.bone, index) *
      partRegionWeight(
        point.fromBufferAttribute(positions, index),
        box,
        falloff,
        region.size,
      );
  }
  return weights;
}
