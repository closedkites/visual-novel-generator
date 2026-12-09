export const MAX_TIMELINE_TIME = 86400;
const tolerance = 1e-7;

export function clipDuration(asset, clip) {
  return asset?.durations?.[asset.clips.indexOf(clip)] || 1;
}

export function clipSpan(clip) {
  return ((clip.end - clip.start) * (clip.repeat ?? 1)) / (clip.rate ?? 1);
}

export function trackEnd(clips = []) {
  return clips.reduce(
    (end, clip) => Math.max(end, clip.at + clipSpan(clip)),
    0,
  );
}

export function hasSceneTimeline(scene) {
  return (
    scene?.timeline !== undefined ||
    !!scene?.objects?.some((item) => item.animationTrack !== undefined || item.poseTrack?.keys.length)
  );
}

export function timelineTime(scene, time, duration) {
  if (!hasSceneTimeline(scene)) return time;
  if (!(duration > 0)) return 0;
  const clock = Math.max(0, time);
  return scene.timeline?.loop === false
    ? Math.min(clock, duration)
    : clock % duration;
}

export function timelineWrapped(scene, start, elapsed, duration) {
  return (
    hasSceneTimeline(scene) &&
    scene.timeline?.loop !== false &&
    duration > 0 &&
    timelineTime(scene, start, duration) + elapsed >= duration
  );
}

export function objectTrack(object, asset) {
  if (!object) return [];
  if (object.animationTrack !== undefined) return object.animationTrack;
  if (!object.clip) return [];
  const cuts = object.cuts ?? [
    {
      clip: object.clip,
      start: 0,
      end: clipDuration(asset, object.clip),
      repeat: 1,
    },
  ];
  let at = 0;
  return cuts.map((value, index) => {
    const clip = { id: "cut-" + index, ...value, at, rate: object.speed };
    at += clipSpan(clip);
    return clip;
  });
}

export function sampleAnimationTrack(clips, seconds) {
  if (!clips?.length) return null;
  let first = clips[0],
    active;
  for (const clip of clips) {
    if (clip.at < first.at) first = clip;
    if (clip.at <= seconds && (!active || clip.at > active.at)) active = clip;
  }
  if (!active) return { clip: first.clip, time: first.holdAt ?? first.start };
  if (active.holdAt !== undefined) return { clip: active.clip, time: active.holdAt };
  const source = active.end - active.start;
  const elapsed = (seconds - active.at) * (active.rate ?? 1);
  return {
    clip: active.clip,
    time:
      elapsed >= source * (active.repeat ?? 1) - tolerance
        ? active.end
        : active.start + (elapsed % source),
  };
}

export function placeClip(clips, candidate, desired) {
  const others = clips
    .filter(({ id }) => id !== candidate.id)
    .sort((a, b) => a.at - b.at);
  const span = clipSpan(candidate);
  if (span <= 0 || span > MAX_TIMELINE_TIME) return null;
  const intervals = [];
  let end = 0;
  for (const clip of others) {
    if (clip.at - end >= span - tolerance)
      intervals.push([end, clip.at - span]);
    end = Math.max(end, clip.at + clipSpan(clip));
  }
  if (MAX_TIMELINE_TIME - end >= span - tolerance)
    intervals.push([end, MAX_TIMELINE_TIME - span]);
  let best = null;
  for (const [low, high] of intervals) {
    const at = Math.max(low, Math.min(high, desired));
    if (best === null || Math.abs(at - desired) < Math.abs(best - desired))
      best = at;
  }
  return best === null ? null : { ...candidate, at: best };
}

export function trimClip(clips, candidate, edge, desired, maxSource) {
  const sourcePerSecond = (candidate.rate ?? 1) / (candidate.repeat ?? 1);
  const minimum = Math.min(0.05, candidate.end - candidate.start, maxSource);
  const end = candidate.at + clipSpan(candidate);
  let low = 0,
    high = MAX_TIMELINE_TIME;
  for (const clip of clips) {
    if (clip.id === candidate.id) continue;
    if (clip.at < candidate.at) low = Math.max(low, clip.at + clipSpan(clip));
    else high = Math.min(high, clip.at);
  }
  if (edge === "start") {
    const earliest = Math.max(
      low,
      candidate.at - candidate.start / sourcePerSecond,
    );
    const latest = end - minimum / sourcePerSecond;
    const at = Math.max(earliest, Math.min(latest, desired));
    return {
      ...candidate,
      at,
      start: Math.max(
        0,
        candidate.start + (at - candidate.at) * sourcePerSecond,
      ),
    };
  }
  const ceiling = Math.min(
    high,
    end + (maxSource - candidate.end) / sourcePerSecond,
  );
  const floor = candidate.at + minimum / sourcePerSecond;
  const right = Math.min(ceiling, Math.max(floor, desired));
  return {
    ...candidate,
    end: Math.min(maxSource, candidate.end + (right - end) * sourcePerSecond),
  };
}

export function validateTimeline(scene, assets) {
  if (
    scene.timeline !== undefined &&
    (!scene.timeline || typeof scene.timeline.loop !== "boolean")
  ) {
    throw Error("Thiết lập lặp timeline không hợp lệ.");
  }
  for (const object of scene.objects) {
    if (object.animationTrack === undefined) continue;
    const asset = assets.find(({ id }) => id === object.asset);
    const clips = object.animationTrack;
    if (
      !Array.isArray(clips) ||
      clips.some(
        (clip) =>
          !clip ||
          typeof clip.id !== "string" ||
          !clip.id ||
          !asset?.clips.includes(clip.clip) ||
          (clip.holdAt !== undefined && (!Number.isFinite(clip.holdAt) || clip.holdAt < 0 || clip.holdAt > clipDuration(asset, clip.clip) + 0.001)) ||
          !Number.isFinite(clip.at) ||
          clip.at < 0 ||
          clip.at > MAX_TIMELINE_TIME ||
          !Number.isFinite(clip.start) ||
          clip.start < 0 ||
          !Number.isFinite(clip.end) ||
          clip.end <= clip.start ||
          clip.end > clipDuration(asset, clip.clip) + 0.001 ||
          !Number.isFinite(clip.rate) ||
          clip.rate <= 0 ||
          !Number.isInteger(clip.repeat) ||
          clip.repeat < 1 ||
          clip.repeat > 999 ||
          clip.at + clipSpan(clip) > MAX_TIMELINE_TIME + tolerance,
      ) ||
      new Set(clips.map(({ id }) => id)).size !== clips.length
    ) {
      throw Error("Clip timeline không hợp lệ · " + object.name);
    }
    const ordered = [...clips].sort((a, b) => a.at - b.at);
    for (let i = 1; i < ordered.length; i++) {
      if (
        ordered[i].at <
        ordered[i - 1].at + clipSpan(ordered[i - 1]) - tolerance
      ) {
        throw Error("Hai clip chồng lên nhau trên cùng track · " + object.name);
      }
    }
  }
}
