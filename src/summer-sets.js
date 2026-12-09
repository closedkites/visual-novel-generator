import { instance } from "./model.js";
import { duplicate } from "./composition.js";
import { storyNode } from "./story-model.js";
import tv from "./summer-assets/television.glb";
import mirror from "./summer-assets/standing-mirror.glb";
import seated from "./summer-assets/haruka-seated.glb";
import renPlate from "./summer-assets/plate-ren.glb";
import akikoPlate from "./summer-assets/plate-akiko.glb";
import harukaPlate from "./summer-assets/plate-haruka.glb";
import yuiPlate from "./summer-assets/plate-yui.glb";
import bathPlate from "./summer-assets/plate-bath.glb";

const furniture = [
  ["television", "TV · chương trình cơm trứng", tv],
  ["mirror", "Gương đứng", mirror],
  ["haruka-seated", "Haruka · ngồi trên sofa", seated],
  ["plate-guest", "Biển phòng Ren", renPlate],
  ["plate-akiko", "Biển phòng Akiko", akikoPlate],
  ["plate-haruka", "Biển phòng Haruka", harukaPlate],
  ["plate-yui", "Biển phòng Yui", yuiPlate],
  ["plate-bath", "Biển phòng tắm", bathPlate],
];
function place(p, room, key, xyz, yaw = 0, scale = 1) {
  const a = p.assets.find((a) => a.id === key);
  if (!a) return;
  const o = instance(a, xyz, yaw);
  o.s = [scale, scale, scale];
  room.objects.push(o);
  return o;
}
function addScene(p, scene, nodeId) {
  p.scenes.push(scene);
  p.story.nodes.push(
    Object.assign(storyNode("scene", scene.name, scene.id), {
      id: nodeId,
      background: "",
    }),
  );
}
function isolatedScene(source, id, name) {
  const sc = duplicate(source, name);
  Object.assign(sc, {
    id,
    fixedCamera: true,
    ui: [],
    sounds: [],
    dialogue: [],
    auto: true,
    rate: 0,
    gain: 100,
    heat: 0,
    heatRate: 0,
  });
  delete sc.taskSteps;
  return sc;
}
export function addSummerSets(p) {
  for (const [key, name, data] of furniture) {
    const id = "summer-prop-" + key;
    if (!p.assets.some((a) => a.id === id))
      p.assets.push({
        id,
        name,
        data,
        kind: "glb",
        clips: key === "haruka-seated" ? ["Sinh hoạt"] : [],
        ...(key === "mirror" ? { mirrorSurface: true } : {}),
      });
  }
  const home = (id) =>
    p.scenes.find(
      (s) => s.id === p.summer.rooms.find((r) => r.id === id)?.sceneId,
    );
  const kind = (o) =>
    p.assets.find((a) => a.id === o.asset)?.interiorModel?.split("/")[1];
  for (const room of p.summer.rooms.filter(
    (r) => r.private || r.id === "bath",
  )) {
    room.doorSceneId ??= "summer-door-" + room.id;
    if (p.scenes.some((s) => s.id === room.doorSceneId)) continue;
    const src = home(room.id);
    if (!src) continue;
    const sc = isolatedScene(src, room.doorSceneId, "Trước cửa · " + room.name);
    const architecture = [
      "floor",
      "stonefloor",
      "wall",
      "portal",
      "door",
      "ceiling",
    ];
    sc.objects = sc.objects.filter((o) => architecture.includes(kind(o)));
    // Hall-side camera faces a real door mesh. No resident meshes are in this scene.
    sc.camera = { eye: [0.93, 1.4, 0.36], target: [3.5, 1.17, 0], fov: 50 };
    place(p, sc, "summer-prop-plate-" + room.id, [3.51, 1.62, 0], -90, 1.32);
    place(p, sc, "summer-prop-lantern", [3.12, 0.035, -1.11], 0, 0.84);
    addScene(p, sc, "door-" + room.id);
  }
  for (const event of p.summer.encounters || []) {
    if (p.scenes.some((s) => s.id === event.sceneId)) continue;
    const source =
      event.id === "bath-interrupt"
        ? p.scenes.find(
            (s) =>
              s.id === p.summer.rooms.find((r) => r.id === "bath")?.doorSceneId,
          )
        : home(event.roomId);
    if (!source) continue;
    const sc = isolatedScene(source, event.sceneId, event.title);
    if (event.id === "haruka-tv") {
      sc.objects = sc.objects.filter((o) => kind(o) !== "chair");
      place(p, sc, "summer-prop-television", [0.94, 0.035, 1.26], -134);
      place(p, sc, "summer-prop-haruka-seated", [-0.7, 0.105, -0.84], 22);
      sc.camera = {
        eye: [-3.0, 1.49, 2.36],
        target: [-0.03, 0.86, -0.04],
        fov: 64,
      };
    } else if (event.id === "yui-mirror") {
      place(p, sc, "summer-prop-mirror", [1.4, 0.03, -1.94], -45);
      place(p, sc, "summer-cast-yui", [0.78, 0.04, -0.92], 153, 0.96);
      sc.camera = {
        eye: [-2.30, 1.53, .27],
        target: [1.10, 1.28, -1.51],
        fov: 34,
      };
    } else if (event.id === "akiko-late-talk") {
      place(p, sc, "summer-cast-akiko", [-1.76, 0.045, 0.89], -30, 0.98);
      place(p, sc, "summer-prop-lantern", [-0.81, 0.035, 0.64], 0, 0.85);
      sc.camera = {
        eye: [-2.38, 1.48, 2.64],
        target: [-0.77, 1.2, -0.44],
        fov: 64,
      };
    }
    addScene(p, sc, "chance-" + event.id);
  }
}
