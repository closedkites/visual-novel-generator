import titleCover from "./summer-assets/title-cover.jpg";
import { addSummerMusic } from "./summer-music.js";
import { addSummerSets } from "./summer-sets.js";
import akikoPortrait from "./summer-assets/akiko.webp";
import harukaPortrait from "./summer-assets/haruka.webp";
import yuiPortrait from "./summer-assets/yui.webp";
import renPortrait from "./summer-assets/ren.webp";
import { summerContent } from "./summer-content.js";
import { instance, stage, validate } from "./model.js";
import { createRoom } from "./interiors.js";
import { duplicate, widget } from "./composition.js";
import { storyNode } from "./story-model.js";
import akiko from "./summer-assets/akiko.glb";
import haruka from "./summer-assets/haruka.glb";
import yui from "./summer-assets/yui.glb";
import ren from "./summer-assets/ren.glb";
import kitchen from "./summer-assets/kitchen.glb";
import shoji from "./summer-assets/shoji.glb";
import produce from "./summer-assets/produce.glb";
import lantern from "./summer-assets/lantern.glb";
import luggage from "./summer-assets/luggage.glb";
import fan from "./summer-assets/fan.glb";

const props = [
  ["kitchen", "Bếp, chậu rửa và nồi cơm", kitchen],
  ["shoji", "Vách shōji", shoji],
  ["produce", "Khay cà chua chín", produce],
  ["lantern", "Đèn giấy chōchin", lantern],
  ["luggage", "Vali vải", luggage],
  ["fan", "Quạt giấy sensu", fan],
];
const activities = {
  market: [
    [
      "Cà chua chín vừa được mang về. Ren đặt chúng ở đâu?",
      ["Dưới bao gạo", "Trên cùng của giỏ rau", "Trong túi đồ khô"],
      1,
    ],
    [
      "Túi rong biển cần giữ giòn. Chọn chỗ cất.",
      ["Kệ khô có nắp", "Bồn rửa", "Cạnh nồi đang sôi"],
      0,
    ],
    [
      "Còn cá tươi mua cho bữa tối. Chọn việc cuối cùng.",
      ["Để cạnh cửa sổ", "Đặt lên giỏ rau", "Cất vào ngăn mát"],
      2,
    ],
  ],
  festival: [
    [
      "Haruka giữ hai nan tre. Chọn vật liệu để làm thân đèn.",
      ["Khăn lau", "Giấy washi", "Tấm gỗ"],
      1,
    ],
    [
      "Hai mép giấy đã gặp nhau. Ren cần làm gì?",
      ["Cắt mất nan", "Tháo đáy đèn", "Dán mép giấy"],
      2,
    ],
    [
      "Chọn cách mang chiếc đèn đã hoàn thành ra phố.",
      ["Buộc quai vào khung tre", "Kéo mép giấy", "Đặt dưới đáy giỏ"],
      0,
    ],
  ],
  fireworks: [
    [
      "Yui tìm chỗ ngồi bên bờ sông. Trải gì trước?",
      ["Chiếu gấp", "Áo đi mưa", "Quạt giấy"],
      0,
    ],
    [
      "Trời đứng gió. Bỏ món nào vào túi ngoài?",
      ["Album ảnh", "Quạt giấy", "Hộp bút"],
      1,
    ],
    [
      "Yui muốn chụp cả nhà lúc pháo hoa nở. Kiểm tra gì?",
      ["Đèn bếp", "Đồng hồ ở nhà", "Máy ảnh và cuộn phim"],
      2,
    ],
  ],
};
function put(p, room, key, xyz, yaw = 0, scale = 1) {
  const a = p.assets.find(
    (v) => v.id === "summer-prop-" + key || v.id === "summer-cast-" + key,
  );
  const obj = instance(a, xyz, yaw);
  obj.s = [scale, scale, scale];
  room.objects.push(obj);
  return obj;
}
function decorate(p, room, id) {
  // Doors and the near half of each room remain free for staging the cast.
  if (id === "kitchen") {
    const remove = [
      "dining",
      "rug",
      "chair",
      "bowl",
      "cabinet",
      "lamp",
      "screen",
      "art",
    ];
    room.objects = room.objects.filter(
      (o) =>
        !remove.includes(
          p.assets.find((a) => a.id === o.asset)?.interiorModel?.split("/")[1],
        ),
    );
    put(p, room, "kitchen", [-0.7, 0.04, -2.38]);
    put(p, room, "produce", [-0.84, 0.98, -2.31], 10, 0.65);
  }
  if (["living", "guest", "yui", "dining", "kitchen"].includes(id)) {
    put(p, room, "shoji", [-2.4, 0.63, -2.72], 0, 0.83);
  }
  if (id === "guest") put(p, room, "luggage", [1.13, 0.06, -0.7], -16, 1.18);
  if (id === "yui") put(p, room, "lantern", [-1.45, 0.05, 0.88], 0, 1.3);
  if (id === "akiko") put(p, room, "lantern", [1.77, 0.05, 0.81], 0, 1.2);
  if (id === "haruka") put(p, room, "luggage", [-2.04, 0.045, -0.45], 22, 0.92);
}
export const familyMarks = [
  { x: -0.75, y: 0.045, z: 0.7, yaw: -37, scale: 0.97 },
  { x: 0.07, y: 0.045, z: 1.15, yaw: -57, scale: 1.02 },
  { x: 0.76, y: 0.045, z: 1.49, yaw: -65, scale: 0.95 },
];
export const summerProjectId = "summer-yokohama-house-v1";
export function summerProject(id = crypto.randomUUID()) {
  const data = structuredClone(summerContent);
  const p = {
    format: "canh-studio",
    version: 3,
    projectId: id,
    gameShell: { language: "en", allowVietnamese: true, cover: titleCover },
    name: data.title,
    assets: [],
    media: [],
    scenes: [],
    summer: data,
  };
  const portraits = {
    akiko: akikoPortrait,
    haruka: harukaPortrait,
    yui: yuiPortrait,
    ren: renPortrait,
  };
  const models = { akiko, haruka, yui, ren };
  for (const a of data.people)
    p.assets.push({
      id: "summer-cast-" + a.id,
      name: a.name,
      kind: "glb",
      clips: ["Sinh hoạt"],
      durations: [4],
      data: models[a.id],
    });
  for (const [key, name, data] of props)
    p.assets.push({
      id: "summer-prop-" + key,
      name,
      kind: "glb",
      clips: [],
      data,
    });
  const nodes = [];
  p.story = {
    characters: data.people.map((v) => ({
      id: v.id,
      name: v.name,
      base: v.id === "ren" ? "minh" : "mai",
      image: "",
      preview: portraits[v.id],
      model: "summer-cast-" + v.id,
      anim: "Sinh hoạt",
    })),
    backgrounds: [],
    entry: "",
    nodes,
  };
  for (const spec of data.rooms) {
    const room = createRoom(spec.template, p, stage, instance);
    room.id = spec.sceneId;
    room.name = spec.name;
    room.ui = [];
    room.heat = 0;
    decorate(p, room, spec.id);
    p.scenes.push(room);
    const n = storyNode("line", spec.name, room.id);
    Object.assign(n, {
      id: "visit-" + spec.id,
      setId: room.id,
      background: "",
      text: spec.description,
      left: spec.owner || "",
    });
    nodes.push(n);
  }
  p.story.entry = "visit-" + data.startRoom;
  for (const milestone of data.milestones) {
    const room = duplicate(
      p.scenes.find((s) => s.id === "home-" + milestone.roomId),
      milestone.title,
    );
    room.id = milestone.sceneId;
    room.auto = true;
    room.rate = 0;
    room.gain = 34;
    room.heat = 0;
    room.taskSteps = activities[milestone.id].map(
      ([prompt, options, answer]) => ({ prompt, options, answer }),
    );
    if (milestone.id === "festival") {
      for (const [x, s] of [
        [-1.05, 0.77],
        [-0.38, 0.9],
        [0.14, 0.77],
      ])
        put(p, room, "lantern", [x, 0.91, -0.12], 0, s);
    } else if (milestone.id === "fireworks") {
      put(p, room, "fan", [-0.72, 0.07, 0.88], 40, 1.5);
      put(p, room, "luggage", [-0.12, 0.06, 0.66], 8, 1.2);
    }
    const actorId = Object.keys(milestone.requires.affection)[0];
    put(p, room, actorId, [-1.85, 0.045, 0.84], -19);
    const bar = widget("cells", 6, 7);
    bar.label = milestone.title;
    bar.symbol = "";
    bar.color = "#e8bd69";
    bar.w = 37;
    room.ui = [bar];
    p.scenes.push(room);
    nodes.push(
      Object.assign(storyNode("scene", room.name, room.id), {
        id: "activity-" + milestone.id,
        background: "",
      }),
    );
  }
  for (const ending of data.endings) {
    const room = duplicate(
      p.scenes.find(
        (s) =>
          s.id === "home-" + (ending.id === "together" ? "dining" : "living"),
      ),
      ending.title,
    );
    room.id = ending.sceneId;
    if (ending.id === "together") {
      for (const obj of room.objects) {
        const piece = p.assets
          .find((a) => a.id === obj.asset)
          ?.interiorModel?.split("/")[1];
        if (["dining", "chair", "bowl", "rug"].includes(piece))
          obj.p[2] -= 0.74;
      }
    }
    ["akiko", "haruka", "yui"].forEach((id, i) =>
      put(
        p,
        room,
        id,
        [familyMarks[i].x, familyMarks[i].y, familyMarks[i].z],
        familyMarks[i].yaw,
        familyMarks[i].scale,
      ),
    );
    if (ending.id === "farewell")
      put(p, room, "luggage", [-1.08, 0.055, 0.8], 20);
    p.scenes.push(room);
    nodes.push(
      Object.assign(storyNode("end", ending.title, room.id), {
        id: "ending-" + ending.id,
        background: "",
        setId: room.id,
        text: ending.text,
      }),
    );
  }
  p.summer.edition = 3;
  addSummerSets(p);
  addSummerMusic(p);
  if (id === summerProjectId) {
    // The bundled JSON, player and first-run studio share the same editable object ids.
    const ids = new Map();
    for (const a of p.assets)
      if (a.interiorModel) {
        const key = "kit-" + a.interiorModel;
        ids.set(a.id, key);
        a.id = key;
      }
    for (const sc of p.scenes) {
      for (const [i, o] of sc.objects.entries()) {
        o.asset = ids.get(o.asset) || o.asset;
        o.id = sc.id + "-object-" + i;
      }
      for (const field of ["ui", "dialogue", "sounds"])
        sc[field].forEach((v, i) => (v.id = sc.id + "-" + field + "-" + i));
    }
  }
  return validate(p);
}

const previousRoutines = [
  [
    "akiko-3-1",
    "Phơi thảm chân",
    "Hai cô cháu đem tấm thảm ra cửa sổ trước khi trời đổ mưa.",
  ],
  [
    "akiko-5-1",
    "Chăm chậu húng",
    "Ren tỉa lá héo còn Akiko kê chậu gần cửa sổ hơn.",
  ],
  [
    "haruka-0-1",
    "Xếp hộp thức ăn",
    "Haruka dán nhãn phần cà ri để Ren biết còn một hộp cho mình.",
  ],
];
// Upgrade projects from the original shipped house without recreating the
// hand-edited game scenes or replacing changes to existing schedules.
export function openStudioProject(p) {
  const c = p?.summer;
  if (
    c?.version === 1 &&
    c.edition === undefined &&
    !c.encounters &&
    [
      "guest",
      "akiko",
      "haruka",
      "yui",
      "bath",
      "living",
      "kitchen",
      "dining",
    ].every((id) => c.rooms?.some((r) => r.id === id)) &&
    ["ren", "akiko", "haruka", "yui"].every((id) =>
      c.people?.some((v) => v.id === id),
    )
  ) {
    const defaults = summerContent;
    const changes = [
      [0, "akiko", 1, "dining"],
      [0, "haruka", 1, "kitchen"],
      [0, "yui", 1, "living"],
      [5, "akiko", 1, "living"],
      [5, "haruka", 2, "living"],
      [6, "haruka", 1, "living"],
    ];
    for (const [day, who, shift, old] of changes) {
      if (c.schedules?.[day]?.[who]?.[shift] === old)
        c.schedules[day][who][shift] = defaults.schedules[day][who][shift];
    }
    for (const r of c.rooms) {
      const src = defaults.rooms.find((v) => v.id === r.id);
      if (src?.doorSchedule) {
        r.doorSchedule ??= structuredClone(src.doorSchedule);
        r.entry ??= src.entry;
        if (r.minAffection === 6) delete r.minAffection;
      }
    }
    for (const [id, label, text] of previousRoutines) {
      const row = c.actions.find((v) => v.id === id),
        replacement = defaults.actions.find((v) => v.id === id);
      if (row && replacement && row.label === label && row.text === text) {
        row.label = replacement.label;
        row.text = replacement.text;
      }
    }
    for (const a of defaults.actions) {
      if (
        !c.actions.some((v) => v.id === a.id) &&
        !(
          a.weekday !== undefined &&
          a.id === a.personId + "-" + a.weekday + "-" + a.shift
        ) &&
        !["akiko-letter", "haruka-interview", "yui-portrait"].includes(a.id)
      )
        c.actions.push(structuredClone(a));
    }
    for (const m of c.milestones) {
      const orig = defaults.milestones.find((v) => m.id === v.id);
      if (orig && m.roomId === orig.roomId && m.requires)
        m.requires.present ??= structuredClone(orig.requires.present);
    }
    c.encounters = structuredClone(defaults.encounters);
    c.edition = 2;
    addSummerSets(p);
  }
  if (c?.edition === 2) {
    const defaultActions = new Map(summerContent.actions.map((a) => [a.id, a]));
    for (const action of c.actions || []) {
      const source = defaultActions.get(action.id);
      if (
        source?.prompt &&
        action.prompt === undefined &&
        source.label === action.label
      )
        action.prompt = source.prompt;
    }
    const hasMusicSet =
      c.rooms?.some((r) => r.id === "living") &&
      c.people?.some((v) => v.id === "haruka");
    if (hasMusicSet) addSummerMusic(p);
    // User-authored branches form one graph. Only seed it on a previously unscripted project.
    if (
      c.dialogues === undefined &&
      c.observations === undefined &&
      hasMusicSet
    ) {
      const fitsProject = (entry) =>
        c.rooms.some((r) => r.id === entry.roomId) &&
        c.people.some((v) => v.id === entry.personId);
      c.dialogues = structuredClone(
        summerContent.dialogues.filter(fitsProject),
      );
      c.observations = structuredClone(
        summerContent.observations.filter(fitsProject),
      );
      for (const item of [...c.dialogues, ...c.observations]) {
        for (const branch of [item, ...item.choices]) {
          for (const [who, value] of Object.entries(
            branch.requires?.affection || {},
          ))
            branch.requires.affection[who] = Math.min(value, c.affectionMax);
        }
      }
    }
    c.edition = 3;
  }
  if (
    c?.edition >= 3 &&
    !p.gameShell &&
    c.rooms.some((r) => r.id === "living") &&
    c.people.some((v) => v.id === "haruka")
  )
    p.gameShell = { language: "en", allowVietnamese: true, cover: titleCover };
  return validate(p);
}
