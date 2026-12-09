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

export function partRegionWeights(
  positions,
  region,
  weights = new Float32Array(positions.count),
) {
  if (!region) return weights.fill(1);
  const box = partRegionBox(region);
  const falloff = region.falloff ?? 0.12;
  const point = new Vector3();
  for (let index = 0; index < positions.count; index++) {
    weights[index] = partRegionWeight(
      point.fromBufferAttribute(positions, index),
      box,
      falloff,
      region.size,
    );
  }
  return weights;
}
