import { duplicate, remapSceneTemplateObjects } from "./composition.js";
import { instance, presets, stage } from "./model.js";
import { readData } from "./media.js";

export { remapSceneTemplateObjects };

export const sceneTemplates = [
  {
    id: "blank",
    glyph: "□",
    title: "Scene trống",
    description: "Một Game Scene cơ bản với luật tương tác mặc định.",
  },
  {
    id: "dialogue",
    glyph: "↪",
    title: "Hội thoại dẫn sang scene",
    description:
      "Lời thoại với lựa chọn, điều kiện thiện cảm hoặc nhiệm vụ, và nhánh sang scene khác.",
  },
  {
    id: "loops",
    glyph: "◉",
    title: "Năm vòng hoạt ảnh",
    description:
      "Năm chặng mở theo tiến độ. Mỗi chặng có clip, hình hoặc biểu tượng và nhịp tương tác riêng.",
  },
  {
    id: "ordered",
    glyph: "≋",
    title: "Xếp vật theo thứ tự",
    description: "Chọn các món theo trình tự đúng để hoàn thành mục tiêu.",
  },
  {
    id: "timed",
    glyph: "◷",
    title: "Quan sát và ghi nhớ",
    description: "Quan sát chi tiết trong thời gian ngắn rồi chọn câu trả lời.",
  },
  {
    id: "touch",
    glyph: "✋",
    title: "Chạm & tương tác nhân vật",
    description:
      "Chạm hoặc dùng tay kéo tóc, vạt áo, vùng da trên nhân vật. Mỗi vùng có hiệu ứng đàn hồi và có thể phát một animation.",
  },
];

export const TOUCH_EFFECTS = [
  ["poke", "Chạm nhẹ (nảy lên)"],
  ["grab", "Giữ và kéo bằng tay"],
];
export const TOUCH_SOFT_TYPES = [
  ["", "Không thêm đàn hồi"],
  ["skin", "Da / thịt"],
  ["cloth", "Vải / quần áo"],
  ["hair", "Tóc"],
];

// Zones are stored as fractions of the actor's rest bounds (x: left→right,
// y: feet→head, z: back→front) so the template fits any humanoid asset.
export function defaultTouchZones(clips = []) {
  const clip = (index) => clips.length ? clips[index % clips.length] : "";
  return [
    { id: "hair", label: "Tóc", icon: "〰", effect: "grab", soft: "hair", space: "bounds", center: [0.5, 0.92, 0.42], size: [0.62, 0.18, 0.95], colorFrom: [0.5, 1, 0.5], clip: clip(1), text: "Tóc đung đưa theo tay bạn." },
    { id: "hem", label: "Vạt áo", icon: "◠", effect: "grab", soft: "cloth", space: "bounds", center: [0.5, 0.5, 0.6], size: [0.75, 0.16, 0.9], colorFrom: [0.5, 0.5, 1], clip: clip(2), text: "Vạt áo bị kéo rồi bật về chỗ cũ." },
    { id: "shoulder", label: "Vai", icon: "◉", effect: "poke", soft: "skin", space: "bounds", center: [0.5, 0.78, 0.55], size: [0.9, 0.12, 0.9], clip: clip(3), text: "Nhân vật quay lại nhìn bạn." },
  ];
}

const byId = (items, id) => items?.find((item) => item.id === id);
const id = () => crypto.randomUUID();

function templateScene(name, sourceScene) {
  const scene = sourceScene ? duplicate(sourceScene, name) : stage(name);
  Object.assign(scene, { name, auto: false, rate: 0, heatRate: 0, heat: 0 });
  delete scene.taskSteps;
  delete scene.interaction;
  scene.dialogue = [];
  return scene;
}

function orderedInteraction() {
  return {
    type: "ordered",
    prompt:
      "Chuẩn bị chuyến đi theo thứ tự: xem đường, gói bữa trưa, lấy nước rồi cất món dễ vỡ.",
    items: [
      { id: "camera", label: "Máy ảnh", icon: "◎" },
      { id: "bottle", label: "Bình nước", icon: "♒" },
      { id: "map", label: "Bản đồ", icon: "◇" },
      { id: "lunch", label: "Hộp cơm", icon: "▣" },
    ],
    order: ["map", "lunch", "bottle", "camera"],
    wrongText: "Món này chưa tới lượt. Hãy đọc lại thứ tự cần chuẩn bị.",
    successText: "Mọi thứ đã sẵn sàng. Bạn có thể lên đường.",
    questId: "outing-packed",
  };
}

function animatedActor(scene, project, addedAssets) {
  const staged = scene.objects.find(
    (object) => byId(project.assets, object.asset)?.clips?.length,
  );
  if (staged) return staged;
  const animated = project.assets.filter((asset) => asset.clips?.length);
  const preferred = animated.reduce(
    (best, asset) =>
      !best || asset.clips.length > best.clips.length ? asset : best,
    null,
  );
  const asset = preferred ?? {
    ...structuredClone(presets[1]),
    id: id(),
    name: "Võ sĩ mẫu",
  };
  if (!preferred) addedAssets.push(asset);
  const actor = instance(
    asset,
    scene.interiorTemplate ? [-1.25, 0.04, 0.9] : [0, 0.76, 0],
    -15,
  );
  scene.objects.push(actor);
  return actor;
}

const rounds = [
  ["Vào nhịp", "Phát hoạt ảnh đầu tiên để bắt đầu.", 2.5],
  ["Đổi thế", "Chọn vòng hai và để động tác chạy hết nhịp.", 3],
  ["Giữ nhịp", "Quan sát nhân vật giữ bước trong vòng này.", 3],
  ["Tăng tốc", "Phát vòng bốn. Có thể nghỉ nếu thanh nhiệt lên cao.", 3.5],
  ["Kết bài", "Để vòng cuối chạy đủ thời gian để khép bài tập.", 4],
];

export function createSceneTemplate(kind, project, { sourceScene } = {}) {
  if (!byId(sceneTemplates, kind))
    throw Error("Không tìm thấy mẫu Game Scene.");
  const assets = [];
  const scene = templateScene(
    {
      blank: "Game scene mới",
      dialogue: "Lời mời trước chuyến đi",
      loops: "Năm nhịp luyện tập",
      ordered: "Xếp đồ cho chuyến đi",
      timed: "Chi tiết trên chiếc khay",
      touch: "Chạm để tương tác",
    }[kind],
    sourceScene,
  );
  const scenes = [scene];
  if (kind !== "blank") scene.ui = [];
  if (kind === "dialogue") {
    const companion = templateScene("Xếp đồ cho chuyến đi", sourceScene);
    companion.ui = [];
    companion.interaction = orderedInteraction();
    const reminder = templateScene("Hẹn chuyến đi hôm khác", sourceScene);
    reminder.ui = [];
    reminder.interaction = {
      type: "dialogue",
      speaker: "Người hướng dẫn",
      prompt:
        "Hôm khác cũng được. Bạn muốn ghi lại lời nhắc hay dừng cuộc trò chuyện ở đây?",
      choices: [
        {
          id: "save-reminder",
          label: "Ghi lời nhắc rồi quay lại lời mời",
          text: "Người hướng dẫn ghi lời hẹn vào sổ và đưa lại tờ mời cho bạn.",
          nextSceneId: scene.id,
          rewards: { quests: ["outing-reminder"] },
        },
        {
          id: "say-goodbye",
          label: "Chào rồi kết thúc cuộc trò chuyện",
          text: "Hai người chào nhau. Bạn có thể quyết định vào lần gặp sau.",
        },
      ],
    };
    scenes.push(companion, reminder);
    scene.interaction = {
      type: "dialogue",
      speaker: "Người hướng dẫn",
      prompt:
        "Bọn mình sắp ra ngoài. Bạn muốn chuẩn bị đồ cùng tôi hay hẹn dịp khác?",
      choices: [
        {
          id: "get-ready",
          label: "Chuẩn bị đồ rồi lên đường",
          text: "Người hướng dẫn đặt túi xuống bàn và nhường chỗ cho bạn.",
          nextSceneId: companion.id,
          rewards: { quests: ["invitation-accepted"] },
        },
        {
          id: "later",
          label: "Hẹn dịp khác",
          text: "Người hướng dẫn gật đầu và ghi lại lời hẹn.",
          nextSceneId: reminder.id,
        },
        {
          id: "show-packed",
          label: "Báo đã chuẩn bị đủ đồ",
          text: "Người hướng dẫn xem danh sách và xác nhận bạn đã mang đủ.",
          requires: { quests: ["outing-packed"] },
        },
        {
          id: "confirm-reminder",
          label: "Xác nhận đã ghi lời hẹn",
          text: "Bạn cất tờ mời vào túi. Người hướng dẫn chúc bạn có một buổi chiều vui vẻ.",
          requires: { quests: ["outing-reminder"] },
        },
      ],
    };
  } else if (kind === "loops") {
    const actor = animatedActor(scene, project, assets);
    const clips = byId([...project.assets, ...assets], actor.asset).clips;
    Object.assign(scene, { heatRate: 11, limit: 68, cool: 13 });
    scene.interaction = {
      type: "loops",
      prompt:
        "Chọn vòng đang mở để phát hoạt ảnh. Để clip chạy đủ thời gian thì vòng tiếp theo sẽ mở.",
      actorId: actor.id,
      rounds: rounds.map(([label, prompt, goal], index) => ({
        id: "round-" + (index + 1),
        label,
        prompt,
        goal,
        clip: clips[index % clips.length],
      })),
      successText: "Bạn đã hoàn thành cả năm vòng.",
    };
  } else if (kind === "touch") {
    const actor = animatedActor(scene, project, assets);
    const clips = byId([...project.assets, ...assets], actor.asset).clips || [];
    scene.interaction = {
      type: "touch",
      prompt:
        "Dùng tay tương tác với nhân vật: kéo tóc, kéo vạt áo và chạm vào vai.",
      actorId: actor.id,
      zones: defaultTouchZones(clips),
      successText: "Nhân vật đã phản ứng với mọi vùng chạm.",
    };
  } else if (kind === "ordered") {
    scene.interaction = orderedInteraction();
  } else if (kind === "timed") {
    scene.interaction = {
      type: "timed",
      clue: "Trên khay có một chiếc kẹp xanh, một con tem cá vàng và một tấm vé xe màu đỏ.",
      prompt: "Vật nào có màu đỏ?",
      choices: [
        { id: "clip", label: "Chiếc kẹp" },
        { id: "stamp", label: "Con tem" },
        { id: "ticket", label: "Tấm vé xe" },
      ],
      answer: "ticket",
      durationSeconds: 7,
      wrongText: "Chưa đúng. Bạn có thể quan sát lại chiếc khay.",
      successText: "Đúng rồi. Tấm vé xe có màu đỏ.",
    };
  }
  const draft = {
    ...project,
    assets: [...project.assets, ...assets],
    scenes: [...project.scenes, ...scenes],
  };
  for (const created of scenes) validateSceneTemplate(created, draft);
  return { scene, scenes, assets };
}

const textOk = (value) => typeof value === "string" && value.trim().length > 0;
const optionalText = (value) =>
  value === undefined || typeof value === "string";
const integer = (value, min, max) =>
  Number.isInteger(value) && value >= min && value <= max;
const object = (value) =>
  value != null && typeof value === "object" && !Array.isArray(value);
const unique = (items) => new Set(items).size === items.length;
const words = (items) =>
  Array.isArray(items) && items.every(textOk) && unique(items);
const records = (items, min) =>
  Array.isArray(items) &&
  items.length >= min &&
  items.every((item) => object(item) && textOk(item.id)) &&
  unique(items.map(({ id }) => id));

export function sceneTemplateUsesScene(scene, sceneId) {
  return (
    scene.interaction?.type === "dialogue" &&
    scene.interaction.choices.some(({ nextSceneId }) => nextSceneId === sceneId)
  );
}

export function sceneTemplateUsesObject(scene, objectId) {
  const interaction = scene.interaction;
  if (interaction?.type === "touch") return interaction.actorId === objectId;
  return (
    interaction?.type === "loops" &&
    (interaction.actorId === objectId ||
      interaction.rounds.some(({ actorId }) => actorId === objectId))
  );
}

export function sceneTemplateUsesMedia(scene, mediaId) {
  const interaction = scene.interaction;
  return Boolean(
    interaction?.rounds?.some(({ imageId }) => imageId === mediaId) ||
    interaction?.items?.some(({ imageId }) => imageId === mediaId) ||
    interaction?.zones?.some(({ imageId }) => imageId === mediaId),
  );
}

export function validateSceneTemplate(scene, project) {
  const data = scene.interaction;
  if (data === undefined) return scene;
  const need = (condition, message) => {
    if (!condition)
      throw Error("Mẫu Game Scene · " + scene.name + " · " + message);
  };
  const knownPeople = new Set(
    [
      ...(project.summer?.people ?? []),
      ...(project.story?.characters ?? []),
    ].map(({ id }) => id),
  );
  const maximum = project.summer?.affectionMax ?? 100;
  const conditions = (value, min) =>
    value === undefined ||
    (object(value) &&
      (value.quests === undefined || words(value.quests)) &&
      (value.affection === undefined ||
        (object(value.affection) &&
          Object.entries(value.affection).every(
            ([key, amount]) =>
              knownPeople.has(key) && integer(amount, min, maximum),
          ))));
  const image = (imageId) =>
    imageId === undefined ||
    imageId === "" ||
    (textOk(imageId) && byId(project.media, imageId)?.kind === "image");
  need(
    object(data) &&
      textOk(data.prompt) &&
      optionalText(data.successText) &&
      optionalText(data.wrongText) &&
      optionalText(data.questId),
    "Thiếu lời dẫn hoặc thông tin hoàn thành.",
  );

  if (data.type === "dialogue") {
    need(
      optionalText(data.speaker) && records(data.choices, 1),
      "Hội thoại cần ít nhất một lựa chọn có mã riêng.",
    );
    for (const choice of data.choices) {
      need(
        textOk(choice.label) &&
          optionalText(choice.text) &&
          (choice.nextSceneId === undefined ||
            choice.nextSceneId === "" ||
            (choice.nextSceneId !== scene.id &&
              byId(project.scenes, choice.nextSceneId))) &&
          conditions(choice.requires, 0) &&
          conditions(choice.rewards, -maximum),
        "Lựa chọn " +
          choice.id +
          " thiếu tên, scene đích hoặc điều kiện hợp lệ.",
      );
    }
  } else if (data.type === "loops") {
    need(
      byId(scene.objects, data.actorId) &&
        records(data.rounds, 5) &&
        data.rounds.length === 5,
      "Cần một nhân vật mặc định và năm vòng có mã riêng.",
    );
    for (const round of data.rounds) {
      const actor = byId(scene.objects, round.actorId || data.actorId);
      const asset = actor && byId(project.assets, actor.asset);
      need(
        asset?.clips?.includes(round.clip) &&
          textOk(round.label) &&
          textOk(round.prompt) &&
          optionalText(round.buttonLabel) &&
          Number.isFinite(round.goal) &&
          round.goal >= 0.25 &&
          round.goal <= 99 &&
          optionalText(round.icon) &&
          image(round.imageId),
        "Vòng " + round.id + " thiếu clip, hình hoặc thời lượng hợp lệ.",
      );
    }
  } else if (data.type === "ordered") {
    need(
      records(data.items, 2) &&
        data.items.every(
          (item) =>
            textOk(item.label) &&
            optionalText(item.icon) &&
            image(item.imageId),
        ) &&
        words(data.order) &&
        data.order.length === data.items.length &&
        data.order.every((key) => byId(data.items, key)),
      "Cần ít nhất hai vật và thứ tự chứa mỗi vật đúng một lần.",
    );
  } else if (data.type === "timed") {
    need(
      textOk(data.clue) &&
        integer(data.durationSeconds, 1, 120) &&
        records(data.choices, 2) &&
        data.choices.every(({ label }) => textOk(label)) &&
        byId(data.choices, data.answer),
      "Cần nội dung quan sát, thời gian từ 1 đến 120 giây và một đáp án đúng.",
    );
  } else if (data.type === "touch") {
    const actor = byId(scene.objects, data.actorId);
    const asset = actor && byId(project.assets, actor.asset);
    need(
      asset && records(data.zones, 1),
      "Cần một nhân vật và ít nhất một vùng chạm có mã riêng.",
    );
    const fraction = (value, min) =>
      Array.isArray(value) &&
      value.length === 3 &&
      value.every((n) => Number.isFinite(n) && n >= min && n <= 2);
    for (const zone of data.zones) {
      need(
        textOk(zone.label) &&
          ["poke", "grab"].includes(zone.effect) &&
          (zone.soft === undefined ||
            zone.soft === "" ||
            ["skin", "cloth", "hair"].includes(zone.soft)) &&
          (zone.regionId
            ? textOk(zone.regionId)
            : fraction(zone.center, -1) && fraction(zone.size, 0.001)) &&
          (zone.clip === undefined ||
            zone.clip === "" ||
            asset?.clips?.includes(zone.clip)) &&
          (zone.goal === undefined || integer(zone.goal, 1, 20)) &&
          optionalText(zone.text) &&
          optionalText(zone.icon) &&
          image(zone.imageId),
        "Vùng chạm " + zone.id + " thiếu tên, vị trí, hiệu ứng hoặc clip hợp lệ.",
      );
    }
  } else {
    need(false, "Loại mẫu không được hỗ trợ.");
  }
  return scene;
}

function element(tag, text, parent, className) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (className) node.className = className;
  parent?.append(node);
  return node;
}

function button(text, onClick, parent, className = "outline") {
  const control = element("button", text, parent, className);
  control.type = "button";
  control.addEventListener("click", onClick);
  return control;
}

export function pickSceneTemplate(project, { modal, onSelect, sourceScene }) {
  modal("Chọn mẫu Game Scene", '<div id="sceneTemplatePicker"></div>');
  const root = document.getElementById("sceneTemplatePicker");
  const dialog = root.closest("dialog");
  let retain;
  if (sourceScene) {
    const field = element("label", null, root, "scene-template-retain");
    retain = element("input", null, field);
    retain.type = "checkbox";
    retain.checked = true;
    field.append("Giữ bối cảnh 3D và góc máy hiện tại");
  }
  const grid = element("div", null, root, "scene-template-grid");
  const feedback = element("p", "", root, "scene-template-error");
  feedback.setAttribute("role", "alert");
  feedback.hidden = true;
  for (const template of sceneTemplates) {
    const card = button(
      null,
      () => {
        try {
          const bundle = createSceneTemplate(template.id, project, {
            sourceScene: !retain || retain.checked ? sourceScene : undefined,
          });
          dialog?.close();
          onSelect(bundle);
        } catch (error) {
          if (dialog && !dialog.open) dialog.showModal();
          feedback.hidden = false;
          feedback.textContent = error.message;
        }
      },
      grid,
      "scene-template-card",
    );
    card.dataset.sceneTemplate = template.id;
    const glyph = element("span", template.glyph, card, "scene-template-glyph");
    glyph.setAttribute("aria-hidden", "true");
    element("strong", template.title, card);
    element("span", template.description, card, "scene-template-description");
  }
  grid.querySelector("button")?.focus();
}

function field(
  parent,
  title,
  { tag = "input", value = "", min, max, step = 1, options, onChange },
) {
  const wrapper = element("label", title, parent, "vnField");
  const input = element(tag, null, wrapper);
  input.setAttribute("aria-label", title);
  if (tag === "select") {
    for (const [id, label] of options) input.add(new Option(label, id));
  } else if (tag === "textarea") {
    input.rows = 2;
  } else if (min !== undefined) {
    input.type = "number";
    input.min = min;
    input.max = max;
    input.step = step;
  }
  input.value = value;
  input.addEventListener(tag === "select" ? "change" : "input", () => {
    onChange(input.type === "number" ? input.valueAsNumber : input.value);
  });
  return input;
}

function setOptional(options, key, value) {
  if (value === "" || value === undefined) delete options[key];
  else options[key] = value;
}

export function editSceneTemplate(project, scene, { modal, onApplied, error }) {
  if (!scene.interaction) return false;
  const draft = structuredClone(scene.interaction);
  const objects = scene.objects.slice();
  const draftMedia = [...(project.media ?? [])];
  const originalMediaIds = new Set(draftMedia.map(({ id }) => id));
  const people = [
    ...new Map(
      [...(project.summer?.people ?? []), ...(project.story?.characters ?? [])]
        .filter(({ id }) => id !== project.summer?.playerId)
        .map((person) => [person.id, person]),
    ).values(),
  ];
  const maxAffection = project.summer?.affectionMax ?? 100;
  const template = byId(sceneTemplates, draft.type);
  const panelState = new Map();
  let pendingImages = 0;
  modal(
    template ? "Chỉnh mẫu · " + template.title : "Chỉnh mẫu Game Scene",
    '<div id="sceneTemplateEditor"></div><p id="sceneTemplateError" class="scene-template-error" role="alert" hidden></p><div class="dialogActions"><button id="sceneTemplateCancel" type="button" class="outline">Hủy</button><button id="sceneTemplateSave" type="button" class="accent">Lưu mẫu scene</button></div>',
  );
  const root = document.getElementById("sceneTemplateEditor");
  const alert = document.getElementById("sceneTemplateError");
  const save = document.getElementById("sceneTemplateSave");
  const dialog = root.closest("dialog");
  const clips = (actorId) =>
    byId(project.assets, byId(objects, actorId)?.asset)?.clips ?? [];
  const setText = (
    parent,
    title,
    row,
    key,
    { multiline = false, optional = false } = {},
  ) =>
    field(parent, title, {
      tag: multiline ? "textarea" : "input",
      value: row[key] ?? "",
      onChange: (value) =>
        optional ? setOptional(row, key, value) : (row[key] = value),
    });
  const select = (parent, title, value, options, onChange) =>
    field(parent, title, { tag: "select", value, options, onChange });
  const number = (parent, title, value, min, max, onChange, step) =>
    field(parent, title, { value, min, max, onChange, step });

  function inform(message) {
    alert.hidden = !message;
    alert.textContent = message;
  }

  function subsection(title, key, openByDefault = false) {
    const detail = element("details", null, root, "scene-template-subsection");
    detail.open = panelState.get(key) ?? openByDefault;
    detail.addEventListener("toggle", () => panelState.set(key, detail.open));
    element("summary", title, detail);
    return element("div", null, detail, "scene-template-fields");
  }

  function editImage(parent, row) {
    const images = draftMedia
      .filter(({ kind }) => kind === "image")
      .map(({ id, name }) => [id, name]);
    select(
      parent,
      "Hình minh họa PNG",
      row.imageId ?? "",
      [["", "Không dùng hình"], ...images],
      (value) => {
        setOptional(row, "imageId", value);
        draw();
      },
    );
    if (row.imageId) {
      const image = element("img", null, parent, "scene-template-image");
      image.alt = "";
      image.src = byId(draftMedia, row.imageId)?.data ?? "";
    }
    const label = element("label", "Nhập ảnh PNG", parent, "vnField");
    const input = element("input", null, label);
    input.type = "file";
    input.accept = "image/png,.png";
    input.setAttribute("aria-label", "Nhập ảnh PNG");
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      pendingImages++;
      input.disabled = true;
      save.disabled = true;
      try {
        if (!/\.png$/i.test(file.name)) throw Error("Hãy chọn ảnh PNG.");
        const data = (await readData(file)).replace(
          /^data:[^;]*;/,
          "data:image/png;",
        );
        const image = new Image();
        image.src = data;
        await image.decode();
        if (!dialog?.open) return;
        let media = draftMedia.find(
          (candidate) => candidate.kind === "image" && candidate.data === data,
        );
        if (!media) {
          media = { id: id(), kind: "image", name: file.name, data };
          draftMedia.push(media);
        }
        row.imageId = media.id;
        inform("");
        draw();
      } catch (cause) {
        if (dialog?.open) inform(cause.message);
      } finally {
        pendingImages--;
        input.disabled = false;
        save.disabled = pendingImages > 0;
      }
    };
  }

  function gates(host, choice, side, min) {
    const current = (choice[side] ??= {});
    const requirement = side === "requires";
    const wrapper = element("fieldset", null, host, "scene-template-gates");
    element(
      "legend",
      requirement ? "Điều kiện hiện lựa chọn" : "Phần thưởng sau khi chọn",
      wrapper,
    );
    field(wrapper, requirement ? "Mã nhiệm vụ cần có" : "Mã nhiệm vụ mở khóa", {
      value: current.quests?.join(", ") ?? "",
      onChange: (text) => {
        const values = [
          ...new Set(
            text
              .split(",")
              .map((entry) => entry.trim())
              .filter(Boolean),
          ),
        ];
        setOptional(current, "quests", values.length ? values : undefined);
      },
    });
    for (const person of people) {
      number(
        wrapper,
        (requirement ? "Thiện cảm tối thiểu với " : "Thay đổi thiện cảm với ") +
          person.name,
        current.affection?.[person.id] ?? "",
        min,
        maxAffection,
        (value) => {
          if (Number.isFinite(value)) {
            current.affection = { ...current.affection, [person.id]: value };
          } else if (current.affection) {
            delete current.affection[person.id];
          }
        },
      );
    }
  }

  function drawDialogue() {
    setText(root, "Tên người nói", draft, "speaker", { optional: true });
    const destinations = [
      ["", "Kết thúc tại đây"],
      ...project.scenes
        .filter(({ id }) => id !== scene.id)
        .map(({ id, name }, index) => [id, index + 1 + ". " + name]),
    ];
    draft.choices.forEach((choice, index) => {
      const host = subsection(
        "Lựa chọn " + (index + 1),
        choice.id,
        index === 0,
      );
      setText(host, "Nhãn lựa chọn", choice, "label");
      setText(host, "Kết quả sau khi chọn", choice, "text", {
        multiline: true,
        optional: true,
      });
      select(
        host,
        "Dẫn đến scene",
        choice.nextSceneId ?? "",
        destinations,
        (value) => setOptional(choice, "nextSceneId", value),
      );
      gates(host, choice, "requires", 0);
      gates(host, choice, "rewards", -maxAffection);
      if (draft.choices.length > 1)
        button(
          "Bỏ lựa chọn",
          () => {
            draft.choices.splice(index, 1);
            draw();
          },
          host,
        );
    });
    button(
      "Thêm lựa chọn",
      () => {
        const choice = { id: id(), label: "Lựa chọn mới" };
        draft.choices.push(choice);
        panelState.set(choice.id, true);
        draw();
      },
      root,
    );
  }

  function updateRoundClip(round) {
    const possible = clips(round.actorId || draft.actorId);
    if (!possible.includes(round.clip)) round.clip = possible[0] ?? "";
  }

  function setMainActor(actorId) {
    draft.actorId = actorId;
    for (const round of draft.rounds) updateRoundClip(round);
    draw();
  }

  function drawLoops() {
    const actors = objects
      .filter(({ id }) => clips(id).length)
      .map(({ id, name }) => [id, name]);
    select(root, "Nhân vật mặc định", draft.actorId, actors, setMainActor);
    const assets = project.assets
      .filter(({ clips }) => clips.length)
      .map(({ id, name }) => [id, name]);
    if (assets.length) {
      select(
        root,
        "Thêm nhân vật từ thư viện clip / GLB",
        "",
        [["", "Chọn asset để đặt vào scene"], ...assets],
        (key) => {
          if (!key) return;
          const asset = byId(project.assets, key);
          const actor = instance(
            asset,
            scene.interiorTemplate ? [-1.28, 0.04, 0.85] : [0, 0.76, 0],
            -15,
          );
          objects.push(actor);
          setMainActor(actor.id);
        },
      );
    }
    draft.rounds.forEach((round, index) => {
      const host = subsection("Vòng " + (index + 1), round.id, index === 0);
      setText(host, "Tên vòng", round, "label");
      setText(host, "Lời dẫn của vòng", round, "prompt", { multiline: true });
      const badge = setText(
        host,
        "Chữ ngắn trong vòng (thay cho số)",
        round,
        "buttonLabel",
        { optional: true },
      );
      badge.maxLength = 12;
      number(
        host,
        "Số giây hoạt ảnh để mở vòng tiếp theo",
        round.goal,
        0.25,
        99,
        (value) => {
          round.goal = value;
        },
        "any",
      );
      select(
        host,
        "Nhân vật của vòng",
        round.actorId ?? "",
        [["", "Dùng nhân vật mặc định"], ...actors],
        (value) => {
          setOptional(round, "actorId", value);
          updateRoundClip(round);
          draw();
        },
      );
      select(
        host,
        "Clip hoạt ảnh lặp",
        round.clip,
        clips(round.actorId || draft.actorId).map((clip) => [clip, clip]),
        (value) => {
          round.clip = value;
        },
      );
      setText(host, "Biểu tượng", round, "icon", { optional: true });
      editImage(host, round);
    });
  }

  function drawOrdered() {
    draft.items.forEach((item, index) => {
      const host = subsection("Vật " + (index + 1), item.id, index === 0);
      setText(host, "Tên vật", item, "label");
      setText(host, "Biểu tượng", item, "icon", { optional: true });
      editImage(host, item);
      if (draft.items.length > 2)
        button(
          "Bỏ vật",
          () => {
            draft.items.splice(index, 1);
            draft.order = draft.order.filter((id) => id !== item.id);
            draw();
          },
          host,
        );
    });
    button(
      "Thêm vật",
      () => {
        const item = { id: id(), label: "Vật mới" };
        draft.items.push(item);
        draft.order.push(item.id);
        panelState.set(item.id, true);
        draw();
      },
      root,
    );
    const host = subsection("Thứ tự đúng", "correct-order", true);
    const order = element("ol", null, host, "scene-template-order");
    const move = (position, delta) => {
      const other = position + delta;
      [draft.order[position], draft.order[other]] = [
        draft.order[other],
        draft.order[position],
      ];
      draw();
    };
    draft.order.forEach((id, index) => {
      const item = element("li", null, order);
      element("span", byId(draft.items, id)?.label ?? "", item);
      const actions = element(
        "span",
        null,
        item,
        "scene-template-order-actions",
      );
      const up = button("↑", () => move(index, -1), actions);
      up.setAttribute("aria-label", "Đưa vật lên");
      up.disabled = index === 0;
      const down = button("↓", () => move(index, 1), actions);
      down.setAttribute("aria-label", "Đưa vật xuống");
      down.disabled = index === draft.order.length - 1;
    });
  }

  function drawTouch() {
    const actors = objects
      .filter((object) => byId(project.assets, object.asset)?.kind === "glb")
      .map(({ id, name }) => [id, name]);
    select(root, "Nhân vật được chạm", draft.actorId, actors, (actorId) => {
      draft.actorId = actorId;
      for (const zone of draft.zones)
        if (zone.clip && !clips(actorId).includes(zone.clip)) zone.clip = "";
      draw();
    });
    element(
      "p",
      "Vị trí vùng tính theo khung bao của nhân vật: X trái→phải, Y chân→đầu, Z sau→trước (0 đến 1). Vùng đàn hồi riêng của asset (Asset editor → Đàn hồi) cũng dùng được.",
      root,
      "meta",
    );
    const assetRegions =
      byId(project.assets, byId(objects, draft.actorId)?.asset)?.softBody?.regions ?? [];
    draft.zones.forEach((zone, index) => {
      const host = subsection("Vùng " + (index + 1) + " · " + zone.label, zone.id, index === 0);
      setText(host, "Tên vùng", zone, "label");
      select(host, "Cách tương tác", zone.effect, TOUCH_EFFECTS, (value) => {
        zone.effect = value;
      });
      if (assetRegions.length)
        select(
          host,
          "Dùng vùng đàn hồi của asset",
          zone.regionId ?? "",
          [["", "Không, tự đặt vị trí bên dưới"], ...assetRegions.map(({ id, name }) => [id, name])],
          (value) => {
            setOptional(zone, "regionId", value);
            draw();
          },
        );
      if (!zone.regionId) {
        select(host, "Hiệu ứng đàn hồi", zone.soft ?? "", TOUCH_SOFT_TYPES, (value) =>
          setOptional(zone, "soft", value),
        );
        const axes = ["X", "Y", "Z"];
        zone.center ??= [0.5, 0.5, 0.5];
        zone.size ??= [0.3, 0.2, 0.5];
        axes.forEach((axis, i) =>
          number(host, "Tâm " + axis, zone.center[i], -1, 2, (value) => {
            if (Number.isFinite(value)) zone.center[i] = value;
          }, 0.01),
        );
        axes.forEach((axis, i) =>
          number(host, "Cỡ " + axis, zone.size[i], 0.01, 2, (value) => {
            if (Number.isFinite(value)) zone.size[i] = value;
          }, 0.01),
        );
      }
      select(
        host,
        "Animation khi chạm",
        zone.clip ?? "",
        [["", "Không phát clip"], ...clips(draft.actorId).map((clip) => [clip, clip])],
        (value) => setOptional(zone, "clip", value),
      );
      number(host, "Số lần chạm để hoàn thành", zone.goal ?? 1, 1, 20, (value) => {
        if (Number.isInteger(value)) zone.goal = value;
      });
      setText(host, "Phản hồi khi chạm", zone, "text", { multiline: true, optional: true });
      setText(host, "Biểu tượng", zone, "icon", { optional: true });
      if (draft.zones.length > 1)
        button("Bỏ vùng", () => {
          draft.zones.splice(index, 1);
          draw();
        }, host);
    });
    button("Thêm vùng chạm", () => {
      const zone = {
        id: id(),
        label: "Vùng mới",
        effect: "poke",
        soft: "skin",
        space: "bounds",
        center: [0.5, 0.6, 0.6],
        size: [0.3, 0.15, 0.6],
      };
      draft.zones.push(zone);
      panelState.set(zone.id, true);
      draw();
    }, root);
  }

  function drawTimed() {
    setText(root, "Chi tiết cho người chơi quan sát", draft, "clue", {
      multiline: true,
    });
    number(
      root,
      "Thời gian quan sát (giây)",
      draft.durationSeconds,
      1,
      120,
      (value) => {
        draft.durationSeconds = value;
      },
    );
    const answer = select(
      root,
      "Đáp án đúng",
      draft.answer,
      draft.choices.map(({ id, label }) => [id, label]),
      (id) => {
        draft.answer = id;
      },
    );
    draft.choices.forEach((choice, index) => {
      const host = subsection("Đáp án " + (index + 1), choice.id, index === 0);
      field(host, "Nhãn đáp án", {
        value: choice.label,
        onChange: (label) => {
          choice.label = label;
          const option = [...answer.options].find(
            ({ value }) => value === choice.id,
          );
          if (option) option.textContent = label;
        },
      });
      if (draft.choices.length > 2)
        button(
          "Bỏ đáp án",
          () => {
            draft.choices.splice(index, 1);
            if (draft.answer === choice.id) draft.answer = draft.choices[0].id;
            draw();
          },
          host,
        );
    });
    button(
      "Thêm đáp án",
      () => {
        const choice = { id: id(), label: "Đáp án mới" };
        draft.choices.push(choice);
        panelState.set(choice.id, true);
        draw();
      },
      root,
    );
  }

  function draw() {
    root.replaceChildren();
    setText(
      root,
      draft.type === "timed" ? "Câu hỏi sau khi quan sát" : "Lời dẫn",
      draft,
      "prompt",
      { multiline: true },
    );
    if (draft.type === "dialogue") drawDialogue();
    else if (draft.type === "loops") drawLoops();
    else if (draft.type === "ordered") drawOrdered();
    else if (draft.type === "timed") drawTimed();
    else if (draft.type === "touch") drawTouch();
    if (draft.type !== "dialogue") {
      const host = subsection("Kết quả và nhiệm vụ", "outcome");
      setText(host, "Tin nhắn hoàn thành", draft, "successText", {
        multiline: true,
        optional: true,
      });
      if (draft.type !== "loops" && draft.type !== "touch")
        setText(host, "Tin nhắn khi chọn sai", draft, "wrongText", {
          multiline: true,
          optional: true,
        });
      setText(host, "Mã nhiệm vụ được cấp khi hoàn thành", draft, "questId", {
        optional: true,
      });
    }
  }
  root.addEventListener("input", () => inform(""));
  document.getElementById("sceneTemplateCancel").onclick = () =>
    dialog?.close();
  save.onclick = () => {
    if (pendingImages) return;
    const candidate = { ...scene, interaction: draft, objects };
    const media = draftMedia.filter(
      (item) =>
        originalMediaIds.has(item.id) ||
        sceneTemplateUsesMedia(candidate, item.id),
    );
    try {
      validateSceneTemplate(candidate, { ...project, media });
      Object.assign(scene, { interaction: draft, objects });
      project.media = media;
      dialog?.close();
      onApplied?.(scene);
    } catch (cause) {
      if (dialog?.open) inform(cause.message);
      else error?.(cause);
    }
  };
  draw();
  root.querySelector("textarea")?.focus();
  return true;
}
