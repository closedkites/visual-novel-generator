const pathPattern = /^(?:root|\d+(?:\/\d+)*)$/;
const triple = (values, test = Number.isFinite) =>
  Array.isArray(values) && values.length === 3 && values.every(test);
const degrees = (value) => Number.isFinite(value) && Math.abs(value) <= 360;
const plain = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const POSE_ADJUSTMENTS = Object.freeze({
  hipRise: { min: -35, max: 35 },
  legSpread: { min: -45, max: 85 },
  kneeOpening: { min: -40, max: 60 },
  armRaise: { min: -65, max: 100 },
});

function validTransform(entry) {
  return (
    plain(entry) &&
    typeof entry.path === "string" &&
    pathPattern.test(entry.path) &&
    triple(entry.rotation, degrees) &&
    triple(entry.translation)
  );
}

function validRegion(entry) {
  const region = entry?.region;
  return (
    validTransform(entry) &&
    typeof entry.id === "string" &&
    !!entry.id.trim() &&
    (entry.name === undefined || typeof entry.name === "string") &&
    triple(entry.pivot) &&
    plain(region) &&
    triple(region.center) &&
    triple(region.size, (n) => Number.isFinite(n) && n > 0) &&
    (region.falloff === undefined ||
      (Number.isFinite(region.falloff) &&
        region.falloff >= 0 &&
        region.falloff < 0.5))
  );
}

export function validateModelPose(object) {
  if (object?.modelPose === undefined) return true;
  const pose = object.modelPose;
  if (
    !plain(pose) ||
    !Array.isArray(pose.joints) ||
    !Array.isArray(pose.regions) ||
    !pose.joints.every(validTransform) ||
    !pose.regions.every(validRegion) ||
    new Set(pose.joints.map(({ path }) => path)).size !== pose.joints.length ||
    new Set(pose.regions.map(({ id }) => id)).size !== pose.regions.length ||
    (pose.adjustments !== undefined &&
      (!plain(pose.adjustments) ||
        !Object.entries(pose.adjustments).every(
          ([name, value]) =>
            Object.hasOwn(POSE_ADJUSTMENTS, name) &&
            Number.isFinite(value) &&
            value >= POSE_ADJUSTMENTS[name].min &&
            value <= POSE_ADJUSTMENTS[name].max,
        )))
  )
    throw Error("Tư thế mô hình chưa hợp lệ.");
  return true;
}

export function hasModelPose(pose) {
  return !!(
    pose?.joints?.length ||
    pose?.regions?.length ||
    Object.values(pose?.adjustments || {}).some((value) => value !== 0)
  );
}
