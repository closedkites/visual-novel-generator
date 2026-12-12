import { validatePoseTrack } from "./pose-track.js";
import { validateModelPose } from "./model-pose-data.js";

const axes = ["x", "y", "z"];
const pathPattern = /^(?:root|\d+(?:\/\d+)*)$/;

export const PART_SHAPE_DEFAULTS = Object.freeze({
  axis: "z", bendAxis: "y", direction: 1, bend: 0, length: 1, straighten: 0,
});

function finiteBetween(value, min, max) {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function vectorInput(value, positive = false) {
  return Array.isArray(value) && value.length === 3 && value.every((number) =>
    typeof number === "number" && Number.isFinite(number) && (!positive || number > 0));
}

export function readPartShape(operation) {
  if (!operation || typeof operation !== "object" || Array.isArray(operation) ||
      typeof operation.path !== "string" || !pathPattern.test(operation.path)) return null;
  const axis = operation.axis ?? PART_SHAPE_DEFAULTS.axis;
  const bendAxis = operation.bendAxis ?? (axis === "z" ? "y" : "z");
  const direction = operation.direction ?? PART_SHAPE_DEFAULTS.direction;
  const bend = operation.bend ?? PART_SHAPE_DEFAULTS.bend;
  const length = operation.length ?? PART_SHAPE_DEFAULTS.length;
  const straighten = operation.straighten ?? PART_SHAPE_DEFAULTS.straighten;
  const region = operation.region;
  if (!axes.includes(axis) || !axes.includes(bendAxis) || bendAxis === axis ||
      ![1, -1].includes(direction) || !finiteBetween(bend, -175, 175) ||
      !finiteBetween(length, 0.05, 8) || !finiteBetween(straighten, 0, 1)) return null;
  if (region?.bone !== undefined && (!Number.isInteger(region.bone) || region.bone < 0)) return null;
  if (region != null && (!vectorInput(region.center) || !vectorInput(region.size, true) ||
      (region.falloff !== undefined && !finiteBetween(region.falloff, 0, 0.49)))) return null;
  return {
    path: operation.path, axis, bendAxis, direction, bend, length, straighten,
    ...(region ? { region: { ...(region.bone != null ? {bone: region.bone} : {}), center: [...region.center], size: [...region.size], falloff: region.falloff ?? 0.12 } } : {}),
  };
}

export function validatePartShapes(instance) {
  if (instance?.partShapes === undefined) return true;
  const rows = instance.partShapes;
  if (!Array.isArray(rows)) throw Error("Chỉnh hình bộ phận cần một danh sách hợp lệ.");
  const paths = new Set();
  for (const raw of rows) {
    const operation = readPartShape(raw);
    if (!operation || paths.has(operation.path)) throw Error("Bộ phận chỉnh hình trùng hoặc thông số không hợp lệ.");
    paths.add(operation.path);
  }
  return true;
}

export function validateCastPose(pose, label) {
  if (
    !pose || typeof pose !== "object" || Array.isArray(pose) ||
    ["x", "y", "z", "yaw", "scale", "speed"].some((key) =>
      pose[key] !== undefined && !Number.isFinite(pose[key]),
    ) ||
    (pose.scale !== undefined && pose.scale <= 0) ||
    (pose.speed !== undefined && pose.speed <= 0) ||
    (pose.model !== undefined && typeof pose.model !== "string") ||
    (pose.anim !== undefined && typeof pose.anim !== "string") ||
    ["partShapeModel", "modelPoseModel"].some((key) =>
      pose[key] !== undefined && (typeof pose[key] !== "string" || !pose[key].trim()))
  ) throw Error("Vị trí hoặc mô hình nhân vật không hợp lệ: " + label);
  validatePartShapes(pose);
  validateModelPose(pose);
  validatePoseTrack(pose.poseTrack, label);
}
