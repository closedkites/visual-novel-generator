import { playerEnglish } from "./player-text-en.js";
import { summerEnglish } from "./localization-summer-en.js";

const english = new Map([...Object.entries(playerEnglish), ...summerEnglish]);
const vietnamese = new Map([...english].map(([vi, en]) => [en, vi]));

export function normalizeLocale(value, fallback = "en") {
  const code = String(value ?? "")
    .trim()
    .toLowerCase()
    .split(/[-_]/)[0];
  return code === "vi" || code === "en" ? code : fallback;
}

export function detectLocale(
  preference = "auto",
  languages = globalThis.navigator?.languages,
) {
  if (preference && preference !== "auto") return normalizeLocale(preference);
  for (const candidate of typeof languages === "string"
    ? [languages]
    : (languages ?? [])) {
    const code = normalizeLocale(candidate, "");
    if (code) return code;
  }
  return "en";
}

const dynamicEnglish = [
  [/^Tiếp tục · (.+)$/, "Continue · $1"],
  [/^Tầng (\d+)$/, "Floor $1"],
  [/^Trước cửa · Tầng (\d+)$/, "At the door · Floor $1"],
  [
    /^Trước cửa · (.+)$/,
    (_, room) => "At the door · " + playerText(room, "en"),
  ],
  [/^Sơ đồ tầng (\d+)$/, "Floor $1 plan"],
  [/^Nói chuyện với (.+)$/, "Talk to $1"],
  [/^Thân thiết với (.+)$/, "Affinity with $1"],
  [/^(.+?) · ([+−-]?\d+) thân thiết$/, "$1 · $2 affinity"],
  [/^Vắng nhà · (.+)$/, "Out of the house · $1"],
  [/^Sang sáng$/, "Continue to morning"],
  [/^Sang chiều$/, "Continue to afternoon"],
  [/^Sang tối$/, "Continue to evening"],
  [/^Sang đêm$/, "Continue to night"],
  [/^Sang (morning|afternoon|evening|night)$/i, "Continue to $1"],
  [/^Chơi · (.+)$/, (_, title) => "Play · " + playerText(title, "en")],
  [/^Mở vào (.+)$/, "Available in the $1"],
  [
    /^(.+?) đang ở nơi khác\. Hãy ghé lại khi có người mở cửa\.$/,
    "$1 is somewhere else. Come back when someone can open the door.",
  ],
  [/^(.+?) chưa có mặt ở đây\.$/, "$1 isn't here yet."],
  [/^(.+?) vẫn đang ở nhà\.$/, "$1 is still at home."],
  [
    /^Cần đạt tối đa điểm thân thiết với (.+)\.$/,
    "Reach maximum affinity with $1.",
  ],
  [
    /^Cần thân thiết với (.+) ở mức (\d+) để được mời vào\.$/,
    "Reach affinity level $2 with $1 to be invited in.",
  ],
  [
    /^Cần thân thiết với (.+) ở mức (\d+)\.$/,
    "Reach affinity level $2 with $1.",
  ],
  [
    /^Cần hoàn thành “(.+)”\.$/,
    (_, title) => "Complete “" + playerText(title, "en") + "” first.",
  ],
  [
    /^Bắt đầu từ ngày (\d+)\/(\d+)\.$/,
    (_, day, month) => {
      const date = new Date(Date.UTC(2000, Number(month) - 1, Number(day)));
      return (
        "Available from " +
        new Intl.DateTimeFormat("en", {
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        }).format(date) +
        "."
      );
    },
  ],
  [
    /^Hẹn vào (.+) lúc (.+)\.$/,
    (_, day, time) =>
      "Available " + weekdayInEnglish(day) + " at " + time + ".",
  ],
  [
    /^Đến (.+) để tham gia\.$/,
    (_, room) =>
      "Go to the " +
      playerText(room, "en").toLocaleLowerCase("en") +
      " to join.",
  ],
  [
    /^Đã hoàn thành “(.+)”\.$/,
    (_, title) => "Completed “" + playerText(title, "en") + "”.",
  ],
  [
    /^Đã mở khóa (.+)\.$/,
    (_, title) => "Unlocked " + playerText(title, "en") + ".",
  ],
  [
    /^Thất bại\. Đã lùi về (.+)\.$/,
    (_, title) => "Failed. Returned to " + playerText(title, "en") + ".",
  ],
  [
    /^Đã đến (.+)\.$/,
    (_, title) => "Arrived at " + playerText(title, "en") + ".",
  ],
  [
    /^(.+?) · (.+)$/,
    (_, prefix, suffix) =>
      playerText(prefix, "en") + " · " + playerText(suffix, "en"),
  ],
];

function weekdayInEnglish(value) {
  const day = [...english.keys()].find(
    (key) => key.toLocaleLowerCase("vi") === value,
  );
  return (
    (day && english.get(day)) ??
    value.replace(/^./, (letter) => letter.toUpperCase())
  );
}

export function playerText(value, locale = "vi", params) {
  if (typeof value !== "string" || !value) return value;
  let result = value;
  const lang = normalizeLocale(locale, "vi");
  const exact = (lang === "en" ? english : vietnamese).get(value);
  if (exact !== undefined) result = exact;
  else if (lang === "en") {
    const pattern = dynamicEnglish.find(([expression]) =>
      expression.test(value),
    );
    if (pattern) result = value.replace(...pattern);
  }
  return params
    ? result.replace(/\{([a-zA-Z]\w*)\}/g, (token, name) =>
        Object.hasOwn(params, name) ? String(params[name]) : token,
      )
    : result;
}

const labelNames = {
  name: "Tên",
  title: "Tên",
  label: "Nhãn",
  text: "Nội dung",
  description: "Mô tả",
  intro: "Mở đầu",
  prompt: "Lời dẫn",
  dialogue: "Lời thoại",
  role: "Vai trò",
  speaker: "Người nói",
  option: "Phương án",
  clue: "Nội dung quan sát",
  successText: "Kết quả hoàn thành",
  wrongText: "Kết quả khi chọn sai",
  buttonLabel: "Nhãn nút",
};

function projectText(project, emit) {
  const key = (base, segment) =>
    base + "/" + encodeURIComponent(String(segment));
  const named = (object, fallback) =>
    object.title || object.name || object.label || object.prompt || fallback;
  function field(
    owner,
    prop,
    path,
    group,
    context,
    label = labelNames[prop] || labelNames.option,
  ) {
    if (typeof owner[prop] !== "string" || !owner[prop].trim()) return;
    emit({
      owner,
      prop,
      key: key(path, prop),
      group,
      label: context + " · " + label,
    });
  }
  function fields(owner, props, path, group, context) {
    if (!owner) return;
    for (const prop of props) field(owner, prop, path, group, context);
  }
  function list(records, path, visit) {
    records?.forEach((record, index) =>
      visit(record, key(path, record.id ?? index), index),
    );
  }
  const projectGroup = "Project";
  fields(project, ["name", "description"], "project", projectGroup, "Project");
  const story = project.story;
  if (story) {
    const group = "Màn truyện";
    for (const type of ["characters", "backgrounds"]) {
      list(story[type], "story/" + type, (record, path) =>
        fields(record, ["name"], path, group, named(record, type)),
      );
    }
    list(story.nodes, "story/nodes", (node, path) => {
      const label = named(node, node.id);
      fields(node, ["title", "text"], path, group, label);
      for (const type of ["choices", "spots"]) {
        list(node[type], path + "/" + type, (choice, choicePath, index) =>
          fields(
            choice,
            ["label", "text"],
            choicePath,
            group,
            label + " · " + (index + 1),
          ),
        );
      }
    });
  }
  list(project.scenes, "scenes", (scene, path) => {
    const group = "Game scenes",
      label = named(scene, scene.id);
    fields(scene, ["name", "description"], path, group, label);
    list(scene.dialogue, path + "/dialogue", (line, linePath, index) =>
      fields(
        line,
        ["speaker", "text"],
        linePath,
        group,
        label + " · " + (index + 1),
      ),
    );
    list(scene.ui, path + "/ui", (widget, widgetPath) =>
      fields(widget, ["label", "text", "title"], widgetPath, group, label),
    );
    list(scene.taskSteps, path + "/tasks", (step, stepPath, index) => {
      const task = label + " · " + (index + 1);
      fields(step, ["prompt", "text"], stepPath, group, task);
      step.options?.forEach((_, i) =>
        field(
          step.options,
          i,
          stepPath + "/options",
          group,
          task,
          labelNames.option + " " + (i + 1),
        ),
      );
    });
    if (scene.interaction) {
      const interaction = scene.interaction;
      const interactionPath = path + "/interaction";
      fields(
        interaction,
        ["prompt", "speaker", "clue", "successText", "wrongText"],
        interactionPath,
        group,
        label,
      );
      for (const type of ["choices", "items", "rounds"]) {
        list(
          interaction[type],
          interactionPath + "/" + type,
          (item, itemPath, index) =>
            fields(
              item,
              ["label", "prompt", "text", "buttonLabel"],
              itemPath,
              group,
              label + " · " + (index + 1),
            ),
        );
      }
    }
  });
  const summer = project.summer;
  if (!summer) return;
  const group = "Kỳ nghỉ hè";
  fields(summer, ["title", "intro"], "summer", group, "Kỳ nghỉ hè");
  summer.weekdays?.forEach((day, index) =>
    field(summer.weekdays, index, "summer/weekdays", group, day, "Ngày"),
  );
  const groups = {
    shifts: ["Buổi", ["label"]],
    rooms: ["Phòng", ["name", "label", "description"]],
    people: ["Nhân vật", ["name", "role", "description"]],
    actions: ["Sinh hoạt", ["label", "prompt", "text"]],
    milestones: ["Hoạt động", ["title", "description", "prompt", "invitation"]],
    encounters: ["Tình huống", ["title", "description", "dialogue"]],
    dialogues: ["Hội thoại", ["title", "prompt"]],
    observations: ["Quan sát", ["title", "prompt"]],
    endings: ["Kết thúc", ["title", "text"]],
  };
  for (const [type, [category, keys]] of Object.entries(groups)) {
    list(summer[type], "summer/" + type, (record, path) => {
      const context = category + " · " + named(record, record.id);
      fields(record, keys, path, group, context);
      list(record.choices, path + "/choices", (choice, choicePath, index) =>
        fields(
          choice,
          ["label", "text"],
          choicePath,
          group,
          context + " · " + (index + 1),
        ),
      );
    });
  }
}

function overrideFor(project, key, text, locale) {
  const entry = project.localization?.translations?.[key];
  return entry?.source === text &&
    typeof entry[locale] === "string" &&
    entry[locale].trim()
    ? entry[locale]
    : null;
}

export function localizableFields(project, locale = "en") {
  const result = [];
  const sourceLanguage = normalizeLocale(
    project.localization?.sourceLanguage,
    "vi",
  );
  const target = normalizeLocale(locale);
  projectText(project, ({ owner, prop, key, label, group }) => {
    const text = owner[prop];
    const override = overrideFor(project, key, text, target);
    const fallback =
      sourceLanguage !== target || target === "en"
        ? playerText(text, target)
        : text;
    result.push({
      key,
      label,
      group,
      text,
      translation: override ?? "",
      suggested: fallback === text ? "" : fallback,
    });
  });
  return result;
}

export function setProjectTranslation(project, fieldKey, locale, text) {
  const lang = normalizeLocale(locale, "");
  if (!lang || (typeof text !== "string" && text != null)) return false;
  let source;
  projectText(project, ({ owner, prop, key }) => {
    if (key === fieldKey) source = owner[prop];
  });
  if (source === undefined) return false;
  const value = text?.trim() || "";
  const localization = (project.localization ??= {
    sourceLanguage: "vi",
    translations: {},
  });
  const entries = (localization.translations ??= {});
  const previous = entries[fieldKey];
  const next = previous?.source === source ? { ...previous } : { source };
  if (value) next[lang] = value;
  else delete next[lang];
  if (next.en || next.vi) entries[fieldKey] = next;
  else delete entries[fieldKey];
  return true;
}

export function localizeProject(project, locale) {
  // Asset and media payloads are language-independent. Avoid copying large
  // GLB buffers on every live edit and language change.
  const { assets, media, ...content } = project;
  const localized = { ...structuredClone(content), assets, media };
  const target = normalizeLocale(locale);
  const source = normalizeLocale(project.localization?.sourceLanguage, "vi");
  projectText(localized, ({ owner, prop, key }) => {
    const text = owner[prop];
    const override = overrideFor(project, key, text, target);
    if (override !== null) owner[prop] = override;
    else if (source !== target || target === "en")
      owner[prop] = playerText(text, target);
  });
  return localized;
}

const skip =
  "script, style, noscript, template, code, pre, textarea, [data-no-localize], [contenteditable='true']";
const tracked = new WeakMap();
const attributes = [
  "aria-label",
  "aria-description",
  "aria-valuetext",
  "alt",
  "title",
  "placeholder",
];

function translatedValue(element, key, current, locale) {
  if (!current?.trim()) return current;
  const states = tracked.get(element) ?? new Map();
  tracked.set(element, states);
  const before = states.get(key);
  const source = before?.output === current ? before.source : current;
  const value = playerText(source.trim(), locale);
  const output =
    value === source.trim() ? source : source.replace(source.trim(), value);
  states.set(key, { source, output });
  return output;
}

export function localizePlayerDOM(root, locale) {
  if (!root) return;
  const lang = normalizeLocale(locale, "vi");
  const document = root.ownerDocument ?? root;
  const walker = document.createTreeWalker(root, 4);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (node.parentElement?.closest(skip)) continue;
    const next = translatedValue(node, "text", node.nodeValue, lang);
    if (next !== node.nodeValue) node.nodeValue = next;
  }
  const selector = attributes.map((attr) => "[" + attr + "]").join(",");
  for (const node of [root, ...root.querySelectorAll(selector)]) {
    if (!node.getAttribute || node.closest(skip)) continue;
    for (const attr of attributes) {
      const value = node.getAttribute(attr);
      const next = translatedValue(node, attr, value, lang);
      if (next !== value) node.setAttribute(attr, next);
    }
  }
}
