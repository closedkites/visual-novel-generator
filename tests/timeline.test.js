import assert from "node:assert/strict";
import { test } from "node:test";
import { sceneLength } from "../src/composition.js";
import {
  clipSpan,
  hasSceneTimeline,
  objectTrack,
  placeClip,
  sampleAnimationTrack,
  timelineTime,
  timelineWrapped,
  trimClip,
  validateTimeline,
} from "../src/timeline.js";

const asset = { id: "model", clips: ["Look", "Walk"], durations: [4, 2] };
const clip = (id, at, fields = {}) => ({
  id,
  clip: "Look",
  at,
  start: 0,
  end: 2,
  repeat: 1,
  rate: 1,
  ...fields,
});
const room = (objects, options = {}) => ({
  objects,
  dialogue: [],
  sounds: [],
  ...options,
});
const actor = (animationTrack) => ({
  name: "Model",
  asset: asset.id,
  speed: 1,
  clip: "Look",
  animationTrack,
});
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + " != " + expected);

test("legacy clips and cuts can be edited without altering their original timings", () => {
  const original = {
    asset: asset.id,
    clip: "Look",
    speed: 2,
    loop: true,
    cuts: [
      { clip: "Look", start: 1, end: 3, repeat: 2 },
      { clip: "Walk", start: 0, end: 2, repeat: 1 },
    ],
  };
  const materialized = objectTrack(original, asset);
  assert.deepEqual(
    materialized.map(({ at, rate }) => ({ at, rate })),
    [
      { at: 0, rate: 2 },
      { at: 2, rate: 2 },
    ],
  );
  assert.equal(original.animationTrack, undefined);
  assert.equal(hasSceneTimeline(room([original])), false);
  assert.equal(timelineTime(room([original]), 19, 5), 19);
  assert.equal(sceneLength({ assets: [asset] }, room([original])), 5);
});

test("two actors sample the same clock but follow independently offset and trimmed clips", () => {
  const a = [
    clip("a", 0, { start: 1, end: 3 }),
    clip("b", 4, { clip: "Walk", start: 0.3, end: 1.8 }),
  ];
  const b = [clip("c", 1, { start: 0.5, end: 1.5, repeat: 2 })];
  assert.deepEqual(sampleAnimationTrack(a, 1.5), { clip: "Look", time: 2.5 });
  assert.deepEqual(sampleAnimationTrack(b, 1.5), { clip: "Look", time: 1 });
  assert.deepEqual(sampleAnimationTrack(b, 2.4).clip, "Look");
  near(sampleAnimationTrack(b, 2.4).time, 0.9);
  assert.deepEqual(sampleAnimationTrack(a, 3.1), { clip: "Look", time: 3 });
  assert.deepEqual(sampleAnimationTrack(b, 0.2), { clip: "Look", time: 0.5 });
  near(sampleAnimationTrack(a, 4.4).time, 0.7);
  assert.equal(sampleAnimationTrack([], 3.2), null);
  const s = room([actor(a), actor(b)], { timeline: { loop: true } });
  near(sceneLength({ assets: [asset] }, s), 5.5);
  near(timelineTime(s, 11.8, 5.5), 0.8);
  assert.equal(
    timelineTime({ ...s, timeline: { loop: false } }, 11.8, 5.5),
    5.5,
  );
});

test("dragging and trims obey neighboring clips and support reordering", () => {
  const lead = clip("lead", 1, { start: 0.6, end: 2.6 });
  const tail = clip("tail", 3.5);
  const clips = [lead, tail];
  near(placeClip(clips, lead, 5.6).at, 5.6);
  near(placeClip(clips, lead, 4.0).at, 5.5);
  const trimLeft = trimClip(clips, lead, "start", 1.5, 4);
  near(trimLeft.at, 1.5);
  near(trimLeft.start, 1.1);
  near(trimLeft.at + clipSpan(trimLeft), 3);
  const trimRight = trimClip(clips, lead, "end", 5, 4);
  near(trimRight.end, 3.1);
  near(trimRight.at + clipSpan(trimRight), 3.5);
  near(tail.at, 3.5);
});

test("validates references, source bounds and non-overlapping intervals per actor", () => {
  const one = [clip("id", 0), clip("next", 2)];
  const assembled = room([actor(one), actor([clip("independent", 0.4)])], {
    timeline: { loop: true },
  });
  validateTimeline(assembled, [asset]);
  assert.throws(
    () =>
      validateTimeline(room([actor([clip("a", 0), clip("b", 1)])]), [asset]),
    /chồng/,
  );
  assert.throws(
    () =>
      validateTimeline(room([actor([clip("a", 0, { clip: "Missing" })])]), [
        asset,
      ]),
    /không hợp lệ/,
  );
  assert.throws(
    () => validateTimeline(room([actor([clip("a", 0, { end: 6 })])]), [asset]),
    /không hợp lệ/,
  );
  assert.throws(
    () =>
      validateTimeline({ ...assembled, timeline: { loop: "yes" } }, [asset]),
    /không hợp lệ/,
  );
  assert.deepEqual(JSON.parse(JSON.stringify(assembled)), assembled);
});

test("animation, audio and dialogue contribute to a single sequence endpoint", () => {
  const s = room([actor([clip("id", 1)])], {
    timeline: { loop: true },
    sounds: [{ at: 1, start: 1, end: 4 }],
    dialogue: [{ at: 4, length: 1.2 }],
  });
  near(sceneLength({ assets: [asset] }, s), 5.2);
  near(timelineTime(s, 5.25, 5.2), 0.05);
  assert.equal(timelineWrapped(s, 5.19, 0.02, 5.2), true);
  assert.equal(timelineWrapped(s, 0.01, 0.14, 0.05), true);
  assert.equal(
    timelineWrapped({ ...s, timeline: { loop: false } }, 5.19, 0.02, 5.2),
    false,
  );
});
