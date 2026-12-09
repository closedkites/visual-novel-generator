import {
  localizableFields,
  normalizeLocale,
  setProjectTranslation,
} from "./localization.js";

const field = (root, label, tag) => {
  const row = document.createElement("label");
  row.className = "vnField";
  row.textContent = label;
  const input = document.createElement(tag);
  row.append(input);
  root.append(row);
  return input;
};

const searchKey = (value) =>
  value
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase();

export function editTranslations(project, { modal, save, onApplied }) {
  const draft = {
    ...project,
    localization: {
      sourceLanguage: normalizeLocale(
        project.localization?.sourceLanguage,
        "vi",
      ),
      translations: { ...project.localization?.translations },
    },
  };
  modal(
    "Ngôn ngữ nội dung",
    '<div id="translationEditor"></div><div class="dialogActions"><button type="button" id="translationCancel" class="outline">Hủy</button><button type="button" id="translationApply" class="accent">Lưu bản dịch</button></div>',
  );
  const root = document.getElementById("translationEditor");
  const source = field(root, "Ngôn ngữ gốc của nội dung", "select");
  source.add(new Option("Tiếng Việt", "vi"));
  source.add(new Option("English", "en"));
  source.value = draft.localization.sourceLanguage;
  const filter = field(root, "Tìm nội dung cần dịch", "input");
  filter.type = "search";
  const section = field(root, "Nhóm nội dung", "select");
  const description = document.createElement("p");
  description.setAttribute("role", "status");
  root.append(description);
  const rows = document.createElement("div");
  root.append(rows);
  const more = document.createElement("button");
  more.type = "button";
  more.className = "outline";
  more.textContent = "Hiện thêm";
  root.append(more);
  const limit = 18;
  let count = limit;

  function draw(reset = false) {
    if (reset) count = limit;
    const lang = source.value === "vi" ? "en" : "vi";
    const fields = localizableFields(draft, lang);
    const selectedSection = section.value;
    if (!section.options.length) {
      section.add(new Option("Tất cả", ""));
      for (const group of new Set(fields.map(({ group }) => group)))
        section.add(new Option(group, group));
    }
    const query = searchKey(filter.value.trim());
    const matches = fields.filter(
      ({ group, label, text, translation, suggested }) =>
        (!selectedSection || group === selectedSection) &&
        (!query ||
          searchKey([label, text, translation, suggested].join(" ")).includes(
            query,
          )),
    );
    const target = lang === "en" ? "English" : "Tiếng Việt";
    description.textContent = matches.length
      ? "Bản dịch " +
        target +
        " · " +
        Math.min(count, matches.length) +
        " / " +
        matches.length
      : "Không tìm thấy nội dung phù hợp.";
    rows.replaceChildren();
    for (const item of matches.slice(0, count)) {
      const section = document.createElement("div");
      section.className = "scheduleSlot";
      const title = document.createElement("strong");
      title.textContent = item.label;
      const original = document.createElement("p");
      original.textContent = item.text;
      section.append(title, original);
      const input = field(section, "Bản dịch " + target, "textarea");
      input.rows = item.text.length > 90 ? 3 : 2;
      input.value = item.translation;
      input.placeholder = item.suggested || "Để trống để dùng văn bản gốc";
      input.addEventListener("input", () =>
        setProjectTranslation(draft, item.key, lang, input.value),
      );
      rows.append(section);
    }
    more.hidden = matches.length <= count;
  }

  source.addEventListener("change", () => {
    draft.localization.sourceLanguage = source.value;
    draw(true);
  });
  filter.addEventListener("input", () => draw(true));
  section.addEventListener("change", () => draw(true));
  more.addEventListener("click", () => {
    count += limit;
    draw();
  });
  const dialog = root.closest("dialog");
  document.getElementById("translationCancel").onclick = () => dialog?.close();
  document.getElementById("translationApply").onclick = () => {
    project.localization = draft.localization;
    dialog?.close();
    save();
    onApplied?.();
  };
  draw();
  filter.focus();
}
