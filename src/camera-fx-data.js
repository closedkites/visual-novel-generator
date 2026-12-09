export const cameraFxPresets = [
  { id: "door-scan", label: "Từ cửa vào, rồi quét từ dưới lên", seconds: 5.2 },
  { id: "bottom-up", label: "Quét từ dưới lên", seconds: 3.2 },
  { id: "top-down", label: "Quét từ trên xuống", seconds: 3.2 },
  { id: "descending-orbit", label: "Xoay quanh từ trên xuống", seconds: 5.6 },
  {
    id: "zoom-orbit",
    label: "Cận cảnh, xoay 360°, rồi về toàn thân",
    seconds: 7,
  },
  { id: "paparazzi", label: "Xoay quanh với chớp máy ảnh", seconds: 6.4 },
];

const presetIds = new Set(cameraFxPresets.map(({ id }) => id));
export const durationMin = 1.5;
export const durationMax = 24;

export function validateCameraFxSettings(fx, hasTarget, label) {
  if (fx === undefined) return undefined;
  if (
    !fx ||
    !presetIds.has(fx.kind) ||
    typeof fx.targetId !== "string" ||
    !fx.targetId.trim() ||
    !hasTarget(fx.targetId) ||
    !Number.isFinite(fx.seconds) ||
    fx.seconds < durationMin ||
    fx.seconds > durationMax ||
    (fx.flashes !== undefined &&
      (!Number.isInteger(fx.flashes) || fx.flashes < 1 || fx.flashes > 6))
  )
    throw Error("Hiệu ứng camera chưa hợp lệ trong “" + label + "”.");
  return fx;
}

export function validateCameraFxOverride(row, hasTarget, label) {
  if (row.cameraFxOff !== undefined && typeof row.cameraFxOff !== "boolean")
    throw Error(
      "Trạng thái hiệu ứng camera chưa hợp lệ trong “" + label + "”.",
    );
  return validateCameraFxSettings(row.cameraFx, hasTarget, label);
}

export function validateCameraFx(scene) {
  return validateCameraFxSettings(
    scene.cameraFx,
    (targetId) => scene.objects?.some(({ id }) => id === targetId),
    "scene " + scene.name,
  );
}

export function remapCameraFx(scene, objectIds) {
  if (!scene.cameraFx) return;
  const original = scene.cameraFx.targetId;
  const target =
    objectIds instanceof Map ? objectIds.get(original) : objectIds?.[original];
  if (target) scene.cameraFx = { ...scene.cameraFx, targetId: target };
  else delete scene.cameraFx;
}
