import { poseTrackEnd } from "./pose-track.js";
import { remapCameraFx } from "./camera-fx-data.js";
import {
  clipDuration,
  hasSceneTimeline,
  trackEnd,
  validateTimeline,
} from "./timeline.js";
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const widgetTypes = {
  bar: {
    title: "Thanh ngang",
    label: "Tiến trình",
    symbol: "◆",
    color: "#efae68",
    source: "progress",
    w: 30,
    h: 11,
  },
  cells: {
    title: "Thanh phân đoạn",
    label: "Năng lượng",
    symbol: "✦",
    color: "#92cba8",
    source: "progress",
    w: 30,
    h: 11,
  },
  dial: {
    title: "Vòng tiến độ",
    label: "Tiến độ",
    symbol: "◎",
    color: "#98b7f0",
    source: "progress",
    w: 18,
    h: 21,
  },
  thermo: {
    title: "Nhiệt kế",
    label: "Độ nhạy",
    symbol: "♨",
    color: "#ed836d",
    source: "heat",
    w: 14,
    h: 35,
  },
  heatbar: {
    title: "Dải nhiệt",
    label: "Độ nhạy",
    symbol: "♨",
    color: "#efa565",
    source: "heat",
    w: 29,
    h: 11,
  },
  image: {
    title: "Lớp ảnh PNG",
    label: "Hình ảnh",
    symbol: "",
    color: "#ffffff",
    source: "progress",
    w: 24,
    h: 25,
  },
  html: {
    title: "Lớp HTML5",
    label: "HTML5",
    symbol: "",
    color: "#ffffff",
    source: "progress",
    w: 32,
    h: 24,
  },
};
export function widget(type, x = 8, y = 14) {
  const { title, ...base } = widgetTypes[type];
  return {
    id: crypto.randomUUID(),
    type,
    ...base,
    x,
    y,
    target: "",
    locked: "dim",
    opened: "glow",
    media: "",
  };
}
export function initScene(s) {
  s.auto ??= false;
  s.rate ??= 0;
  s.heatRate ??= 0;
  s.sounds ??= [];
  s.dialogue ??= [];
  s.ui ??= [widget("bar", 9, 15), widget("heatbar", 67, 15)];
  return s;
}
export function remapSceneTemplateObjects(interaction, oldObjects, newObjects) {
  if (interaction?.type !== "loops" && interaction?.type !== "touch")
    return interaction;
  const actors = new Map(
    oldObjects.map(({ id }, index) => [id, newObjects[index]?.id]),
  );
  if (interaction.type === "touch")
    return {
      ...interaction,
      actorId: actors.get(interaction.actorId) ?? interaction.actorId,
    };
  return {
    ...interaction,
    actorId: actors.get(interaction.actorId) ?? interaction.actorId,
    rounds: interaction.rounds.map((round) =>
      round.actorId
        ? { ...round, actorId: actors.get(round.actorId) ?? round.actorId }
        : round,
    ),
  };
}
export function duplicate(s, name) {
  const c = structuredClone(s);
  c.id = crypto.randomUUID();
  c.name = name;
  for (const row of [...c.objects, ...c.ui, ...c.sounds, ...c.dialogue]) {
    row.id = crypto.randomUUID();
    if (row.target === s.id) row.target = c.id;
  }
  if (c.interaction?.type === "loops" || c.interaction?.type === "touch") {
    c.interaction = remapSceneTemplateObjects(
      c.interaction,
      s.objects,
      c.objects,
    );
  }
  const ids = new Map(s.objects.map((o, i) => [o.id, c.objects[i].id]));
  for (const object of c.objects)
    for (const pin of object.ikPins || [])
      if (pin.attach && ids.has(pin.attach.object)) pin.attach.object = ids.get(pin.attach.object);
  if (c.cameraFx) remapCameraFx(c, ids);
  return c;
}
export function durationOf(a, clip) {
  return clipDuration(a, clip);
}
export function cut(a, clip) {
  return { clip, start: 0, end: durationOf(a, clip), repeat: 1 };
}
export function sampleCuts(parts, time, loop) {
  const length = parts.reduce((n, p) => n + (p.end - p.start) * p.repeat, 0);
  if (!length) return null;
  if (!loop && time >= length)
    return { clip: parts.at(-1).clip, time: parts.at(-1).end };
  let t = Math.max(0, time) % length;
  for (const p of parts) {
    const span = p.end - p.start,
      run = span * p.repeat;
    if (t < run) return { clip: p.clip, time: p.start + (t % span) };
    t -= run;
  }
  return { clip: parts[0].clip, time: parts[0].start };
}
export const sequenceLength = (parts) =>
  parts.reduce((n, p) => n + (p.end - p.start) * p.repeat, 0);
export function sceneLength(p, s) {
  const timeline = hasSceneTimeline(s);
  return Math.max(
    timeline ? 0.05 : 5,
    ...s.dialogue.map((d) => d.at + d.length),
    ...s.sounds.map((a) => a.at + a.end - a.start),
    ...s.objects.map((o) => poseTrackEnd(o.poseTrack)),
    ...s.objects.map((o) =>
      o.animationTrack !== undefined
        ? trackEnd(o.animationTrack)
        : timeline && !o.clip
          ? 0
          : sequenceLength(
              o.cuts || [
                cut(
                  p.assets.find((a) => a.id === o.asset),
                  o.clip,
                ),
              ],
            ) / o.speed,
    ),
  );
}
const between = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
export function checkComposition(p) {
  p.media ??= [];
  const ids = (arr) =>
    Array.isArray(arr) &&
    arr.every((x) => x && typeof x.id === "string") &&
    new Set(arr.map((x) => x.id)).size === arr.length;
  if (!ids(p.media)) throw Error("Thư viện media không hợp lệ.");
  for (const m of p.media) {
    const ok =
      m.kind === "html"
        ? typeof m.data === "string"
        : m.kind === "image"
          ? /^data:image\/png;base64,/i.test(m.data)
          : m.kind === "audio" &&
            /^data:(audio\/[\w.+-]+|application\/octet-stream)?;base64,/i.test(
              m.data,
            ) &&
            between(m.duration, 0.001, 86400);
    if (!ok || typeof m.name !== "string")
      throw Error("Tệp media không hợp lệ.");
  }
  const media = (id, k) => p.media.some((m) => m.id === id && m.kind === k);
  for (const s of p.scenes) {
    initScene(s);
    validateTimeline(s, p.assets);
    if (
      typeof s.auto !== "boolean" ||
      ![s.rate, s.heatRate].every((n) => between(n, 0, 100)) ||
      ![s.ui, s.dialogue, s.sounds].every(ids)
    )
      throw Error("Dữ liệu dàn dựng không hợp lệ.");
    for (const w of s.ui)
      if (
        !Object.hasOwn(widgetTypes, w.type) ||
        ![w.x, w.y, w.w, w.h].every((n) => between(n, 0, 100)) ||
        !w.w ||
        !w.h ||
        w.x + w.w > 100.01 ||
        w.y + w.h > 100.01 ||
        !["progress", "heat"].includes(w.source) ||
        !["dim", "hide", "plain"].includes(w.locked) ||
        !["glow", "pulse", "plain"].includes(w.opened) ||
        typeof w.label !== "string" ||
        typeof w.symbol !== "string" ||
        !/^#[0-9a-f]{6}$/i.test(w.color) ||
        typeof w.target !== "string" ||
        (["image", "html"].includes(w.type) && !media(w.media, w.type))
      )
        throw Error("Lớp giao diện không hợp lệ.");
    for (const a of s.sounds) {
      const m = p.media.find((m) => m.id === a.media);
      if (
        m?.kind !== "audio" ||
        !between(a.at, 0, 86400) ||
        !between(a.start, 0, m.duration) ||
        !between(a.end, a.start + 0.000001, m.duration + 0.001) ||
        !between(a.volume, 0, 1) ||
        typeof a.loop !== "boolean"
      )
        throw Error("Đoạn âm thanh không hợp lệ.");
    }
    for (const d of s.dialogue)
      if (
        !between(d.at, 0, 86400) ||
        !between(d.length, 0.05, 86400) ||
        !between(d.rate, 1, 250) ||
        !["type", "fade", "instant"].includes(d.effect) ||
        !["top", "bottom"].includes(d.place) ||
        typeof d.speaker !== "string" ||
        typeof d.text !== "string" ||
        (d.portrait && !media(d.portrait, "image"))
      )
        throw Error("Lời thoại không hợp lệ.");
    for (const o of s.objects) {
      if (
        o.cuts !== undefined &&
        (!Array.isArray(o.cuts) ||
          !o.cuts.length ||
          !o.cuts.every((c) => {
            const a = p.assets.find((a) => a.id === o.asset);
            return (
              a.clips.includes(c.clip) &&
              between(c.start, 0, 86400) &&
              between(
                c.end,
                c.start + 0.000001,
                a.durations ? durationOf(a, c.clip) + 0.001 : 86400,
              ) &&
              Number.isInteger(c.repeat) &&
              between(c.repeat, 1, 999)
            );
          }))
      )
        throw Error("Chuỗi clip không hợp lệ.");
    }
  }
  p.version = 2;
  return p;
}
