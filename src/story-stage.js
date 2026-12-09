import { Vector3 } from "three";
import { World } from "./world.js";
import { createRoom } from "./interiors.js";
import { stage, instance } from "./model.js";
import { CameraFx } from "./camera-fx.js";
import { sceneLength } from "./composition.js";
import { timelineTime, timelineWrapped } from "./timeline.js";

export const defaultRoom = "office-linen";
export const shots = [
  ["wide", "Toàn phòng"],
  ["medium", "Hội thoại"],
  ["door", "Hướng ra cửa"],
];
export function castPose(node, side) {
  const base = side === "left"
    ? { x: -1.98, y: 0.028, z: 0.83, yaw: -12, scale: 1 }
    : side === "center"
      ? { x: -1.48, y: 0.04, z: 1.06, yaw: -30, scale: 0.96 }
      : { x: -0.64, y: 0.028, z: 1.47, yaw: -48, scale: 1 };
  return { ...base, ...node.cast?.[side] };
}

export class StoryStage {
  constructor(host) {
    this.host = host;
    this.world = new World(host, {
      hit: (event) => {
        if (
          !this.onPersonPick ||
          this.cameraActive ||
          host.dataset.ready !== "true"
        )
          return;
        const personId = this.world.itemAt(event)?.o.personId;
        if (personId) this.onPersonPick(personId);
      },
      select() {},
    });
    this.world.playMode = true;
    this.world.fitAspect = 1.25;
    this.world.resize();
    this.world.renderer.domElement.setAttribute(
      "aria-label",
      "Không gian 3D của màn truyện",
    );
    this.rooms = new Map();
    this.library = { assets: [] };
    this.clock = 0;
    this.cameraMotion = new CameraFx();
  }
  get cameraActive() {
    return this.cameraMotion.active;
  }
  get playbackTime() {
    return timelineTime(this.timelineRoom, this.clock, this.timelineDuration);
  }
  get timelineFinished() {
    return this.timelineRoom?.timeline?.loop === false && this.clock >= this.timelineDuration;
  }
  resetCameraEntrance() {
    this.cameraEntry = null;
    this.cameraMotion.stop();
  }
  stopCamera() {
    if (this.cameraEntry) this.cameraEntry.used = true;
    return this.cameraMotion.stop();
  }
  previewCamera(fx = this.cameraContext?.fx) {
    return this.startCamera(fx, true);
  }
  startCamera(fx, preview = false) {
    const context = this.cameraContext;
    if (
      !fx ||
      !context ||
      context.suppressed ||
      this.host.dataset.ready !== "true"
    )
      return false;
    const objects = [...this.world.items.values()].map(({ o }) => o);
    const targetId =
      typeof fx.targetId === "string" && fx.targetId.startsWith("person:")
        ? objects.find(
            (o) => o.personId === fx.targetId.slice(7) && o.visible !== false,
          )?.id
        : fx.targetId;
    if (!targetId) return false;
    const show = (active) => {
      if (active) this.host.dataset.cameraFx = "playing";
      else delete this.host.dataset.cameraFx;
      this.host.dispatchEvent(
        new CustomEvent("stagecamera", {
          bubbles: true,
          detail: { active, preview },
        }),
      );
    };
    const started = this.cameraMotion.start(
      this.world,
      {
        name: context.name,
        objects,
        camera: this.authoredCamera,
        interiorTemplate: context.interiorTemplate,
        cameraFx: { ...fx, targetId },
      },
      {
        assets: this.cameraAssets,
        onFinish: () => show(false),
      },
    );
    if (started) show(true);
    return started;
  }
  startEntrance() {
    const entry = this.cameraEntry;
    const context = this.cameraContext;
    if (
      !entry ||
      entry.used ||
      entry.scheduled ||
      !context?.play ||
      context.suppressed ||
      this.host.dataset.ready !== "true"
    )
      return;
    // Story navigation can paint a previous node and its destination in the
    // same turn. Only the final room is allowed to start its entrance.
    entry.scheduled = true;
    queueMicrotask(() => {
      entry.scheduled = false;
      const current = this.cameraContext;
      if (
        entry !== this.cameraEntry ||
        entry.used ||
        !current?.play ||
        current.suppressed ||
        this.host.dataset.ready !== "true"
      )
        return;
      entry.used = true;
      if (current.fx) this.startCamera(current.fx);
    });
  }
  set(project, node, options = {}) {
    const w = this.world,
      s = project.story;
    const gamePreview = node.type === "scene";
    const linked = project.scenes.find(
      (v) => v.id === (gamePreview ? node.sceneId : node.setId),
    );
    const roomId = node.room || defaultRoom;
    if (!linked && !this.rooms.has(roomId))
      this.rooms.set(roomId, createRoom(roomId, this.library, stage, instance));
    const room = linked || this.rooms.get(roomId);
    const play =
      options.playCamera ??
      !!this.host.ownerDocument.body?.classList.contains("vnRunning");
    const projectKey = project.projectId || project;
    const roomKey =
      options.cameraRoomKey ??
      node.cameraEntryKey ??
      (linked ? "set:" + linked.id : "room:" + roomId);
    const suppressed = !!(
      gamePreview ||
      node.threshold ||
      node.suppressCamera ||
      options.suppressCamera
    );
    const prior = this.cameraContext;
    if (
      suppressed ||
      (prior &&
        (prior.roomKey !== roomKey ||
          prior.projectKey !== projectKey ||
          (prior.play && !play)))
    )
      this.cameraMotion.stop();
    this.cameraContext = {
      name: room.name,
      interiorTemplate: room.interiorTemplate,
      play,
      projectKey,
      roomKey,
      suppressed,
      fx: node.cameraFxOff ? undefined : (node.cameraFx ?? room.cameraFx),
    };
    if (!play) this.cameraEntry = null;
    else if (
      !suppressed &&
      (this.cameraEntry?.roomKey !== roomKey ||
        this.cameraEntry?.projectKey !== projectKey)
    )
      this.cameraEntry = { projectKey, roomKey, used: false };
    const bg =
      !gamePreview && s.backgrounds.find((a) => a.id === node.background);
    const sides = node.occupants
      ? ["left", "right", "center"].slice(0, node.occupants.length)
      : ["left", "right"];
    const cast = gamePreview ? [] : sides.flatMap((side, i) => {
      const actor = s.characters.find(({ id }) => id === (node.occupants?.[i] || node[side]));
      return actor ? [{ actor, side, pose: castPose(node, side) }] : [];
    });
    const signature = [
      project,
      room,
      !!node.threshold,
      linked && this.sceneRevision,
      bg?.id,
      bg?.image,
      ...cast.flatMap(({ actor, side, pose }) => [
        side, actor.id, actor.base, actor.image, actor.model, actor.anim,
        actor.id === node.speaker,
        pose.x, pose.y, pose.z, pose.yaw, pose.scale, pose.speed,
        pose.model, pose.anim, pose.partShapeModel,
        JSON.stringify(pose.partShapes),
        pose.modelPoseModel, JSON.stringify(pose.modelPose), JSON.stringify(pose.poseTrack),
      ]),
    ];
    const shot = node.threshold ? "threshold" : node.shot || "wide";
    if (
      this.poseRoom !== room ||
      this.shot !== shot ||
      this.poseRevision !== this.sceneRevision
    ) {
      this.cameraMotion.stop();
      let pose = node.threshold
        ? { eye: [0.93, 1.4, 0.36], target: [3.5, 1.17, 0], fov: 50 }
        : room.camera;
      if (!linked && shot === "medium")
        pose = { ...pose, target: [-1.18, 1.33, 0.78], fov: 53 };
      if (!linked && shot === "door")
        pose = { ...pose, target: [3.5, 1.18, -0.03], fov: 58 };
      w.restoreCamera(pose, {
        locked: true,
        interior: !!room.interiorTemplate,
      });
      w.grid.visible = false;
      w.cam.updateMatrixWorld();
      this.authoredCamera = w.cameraPose();
      this.poseRoom = room;
      this.shot = shot;
      this.poseRevision = this.sceneRevision;
    }
    w.daylight(node.shift);
    if (
      this.key &&
      this.key.length === signature.length &&
      signature.every((v, i) => v === this.key[i])
    ) {
      this.startEntrance();
      return;
    }
    this.key = signature;
    const objects = node.threshold
        ? room.objects.filter((o) =>
            [
              "floor",
              "stonefloor",
              "wall",
              "portal",
              "door",
              "ceiling",
            ].includes(
              project.assets
                .find((a) => a.id === o.asset)
                ?.interiorModel?.split("/")[1],
            ),
          )
        : room.objects.slice(),
      assets = linked ? project.assets.slice() : this.library.assets.slice();
    function insert(asset, id, p, yaw, scale) {
      const o = instance(asset, p, yaw);
      o.id = id;
      o.s = [scale, scale, scale];
      if (!assets.includes(asset)) assets.push(asset);
      objects.push(o);
      return o;
    }
    if (bg) {
      insert(
        {
          id: "wall:" + bg.id,
          name: bg.name,
          kind: "vn-art",
          artKind: "backgrounds",
          artId: bg.id,
          clips: [],
        },
        "story-wall-art",
        [0.27, 1.18, -2.68],
        0,
        0.35,
      );
    }
    cast.forEach(({ actor: a, side, pose: p }) => {
      const glb = project.assets.find(
        (v) =>
          v.id === (p.model || a.model) && v.kind === "glb" && !v.interiorModel,
      );
      const asset =
        glb ||
        (a.image
          ? {
              id: "portrait:" + a.id,
              name: a.name,
              kind: "vn-art",
              artKind: "characters",
              artId: a.id,
              clips: [],
            }
          : {
              id: "base:" + a.base,
              name: a.name,
              kind: "actor-" + a.base,
              clips: ["Đứng chờ", "Nói chuyện"],
            });
      const o = insert(asset, "cast-" + side, [p.x, p.y, p.z], p.yaw, p.scale);
      o.personId = a.id;
      o.castSide = side;
      o.speed = p.speed ?? 1;
      if (!glb)
        o.clip = p.anim ?? (a.id === node.speaker ? "Nói chuyện" : "Đứng chờ");
      if (glb) {
        o.narrativeHeight = 1.85;
        o.clip =
          p.anim === ""
            ? ""
            : glb.clips.includes(p.anim ?? a.anim)
              ? (p.anim ?? a.anim)
              : glb.clips[0] || "";
        if (p.partShapes?.length && (!p.partShapeModel || p.partShapeModel === glb.id))
          o.partShapes = structuredClone(p.partShapes);
        if (!p.modelPoseModel || p.modelPoseModel === glb.id) {
          if (p.modelPose) o.modelPose = structuredClone(p.modelPose);
          if (p.poseTrack) o.poseTrack = structuredClone(p.poseTrack);
        }
      }
    });
    this.clock = 0;
    this.timelineRoom = { ...room, objects };
    this.timelineDuration = sceneLength({ assets }, this.timelineRoom);
    this.host.dataset.ready = "false";
    w.populate({ objects }, assets, s)
      .then(() => {
        if (this.key === signature) {
          this.cameraAssets = assets;
          this.host.dataset.ready = "true";
          this.startEntrance();
        }
      })
      .catch((e) => {
        if (this.key === signature) {
          this.host.dataset.ready = "error";
          this.host.dispatchEvent(
            new CustomEvent("stageerror", { detail: e.message }),
          );
        }
      });
  }
  projectPoint(point) {
    const v = new Vector3(...point).project(this.world.cam);
    return {
      x: (v.x + 1) * 50,
      y: (1 - v.y) * 50,
      visible: v.z >= -1 && v.z <= 1,
    };
  }
  pick(x, y) {
    const w = this.world;
    w.root.updateMatrixWorld(true);
    return w.dropPoint({ clientX: x, clientY: y }).map((v) => +v.toFixed(4));
  }
  legacyPoint(spot) {
    // Original projects stored a region in a reference frame. Resolve its
    // center into world space at a fixed depth so it survives later resizes.
    const cam = this.world.cam.clone();
    cam.zoom = 1;
    cam.aspect = 16 / 9;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    const v = new Vector3(
      (spot.x + spot.w / 2) / 50 - 1,
      1 - (spot.y + spot.h / 2) / 50,
      0.5,
    ).unproject(cam);
    return v
      .sub(cam.position)
      .normalize()
      .multiplyScalar(3)
      .add(cam.position)
      .toArray();
  }
  frame(dt) {
    this.timelineLooped = timelineWrapped(this.timelineRoom, this.clock, dt, this.timelineDuration);
    this.clock += dt;
    this.cameraMotion.update(dt);
    this.world.frame(this.clock, this.playbackTime);
  }
}
