import { test } from "node:test";
import assert from "node:assert/strict";
import { sceneLength } from "../src/composition.js";
import { timelineTime } from "../src/timeline.js";
import {
  applyPoseClip,
  buildPoseClip,
  deletePoseKey,
  poseTrackEnd,
  samplePoseTrack,
  upsertPoseKey,
  validatePoseClips,
  validatePoseTrack,
} from "../src/pose-track.js";

const pose = (y, yaw = 0) => ({
  joints: [{ path: "0", rotation: [0, yaw, 0], translation: [0, y, 0] }],
  regions: [],
});
const y = (value) => value.joints[0].translation[1];

test("full pose keys use eased interpolation from base, support explicit rest, and hold", () => {
  const base = pose(2);
  const track = {
    keys: [
      { time: 2, pose: pose(6) },
      { time: 4, pose: null },
    ],
  };
  assert.equal(samplePoseTrack(track, 0, base), base);
  assert.equal(y(samplePoseTrack(track, 0.5, base)), 2.625);
  assert.equal(y(samplePoseTrack(track, 1, base)), 4);
  assert.equal(y(samplePoseTrack(track, 2, base)), 6);
  assert.equal(y(samplePoseTrack(track, 3, base)), 3);
  assert.equal(samplePoseTrack(track, 4, base), null);
  assert.equal(samplePoseTrack(track, 10, base), null);
  assert.equal(
    y(samplePoseTrack({ keys: [{ time: 0, pose: pose(1) }] }, 0, base)),
    1,
  );
  assert.equal(y(samplePoseTrack({ keys: [] }, 1, base)), 2);
});

test("rotations cross the short arc and static region centers, masks and transforms blend", () => {
  const base = pose(0, 170),
    end = pose(0, -170);
  const startRegion = {
    id: "hip",
    path: "1",
    region: { center: [0, 0, 0], size: [1, 1, 1] },
    pivot: [0, 0, 0],
    rotation: [10, 0, 0],
    translation: [0, 0, 0],
  };
  base.regions = [startRegion];
  end.regions = [
    {
      ...startRegion,
      region: { center: [2, 0, 0], size: [3, 3, 3], falloff: 0.24 },
      pivot: [0, 2, 0],
      rotation: [30, 0, 0],
      translation: [0, 0, 6],
    },
  ];
  const track = { keys: [{ time: 2, pose: end }] };
  const middle = samplePoseTrack(track, 1, base);
  assert.equal(Math.abs(middle.joints[0].rotation[1]), 180);
  assert.deepEqual(middle.regions[0].region, {
    center: [1, 0, 0],
    size: [2, 2, 2],
    falloff: 0.18,
  });
  assert.deepEqual(middle.regions[0].rotation, [20, 0, 0]);
  assert.deepEqual(middle.regions[0].pivot, [0, 1, 0]);
  assert.deepEqual(middle.regions[0].translation, [0, 0, 3]);
  end.regions[0].path = "2";
  validatePoseTrack({
    keys: [{ time: 0, pose: samplePoseTrack(track, 1, base) }],
  });
});

test("clip snapshots own their data and move to an arbitrary playhead", () => {
  const base = pose(1),
    source = pose(4);
  const revised = upsertPoseKey(upsertPoseKey(undefined, 3.5, null), 1, source);
  source.joints[0].translation[1] = 10;
  assert.equal(y(revised.keys[0].pose), 4);
  const id = { id: "rise", name: "Rise", assetId: "actor" };
  const clip = buildPoseClip(revised, base, id);
  base.joints[0].translation[1] = 12;
  assert.equal(y(clip.keys[0].pose), 1);
  assert.equal(poseTrackEnd(clip), 3.5);
  const shifted = applyPoseClip(
    {
      keys: [
        { time: 1, pose: null },
        { time: 2, pose: pose(50) },
        { time: 2.8, pose: pose(91) },
        { time: 5.5, pose: pose(19) },
        { time: 9, pose: null },
      ],
    },
    clip,
    2,
  );
  assert.deepEqual(
    shifted.keys.map(({ time }) => time),
    [1, 2, 3, 5.5, 9],
  );
  assert.equal(y(shifted.keys[1].pose), 1);
  assert.deepEqual(
    deletePoseKey(shifted, 1).keys.map(({ time }) => time),
    [2, 3, 5.5, 9],
  );
  assert.throws(() => applyPoseClip(null, clip, 86400), /giới hạn/);
  validatePoseClips({
    assets: [{ id: "actor", kind: "glb" }],
    poseClips: [clip],
  });
  assert.throws(
    () => validatePoseClips({ assets: [], poseClips: [clip] }),
    /mô hình GLB/,
  );
  assert.throws(
    () => validatePoseTrack({ keys: [{ time: 0 }, { time: 0, pose: null }] }),
    /Keyframe/,
  );
  assert.throws(
    () => validatePoseTrack({ keys: [{ time: 1, pose: false }] }),
    /Tư thế/,
  );
});

test("an object pose track extends a scene and obeys scene wrap and hold", () => {
  const object = {
    poseTrack: {
      keys: [
        { time: 0, pose: null },
        { time: 8.5, pose: pose(1) },
      ],
    },
  };
  const scene = { objects: [object], dialogue: [], sounds: [] };
  const duration = sceneLength({ assets: [] }, scene);
  assert.equal(duration, 8.5);
  assert.equal(timelineTime(scene, 10, duration), 1.5);
  assert.equal(
    timelineTime({ ...scene, timeline: { loop: false } }, 10, duration),
    8.5,
  );
});
