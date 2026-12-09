import {
  clipDuration,
  clipSpan,
  objectTrack,
  trackEnd,
  validateTimeline,
} from "./timeline.js";
import { poseTrackEnd } from "./pose-track.js";

const epsilon = 1e-8;
const uid = () => crypto.randomUUID();

// A repeated source can usually be represented by three pieces: the end of the
// first pass, complete passes, and the beginning of the last pass.
function sliceBlock(block, from, to) {
  const left = Math.max(from, block.at);
  const right = Math.min(to, block.at + clipSpan(block));
  if (right <= left + epsilon) return [];
  const span = block.end - block.start;
  const rate = block.rate;
  const pieces = [];
  let cursor = left;
  let remaining = (right - left) * rate;
  let phase = ((left - block.at) * rate) % span;
  if (phase < epsilon || span - phase < epsilon) phase = 0;
  function append(start, end, repeat = 1) {
    if (end <= start) return;
    pieces.push({ ...block, id: uid(), at: cursor, start, end, repeat });
    const used = (end - start) * repeat;
    remaining -= used;
    cursor += used / rate;
  }
  if (phase && remaining > epsilon)
    append(
      block.start + phase,
      block.start + Math.min(span, phase + remaining),
    );
  let count = Math.floor((remaining + epsilon) / span);
  if (count > 999 * 20000)
    throw Error("Khoảng lặp quá dài để chuyển thành các đoạn timeline.");
  while (count > 0) {
    const step = Math.min(999, count);
    append(block.start, block.end, step);
    count -= step;
  }
  if (remaining > epsilon)
    append(block.start, block.start + Math.min(span, remaining));
  return pieces;
}

function blocksBetween(object, asset, from, to) {
  const track = objectTrack(object, asset);
  const end = trackEnd(track);
  if (!track.length || end <= 0 || to <= from) return [];
  const cycling = object.animationTrack === undefined && object.loop;
  if (!cycling) return track.flatMap((block) => sliceBlock(block, from, to));
  if (track.length === 1) {
    return sliceBlock(
      { ...track[0], repeat: Math.ceil(to / end) * track[0].repeat },
      from,
      to,
    );
  }
  const result = [];
  for (
    let cycle = Math.floor(from / end);
    cycle * end < to - epsilon;
    cycle++
  ) {
    // A very long sequence of alternating clips cannot be compacted into a repeat count.
    if (result.length > 20000)
      throw Error("Hãy thu ngắn khoảng hoạt ảnh nền trước khi ghép.");
    for (const block of track) {
      result.push(
        ...sliceBlock({ ...block, at: block.at + cycle * end }, from, to),
      );
    }
  }
  return result;
}

function held(asset, clip, time, at, span) {
  const end = clipDuration(asset, clip);
  return {
    id: uid(),
    clip,
    at,
    start: 0,
    end,
    rate: end / span,
    repeat: 1,
    holdAt: time,
  };
}

function fillHolds(blocks, asset, from, to, original) {
  if (!original.length || to <= from) return blocks;
  let at = from;
  const sorted = [...original].sort((a, b) => a.at - b.at);
  function still(t, length) {
    const previous = sorted.findLast((block) => block.at <= t + epsilon);
    const source = previous || sorted[0];
    return held(
      asset,
      source.clip,
      source.holdAt ?? (previous ? source.end : source.start),
      t,
      length,
    );
  }
  const filled = [];
  for (const block of blocks.sort((a, b) => a.at - b.at)) {
    if (block.at > at + epsilon) filled.push(still(at, block.at - at));
    filled.push(block);
    at = block.at + clipSpan(block);
  }
  if (to > at + epsilon) filled.push(still(at, to - at));
  return filled;
}

export function captureClipMotion(object, asset, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return undefined;
  const source = objectTrack(object, asset);
  if (!source.length) return undefined;
  const blocks = fillHolds(
    blocksBetween(object, asset, 0, duration),
    asset,
    0,
    duration,
    source,
  );
  return blocks.length ? { duration, blocks } : undefined;
}

export function applyClipMotion(object, clip, at, asset, sceneDuration = 0) {
  if (!clip.motion) return;
  const { duration, blocks } = clip.motion;
  const stop = at + duration;
  const source = objectTrack(object, asset);
  const authored = object.animationTrack !== undefined || !!object.cuts?.length;
  const horizon =
    authored || at > 0 ? Math.max(trackEnd(source), sceneDuration) : 0;
  const before = fillHolds(
    blocksBetween(object, asset, 0, at),
    asset,
    0,
    at,
    source,
  );
  const after = fillHolds(
    blocksBetween(object, asset, stop, horizon),
    asset,
    stop,
    horizon,
    source,
  );
  const pasted = blocks.map((block) => ({
    ...block,
    at: at + block.at,
    id: uid(),
  }));
  const result = [...before, ...pasted, ...after];
  validateTimeline({ objects: [{ ...object, animationTrack: result }] }, [
    asset,
  ]);
  object.animationTrack = result;
}

export function validatePoseClipMotion(project) {
  for (const clip of project.poseClips ?? []) {
    if (clip.motion === undefined) continue;
    const motion = clip.motion;
    if (
      !motion ||
      !Number.isFinite(motion.duration) ||
      motion.duration <= 0 ||
      Math.abs(motion.duration - poseTrackEnd(clip)) > 1e-6 ||
      !Array.isArray(motion.blocks) ||
      !motion.blocks.length
    )
      throw Error("Hoạt ảnh nền của clip tư thế không hợp lệ.");
    validateTimeline(
      {
        objects: [
          {
            asset: clip.assetId,
            name: clip.name,
            animationTrack: motion.blocks,
          },
        ],
      },
      project.assets,
    );
    if (Math.abs(trackEnd(motion.blocks) - motion.duration) > 1e-6)
      throw Error("Thời lượng hoạt ảnh nền khác thời lượng clip tư thế.");
  }
}
