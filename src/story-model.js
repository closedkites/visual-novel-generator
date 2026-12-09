import { roomCatalog } from "./interiors.js";
import { validSceneResults } from "./scene-routes.js";
import { validateCameraFxOverride } from "./camera-fx-data.js";
import { validateCastPose } from "./part-shape-data.js";
const uuid = () => crypto.randomUUID();
const types = ["line", "choice", "explore", "scene", "end"];
export const nodeNames = {
  line: "Hội thoại",
  choice: "Lựa chọn",
  explore: "Điểm tương tác",
  scene: "Game scene",
  end: "Kết thúc",
};
export function storySceneOutcomeOptions(project, node, outcome) {
  return [
    [
      "",
      outcome === "success" ? "Đi tiếp như mặc định" : "Theo luật Game scene",
    ],
    ["return", "Quay lại bước hội thoại trước"],
    ...project.story.nodes
      .filter(({ id }) => id !== node.id)
      .map(({ id, title }) => ["node:" + id, "Màn truyện · " + title]),
    ...project.scenes
      .filter(({ id }) => id !== node.sceneId)
      .map(({ id, name }) => ["scene:" + id, "Game scene · " + name]),
  ];
}
export function storyNode(type, title, sceneId, next = "") {
  return {
    id: uuid(),
    type,
    title,
    text: "",
    speaker: "",
    left: "",
    right: "",
    background: "studio",
    room: "office-linen",
    shot: type === "explore" ? "door" : "wide",
    next,
    sceneId,
    endSceneId: sceneId,
    choices: [],
    spots: [],
  };
}
export function createStory(p, sample = false) {
  const first = p.scenes[0].id,
    last = p.scenes.at(-1).id;
  const art = {
    characters: [
      { id: "mai", name: "Mai", base: "mai", image: "" },
      { id: "minh", name: "Minh", base: "minh", image: "" },
    ],
    backgrounds: [
      { id: "studio", name: "Sảnh phòng tập", base: "studio", image: "" },
    ],
  };
  const intro = storyNode("line", sample ? "Chiếc chìa khóa" : "Mở đầu", first);
  const choice = storyNode("choice", "Trước giờ tập", first),
    detail = storyNode("line", "Lời nhắn của Minh", first),
    game = storyNode("scene", "Buổi tập đầu tiên", first),
    end = storyNode("end", "Sau buổi tập", first);
  Object.assign(intro, {
    text: sample
      ? "Cậu đến sớm thật. Mình vừa tìm thấy một chiếc chìa khóa trong phòng tập. Cậu có muốn vào xem không?"
      : "Câu chuyện bắt đầu từ đây.",
    speaker: "mai",
    left: "mai",
    next: sample ? choice.id : game.id,
  });
  Object.assign(choice, {
    text: "Bạn muốn làm gì trước khi bắt đầu?",
    right: "minh",
    left: "mai",
    choices: [
      { label: "Hỏi Minh về chiếc chìa khóa", to: detail.id },
      { label: "Bắt đầu buổi tập", to: game.id },
    ],
  });
  Object.assign(detail, {
    text: "Chìa của tủ đạo cụ đấy. Hôm qua mình quên cất. Tập xong, bọn mình mang trả nhé.",
    speaker: "minh",
    right: "minh",
    next: game.id,
  });
  Object.assign(game, {
    sceneId: first,
    endSceneId: sample ? first : last,
    next: end.id,
  });
  const explore = storyNode("explore", "Cửa phòng tập", first);
  Object.assign(explore, {
    text: "Chọn cửa để vào phòng tập.",
    spots: [
      {
        id: uuid(),
        label: "Vào phòng tập",
        anchor: [3.52, 1.21, 0],
        x: 51,
        y: 28,
        w: 24,
        h: 30,
        to: game.id,
      },
    ],
  });
  if (sample)
    choice.choices.push({ label: "Tìm cửa phòng tập", to: explore.id });
  Object.assign(end, {
    text: sample
      ? "Buổi tập kết thúc. Mai đặt chiếc chìa khóa lên bàn trực trước khi hai người rời phòng."
      : "Hết chương.",
    left: "mai",
  });
  return {
    ...art,
    entry: intro.id,
    nodes: sample
      ? [intro, choice, detail, explore, game, end]
      : [intro, game, end],
  };
}
export function prepareProject(p, sample = false) {
  p.projectId ??= uuid();
  if (!validId(p.projectId)) throw Error("Mã project không hợp lệ.");
  p.story ??= createStory(p, sample);
  validateStory(p.story, p.scenes, p.assets);
  for (const a of p.assets)
    if (
      a.kind === "vn-art" &&
      !p.story[a.artKind]?.some((v) => v.id === a.artId)
    )
      throw Error("Thiếu mục tranh cho " + a.name);
  p.version = 3;
  return p;
}
const str = (v) => typeof v === "string";
const validId = (v) => str(v) && v.length > 0 && v.length <= 160;
function records(a) {
  return (
    Array.isArray(a) &&
    a.every((x) => x && validId(x.id)) &&
    new Set(a.map((x) => x.id)).size === a.length
  );
}
export function validateStory(s, scenes, assets) {
  if (
    !s ||
    !records(s.nodes) ||
    !s.nodes.length ||
    !records(s.characters) ||
    !records(s.backgrounds)
  )
    throw Error("Kịch bản cần có danh sách màn và thư viện tranh hợp lệ.");
  for (const [kind, arr] of [
    ["character", s.characters],
    ["background", s.backgrounds],
  ])
    for (const a of arr) {
      if (
        kind === "character" &&
        a.model &&
        !assets.some(
          (v) => v.id === a.model && v.kind === "glb" && !v.interiorModel,
        )
      )
        throw Error("Thiếu mô hình GLB cho " + a.name);
      if (
        !str(a.name) ||
        !(kind === "character" ? ["mai", "minh"] : ["studio"]).includes(
          a.base,
        ) ||
        (a.preview &&
          !/^data:image\/(png|jpeg|webp);base64,/i.test(a.preview)) ||
        !str(a.image) ||
        (a.image && !/^data:image\/(png|jpeg|webp);base64,/i.test(a.image))
      )
        throw Error("Tranh không hợp lệ: " + a.id);
    }
  const has = (arr, id) => arr.some((v) => v.id === id),
    node = (id) => has(s.nodes, id);
  if (!node(s.entry)) throw Error("Thiếu màn mở đầu.");
  for (const n of s.nodes) {
    if (n.setId && !has(scenes, n.setId))
      throw Error("Thiếu bối cảnh 3D: " + n.title);
    n.room ??= "office-linen";
    n.shot ??= "wide";
    if (
      !roomCatalog.some((r) => r.id === n.room) ||
      !["wide", "medium", "door"].includes(n.shot)
    )
      throw Error("Phòng hoặc góc máy không hợp lệ: " + n.title);
    if (n.cast != null) {
      if (typeof n.cast !== "object" || Array.isArray(n.cast))
        throw Error("Danh sách vị trí nhân vật không hợp lệ: " + n.title);
      for (const side of ["left", "right", "center"]) {
        if (n.cast[side] != null) validateCastPose(n.cast[side], n.title);
      }
    }
    const setId = n.type === "scene" ? n.sceneId : n.setId;
    const linked = scenes.find(({ id }) => id === setId);
    validateCameraFxOverride(
      n,
      (id) => id.startsWith("person:")
        ? has(s.characters, id.slice("person:".length))
        : !!linked?.objects?.some((object) => object.id === id),
      n.title,
    );
    n.spots ??= [];
    n.choices ??= [];
    n.text ??= "";
    n.left ??= "";
    n.right ??= "";
    n.speaker ??= "";
    n.background ??= "";
    n.next ??= "";
    n.endSceneId ??= n.sceneId;
    if (
      !records(n.spots) ||
      !n.spots.every(
        (v) =>
          str(v.label) &&
          (!v.anchor ||
            (Array.isArray(v.anchor) &&
              v.anchor.length === 3 &&
              v.anchor.every(Number.isFinite))) &&
          [v.x, v.y, v.w, v.h].every(
            (n) => Number.isFinite(n) && n >= 0 && n <= 100,
          ) &&
          v.w > 0 &&
          v.h > 0 &&
          v.x + v.w <= 100.01 &&
          v.y + v.h <= 100.01 &&
          (v.to === "" || node(v.to)),
      ) ||
      (n.type === "explore" && !n.spots.length)
    )
      throw Error("Điểm tương tác không hợp lệ: " + n.title);
    if (!Array.isArray(n.choices))
      throw Error("Danh sách lựa chọn không hợp lệ.");
    if (
      !types.includes(n.type) ||
      !str(n.title) ||
      !str(n.text) ||
      ![n.left, n.right, n.speaker].every(
        (id) => id === "" || has(s.characters, id),
      ) ||
      !(n.background === "" || has(s.backgrounds, n.background))
    )
      throw Error("Dữ liệu màn không hợp lệ: " + n.id);
    if (
      n.type === "scene" &&
      (!has(scenes, n.sceneId) || !has(scenes, n.endSceneId))
    )
      throw Error("Game scene chưa tồn tại trong project: " + n.title);
    if (
      n.type === "scene" &&
      scenes.findIndex((v) => v.id === n.endSceneId) <
        scenes.findIndex((v) => v.id === n.sceneId)
    )
      throw Error("Scene cuối đứng trước scene bắt đầu: " + n.title);
    if (["scene", "line"].includes(n.type) && n.next !== "" && !node(n.next))
      throw Error("Đích đến chưa tồn tại: " + n.title);
    if (
      n.type === "scene" &&
      !validSceneResults(n.sceneResult, {
        node: (id) => id !== n.id && node(id),
        scene: (id) => id !== n.sceneId && has(scenes, id),
      })
    )
      throw Error("Đích sau khi thắng hoặc thua chưa hợp lệ: " + n.title);
    if (
      n.type === "choice" &&
      (!Array.isArray(n.choices) ||
        !n.choices.length ||
        !n.choices.every(
          (c) =>
            c && str(c.label) && c.label.trim() && (c.to === "" || node(c.to)),
        ))
    )
      throw Error("Kiểm tra nhãn hoặc đích đến của lựa chọn: " + n.title);
  }
  return s;
}
export function scriptFile(project) {
  const s = structuredClone(project.story);
  for (const a of [...s.characters, ...s.backgrounds]) {
    delete a.image;
    delete a.preview;
  }
  return {
    format: "visual-novel-script",
    version: 1,
    projectId: project.projectId,
    projectName: project.name,
    ...(project.summer ? { summer: structuredClone(project.summer) } : {}),
    ...(project.gameShell
      ? {
          gameShell: Object.fromEntries(
            Object.entries(project.gameShell).filter(
              ([key]) => key !== "cover",
            ),
          ),
        }
      : {}),
    ...(project.localization
      ? { localization: structuredClone(project.localization) }
      : {}),
    scenes: project.scenes.map(({ id, name }) => ({ id, name })),
    story: s,
  };
}
export function readScript(file, project) {
  if (
    file?.format !== "visual-novel-script" ||
    file.version !== 1 ||
    file.projectId !== project.projectId
  )
    throw Error("Hãy chọn tệp kịch bản được xuất từ project này.");
  const s = structuredClone(file.story);
  for (const k of ["characters", "backgrounds"]) {
    if (!Array.isArray(s?.[k])) throw Error("Kịch bản thiếu thư viện tranh.");
    for (const a of s[k]) {
      const old = project.story[k].find((v) => v.id === a.id);
      a.image = old?.image || "";
      if (old?.preview) a.preview = old.preview;
      if (old && k === "characters") {
        a.model ??= old.model;
        a.anim ??= old.anim;
      }
    }
    for (const old of project.story[k])
      if (!s[k].some((a) => a.id === old.id)) s[k].push(structuredClone(old));
  }
  for (const n of s.nodes || []) {
    const old = project.story.nodes.find((v) => v.id === n.id);
    if (!old) continue;
    for (const spot of n.spots || []) {
      const previous = old.spots.find((v) => v.id === spot.id);
      if (
        spot.anchor === undefined &&
        previous?.anchor &&
        spot.x === previous.x &&
        spot.y === previous.y
      )
        spot.anchor = [...previous.anchor];
    }
    for (const k of ["room", "shot", "cast", "setId"])
      if (n[k] === undefined && old[k] !== undefined)
        n[k] = structuredClone(old[k]);
    if (n.cameraFx === undefined && n.cameraFxOff === undefined) {
      if (old.cameraFx !== undefined) n.cameraFx = structuredClone(old.cameraFx);
      if (old.cameraFxOff !== undefined) n.cameraFxOff = old.cameraFxOff;
    }
  }
  return validateStory(s, project.scenes, project.assets);
}
