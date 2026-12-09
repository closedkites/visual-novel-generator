import { POSE_ADJUSTMENTS, validateModelPose } from "./model-pose-data.js";
import { MAX_TIMELINE_TIME } from "./timeline.js";

const ZERO = [0, 0, 0];
const validTime = (time) =>
  Number.isFinite(time) && time >= 0 && time <= MAX_TIMELINE_TIME;
const nonempty = (value) => typeof value === "string" && !!value.trim();

export function validatePoseTrack(track, label = "") {
  if (track === undefined) return true;
  const invalid = () =>
    Error("Keyframe tư thế không hợp lệ." + (label ? " " + label : ""));
  if (!track || !Array.isArray(track.keys)) throw invalid();
  let time = -1;
  for (const key of track.keys) {
    if (
      !key ||
      !validTime(key.time) ||
      key.time <= time ||
      !Object.hasOwn(key, "pose") ||
      key.pose === undefined
    )
      throw invalid();
    if (key.pose !== null) validateModelPose({ modelPose: key.pose });
    time = key.time;
  }
  return true;
}

export function validatePoseClips(project) {
  if (project.poseClips === undefined) return true;
  if (!Array.isArray(project.poseClips))
    throw Error("Thư viện clip tư thế không hợp lệ.");
  const ids = new Set();
  const assets = new Set(
    project.assets.filter(({ kind }) => kind === "glb").map(({ id }) => id),
  );
  for (const clip of project.poseClips) {
    if (
      !clip ||
      !nonempty(clip.id) ||
      ids.has(clip.id) ||
      !nonempty(clip.name) ||
      !assets.has(clip.assetId) ||
      clip.keys?.[0]?.time !== 0
    )
      throw Error(
        "Clip tư thế thiếu thông tin hoặc mô hình GLB không còn trong dự án.",
      );
    validatePoseTrack(clip, clip.name);
    ids.add(clip.id);
  }
  return true;
}

export function poseTrackEnd(track) {
  return track?.keys?.at(-1)?.time ?? 0;
}

const lerp = (a, b, amount) => a + (b - a) * amount;
const mixVector = (a, b, amount) =>
  a.map((value, index) => lerp(value, b[index], amount));
const shortestTurn = (delta) => ((((delta + 540) % 360) + 360) % 360) - 180;

function transformAt(a, b, amount) {
  const start = a?.rotation ?? ZERO;
  const end = b?.rotation ?? ZERO;
  return {
    rotation: start.map((value, index) =>
      shortestTurn(value + shortestTurn(end[index] - value) * amount),
    ),
    translation: mixVector(
      a?.translation ?? ZERO,
      b?.translation ?? ZERO,
      amount,
    ),
  };
}

function mixRows(a, b, identify, mix) {
  const left = new Map(a?.map((row) => [identify(row), row]));
  const right = new Map(b?.map((row) => [identify(row), row]));
  return Array.from(new Set([...left.keys(), ...right.keys()]), (id) =>
    mix(left.get(id), right.get(id)),
  );
}

function mixPoses(a, b, amount) {
  if (!a && !b) return null;
  const joints = mixRows(
    a?.joints,
    b?.joints,
    (joint) => joint.path,
    (left, right) => ({
      path: (left ?? right).path,
      ...transformAt(left, right, amount),
    }),
  );
  const regions = mixRows(
    a?.regions,
    b?.regions,
    (region) => region.id,
    (left, right) => {
      let blend = amount;
      if (left && right && left.path !== right.path) {
        // A region cannot travel between mesh-local spaces. Fade through rest.
        if (amount < 0.5) {
          right = undefined;
          blend = 2 * amount;
        } else {
          left = undefined;
          blend = 2 * amount - 1;
        }
      }
      const common = left ?? right;
      const start = left ?? common;
      const end = right ?? common;
      return {
        id: common.id,
        path: common.path,
        name: common.name,
        region: {
          center: mixVector(start.region.center, end.region.center, blend),
          size: mixVector(start.region.size, end.region.size, blend),
          falloff: lerp(
            start.region.falloff ?? 0.12,
            end.region.falloff ?? 0.12,
            blend,
          ),
        },
        pivot: mixVector(start.pivot, end.pivot, blend),
        ...transformAt(left, right, blend),
      };
    },
  );
  const adjustments = {};
  for (const key of Object.keys(POSE_ADJUSTMENTS)) {
    const value = lerp(
      a?.adjustments?.[key] ?? 0,
      b?.adjustments?.[key] ?? 0,
      amount,
    );
    if (value !== 0) adjustments[key] = value;
  }
  return {
    joints,
    regions,
    ...(Object.keys(adjustments).length ? { adjustments } : {}),
  };
}

export function samplePoseTrack(track, time, base = null) {
  const keys = track?.keys;
  if (!keys?.length) return base;
  const clock = Math.max(0, time || 0);
  let lo = 0,
    hi = keys.length;
  while (lo < hi) {
    const middle = (lo + hi) >>> 1;
    if (keys[middle].time <= clock) lo = middle + 1;
    else hi = middle;
  }
  const left = keys[lo - 1] ?? { time: 0, pose: base };
  const right = keys[lo];
  if (!right || clock === left.time) return left.pose;
  const t = (clock - left.time) / (right.time - left.time);
  return mixPoses(left.pose, right.pose, t * t * (3 - 2 * t));
}

export function upsertPoseKey(track, time, pose) {
  validatePoseTrack({ keys: [{ time, pose }] });
  const keys = (track?.keys ?? []).filter((key) => key.time !== time);
  keys.push({ time, pose: structuredClone(pose) });
  keys.sort((a, b) => a.time - b.time);
  return { keys };
}

export function deletePoseKey(track, time) {
  return { keys: (track?.keys ?? []).filter((key) => key.time !== time) };
}

export function buildPoseClip(track, base, { id, name, assetId }) {
  if (!track?.keys?.length || ![id, name, assetId].every(nonempty))
    throw Error("Cần keyframe và tên để lưu clip tư thế.");
  const keys = structuredClone(track.keys);
  if (keys[0].time !== 0)
    keys.unshift({ time: 0, pose: structuredClone(base ?? null) });
  const clip = { id, name: name.trim(), assetId, keys };
  validatePoseTrack(clip, name);
  return clip;
}

export function applyPoseClip(track, clip, at) {
  validatePoseTrack(clip);
  if (
    !clip?.keys?.length ||
    !validTime(at) ||
    !validTime(at + poseTrackEnd(clip))
  )
    throw Error("Clip tư thế vượt giới hạn của timeline.");
  const end = at + poseTrackEnd(clip);
  const keys = (track?.keys ?? []).filter(
    (key) => key.time < at || key.time > end,
  );
  for (const key of clip.keys) {
    const time = at + key.time;
    keys.push({ time, pose: structuredClone(key.pose) });
  }
  return { keys: keys.sort((a, b) => a.time - b.time) };
}
