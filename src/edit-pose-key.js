import { objectTrack, sampleAnimationTrack, trackEnd } from "./timeline.js";
import { editModelParts } from "./part-editor.js";
import { samplePoseTrack, upsertPoseKey } from "./pose-track.js";

export function editPoseKey({
  project,
  scene,
  object,
  time,
  world,
  modal,
  error,
  saved,
}) {
  // An imported asset may still be populating the main viewport when its row is opened.
  const asset = project.assets.find((entry) => entry.id === object.asset);
  const track = objectTrack(object, asset);
  const span = trackEnd(track);
  const sample =
    world?.items.get(object.id)?.sampledPose ??
    sampleAnimationTrack(
      track,
      object.animationTrack === undefined && object.loop && span
        ? time % span
        : time,
    );
  const pose = samplePoseTrack(
    object.poseTrack,
    time,
    object.modelPose ?? null,
  );
  return editModelParts(project, scene, object, {
    world,
    modal,
    error,
    keyframe: {
      time,
      pose,
      sampledPose: sample ? { ...sample } : null,
      onSave(value) {
        object.poseTrack = upsertPoseKey(object.poseTrack, time, value);
        scene.timeline ??= { loop: true };
        saved();
      },
    },
  });
}
