import { validatePoseClipMotion } from "./pose-clip-motion.js";
import { validatePoseTrack, validatePoseClips } from "./pose-track.js";
import { validateModelPose } from "./model-pose-data.js";
import { validateCameraFx } from "./camera-fx-data.js";
import { validatePartShapes } from "./part-shape-data.js";
import { validateTasks } from "./summer-editor.js";
import { validateSummerConfig } from "./summer-rules.js";
import { validateSceneTemplate } from "./scene-templates.js";
import { initScene, checkComposition, widget } from "./composition.js";
import { prepareProject, storyNode } from "./story-model.js";
import { roomKinds, migrateInteriorRooms, createRoom } from "./interiors.js";
export const presets = [
  { id: "ring", name: "Võ đài", kind: "ring", clips: [] },
  {
    id: "amber",
    name: "Võ sĩ A",
    kind: "amber",
    clips: ["Ra đòn", "Trúng đòn", "Phòng thủ", "Đứng chờ"],
  },
  {
    id: "teal",
    name: "Võ sĩ B",
    kind: "teal",
    clips: ["Trúng đòn", "Phòng thủ", "Ra đòn", "Đứng chờ"],
  },
  { id: "crate", name: "Thùng tập", kind: "crate", clips: [] },
  { id: "wall", name: "Tường phòng", kind: "wall", clips: [] },
  { id: "bed", name: "Giường", kind: "bed", clips: [] },
];
export const uid = () => crypto.randomUUID();
export function instance(asset, p = [0, 0, 0], yaw = 0) {
  return {
    id: uid(),
    asset: asset.id,
    name: asset.name,
    p: [...p],
    r: [0, yaw, 0],
    s: [1, 1, 1],
    clip: asset.clips[0] || "",
    speed: 1,
    loop: true,
    visible: true,
  };
}
export function stage(name, i = 0) {
  return initScene({
    id: uid(),
    name,
    gain: 10,
    heat: i ? 15 : 0,
    limit: 85,
    cool: 6,
    recovery: "wait",
    objects: [],
  });
}
export function example() {
  const scenes = ["Khởi động", "Đối luyện", "Tăng tốc"].map((name, i) => {
    const scene = stage(name, i);
    scene.auto = true;
    scene.rate = i === 0 ? 10 : 2;
    scene.heatRate = i === 0 ? 0 : 5 + i;
    if (i === 1) {
      scene.ui[1] = widget("thermo", 83, 15);
      scene.dialogue.push({
        id: uid(),
        at: 0,
        length: 5,
        speaker: "Huấn luyện viên",
        text: "Độ nhạy đang tăng. Chọn Nghỉ để hạ nhiệt rồi tiếp tục đối luyện.",
        rate: 32,
        effect: "type",
        place: "bottom",
        portrait: "",
      });
    }
    scene.objects = [
      instance(presets[0]),
      instance(presets[1], [-0.7, 0.8, 0.12], 85),
      instance(presets[2], [0.7, 0.8, -0.12], -95),
    ];
    scene.objects.slice(1).forEach((o) => (o.speed = 1 + i * 0.35));
    return scene;
  });
  return {
    format: "canh-studio",
    version: 2,
    media: [],
    name: "Võ đài tập luyện",
    assets: structuredClone(presets),
    scenes,
  };
}
export function novelDemo() {
  const p = example();
  p.name = "Chìa khóa phòng tập";
  const room = createRoom("office-linen", p, stage, instance);
  room.name = "Phòng trực";
  room.gain = 50;
  room.ui = [widget("bar", 10, 15)];
  room.ui[0].label = "Trả chìa khóa";
  const actor = {
    id: uid(),
    kind: "vn-art",
    artKind: "characters",
    artId: "minh",
    name: "Minh",
    clips: [],
  };
  p.assets.push(actor);
  room.objects.push(instance(actor, [0.55, 0.025, -0.85]));
  room.dialogue = [
    {
      id: uid(),
      at: 0,
      length: 4,
      speaker: "Minh",
      text: "Cậu đặt chìa khóa lên bàn giúp mình nhé.",
      effect: "instant",
      rate: 25,
      place: "bottom",
      portrait: "",
    },
  ];
  p.scenes.push(room);
  prepareProject(p, true);
  const n = storyNode(
    "scene",
    "Ghé phòng trực",
    room.id,
    p.story.nodes.at(-1).id,
  );
  p.story.nodes.splice(-1, 0, n);
  const map = p.story.nodes.find((n) => n.type === "explore");
  map.title = "Cửa phòng trực";
  map.text = "Phòng trực ở cuối hành lang. Chọn cửa để vào.";
  map.spots[0].label = "Vào phòng trực";
  map.spots[0].to = n.id;
  p.story.nodes.find((n) => n.type === "choice").choices.at(-1).label =
    "Mang chìa khóa đến phòng trực";
  return p;
}
export function validate(p) {
  if (
    p?.format !== "canh-studio" ||
    ![1, 2, 3].includes(p.version) ||
    !Array.isArray(p.assets) ||
    !p.scenes?.length ||
    !Array.isArray(p.scenes) ||
    typeof p.name !== "string"
  )
    throw Error("Tệp dự án không hợp lệ.");
  const unique = (arr) =>
    new Set(arr.map((x) => x.id)).size === arr.length &&
    arr.every((x) => typeof x.id === "string" && typeof x.name === "string");
  if (!unique(p.assets) || !unique(p.scenes))
    throw Error("ID hoặc tên không hợp lệ.");
  validatePoseClips(p);
  for (const a of p.assets) {
    if (
      !Array.isArray(a.clips) ||
      !a.clips.every((x) => typeof x === "string") ||
      !(
        presets.some((x) => x.kind === a.kind) ||
        roomKinds.has(a.kind) ||
        (a.kind === "vn-art" &&
          ["characters", "backgrounds"].includes(a.artKind) &&
          typeof a.artId === "string") ||
        (a.kind === "glb" &&
          typeof a.data === "string" &&
          a.data.startsWith("data:") &&
          a.data.includes(";base64,"))
      )
    )
      throw Error("Asset không hợp lệ.");
  }
  for (const s of p.scenes) {
    validateTasks(s.taskSteps);
    if (
      (s.fixedCamera !== undefined && typeof s.fixedCamera !== "boolean") ||
      (s.fixedCamera && !s.camera) ||
      (s.camera?.fov !== undefined &&
        !(
          Number.isFinite(s.camera.fov) &&
          s.camera.fov >= 10 &&
          s.camera.fov <= 120
        ))
    )
      throw Error("Thiết lập góc máy không hợp lệ.");
    if (
      s.camera &&
      ![s.camera.eye, s.camera.target].every(
        (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite),
      )
    )
      throw Error("Góc máy không hợp lệ.");

    if (
      !Array.isArray(s.objects) ||
      !unique(s.objects) ||
      !["wait", "back"].includes(s.recovery) ||
      !["gain", "heat", "limit", "cool"].every(
        (k) => Number.isFinite(s[k]) && s[k] >= 0 && s[k] <= 100,
      ) ||
      s.gain <= 0 ||
      s.limit <= 0 ||
      s.cool <= 0
    )
      throw Error("Quy tắc scene không hợp lệ.");
    validateCameraFx(s);
    for (const o of s.objects) {
      validatePartShapes(o);
      validateModelPose(o);
      const a = p.assets.find((a) => a.id === o.asset);
      if (o.poseTrack !== undefined) {
        if (a?.kind !== "glb") throw Error("Keyframe tư thế cần mô hình GLB.");
        validatePoseTrack(o.poseTrack, o.name);
      }
      if (
        !a ||
        ![o.p, o.r, o.s].every(
          (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite),
        ) ||
        !Number.isFinite(o.speed) ||
        o.speed <= 0 ||
        typeof o.visible !== "boolean" ||
        typeof o.loop !== "boolean" ||
        (o.clip && !a.clips.includes(o.clip))
      )
        throw Error("Dữ liệu đối tượng không hợp lệ.");
    }
  }
  migrateInteriorRooms(p, stage, instance);
  checkComposition(p);
  validatePoseClipMotion(p);
  for (const scene of p.scenes) validateSceneTemplate(scene, p);
  if (p.summer) validateSummerConfig(p.summer, p.scenes, p.story);
  return prepareProject(p);
}
export class Session {
  constructor(project, first = 0, last = project.scenes.length - 1) {
    this.first = first;
    this.last = last;
    this.scenes = project.scenes;
    this.i = first;
    this.unlocked = first;
    this.progress = this.scenes.map(() => 0);
    this.heat = 0;
    this.blocked = false;
    this.done = false;
    this.resting = false;
  }
  get scene() {
    return this.scenes[this.i];
  }
  select(i) {
    if (!this.done && i !== this.i && i >= this.first && i <= this.unlocked) {
      this.i = i;
      this.resting = false;
      this.blocked =
        this.heat >= this.scene.limit &&
        (this.scene.heat > 0 || this.scene.heatRate > 0);
    }
  }
  tick(dt) {
    if (this.done) return;
    const s = this.scene;
    if (this.blocked || this.resting || !s.heatRate)
      this.heat = Math.max(0, this.heat - s.cool * dt);
    if (this.blocked) {
      if (this.heat <= s.limit * 0.65) this.blocked = false;
      return;
    }
    if (this.resting) return;
    const gain = s.auto ? s.rate * dt : 0,
      heat = (s.heatRate || 0) * dt;
    if (gain || heat) return this.advance(gain, heat);
  }
  hit() {
    if (this.done || this.blocked || this.resting) return "blocked";
    return this.advance(this.scene.gain, this.scene.heat);
  }
  advance(gain, heat) {
    const s = this.scene;
    this.heat = Math.min(100, this.heat + heat);
    if (heat > 0 && this.heat >= s.limit) {
      this.blocked = true;
      if (s.recovery === "back" && this.i > this.first) {
        this.progress[this.i] = 0;
        this.unlocked = this.i - 1;
        this.i--;
        this.progress[this.i] = 0;
        this.blocked =
          (this.scene.heat > 0 || this.scene.heatRate > 0) &&
          this.heat >= this.scene.limit;
      }
      return "fail";
    }
    this.progress[this.i] = Math.min(100, this.progress[this.i] + gain);
    if (this.progress[this.i] >= 100) {
      if (this.i === this.last) {
        this.done = true;
        return "complete";
      }
      if (this.i === this.unlocked) {
        this.unlocked++;
        return "unlock";
      }
    }
    return "hit";
  }
}
