import {
  widget,
  widgetTypes,
  clamp,
  cut,
  durationOf,
  sceneLength,
} from "./composition.js";
import { readData } from "./media.js";
const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const btn = (id, title) =>
  '<button type="button" id="' +
  id +
  '" class="outline">' +
  title +
  "</button>";
const options = (rows, val) =>
  rows
    .map(
      ([k, v]) =>
        '<option value="' +
        esc(k) +
        '" ' +
        (k === val ? "selected" : "") +
        ">" +
        esc(v) +
        "</option>",
    )
    .join("");
const field = (label, html) =>
  '<label class="field">' + label + html + "</label>";
const number = (label, k, value, min, max, step = "any") =>
  field(
    label,
    '<input data-key="' +
      k +
      '" type="number" value="' +
      Number(value.toFixed(3)) +
      '" min="' +
      min +
      '" max="' +
      max +
      '" step="' +
      step +
      '">',
  );
const select = (label, k, value, rows) =>
  field(
    label,
    '<select data-key="' + k + '">' + options(rows, value) + "</select>",
  );
const textField = (label, k, v) =>
  field(label, '<input data-key="' + k + '" value="' + esc(v) + '">');
const row = (s) => '<div class="editRow">' + s + "</div>";
const pair = (s) => '<div class="pair">' + s + "</div>";
const where = (v, i, items, d) => {
  if (i + d >= 0 && i + d < items.length)
    [items[i], items[i + d]] = [items[i + d], v];
};
export class Director {
  constructor(api) {
    this.api = api;
    this.kind = "ui";
    this.id = null;
    this.previewLocked = false;
  }
  get s() {
    return this.api.scene();
  }
  get p() {
    return this.api.project();
  }
  list() {
    return this.s[{ ui: "ui", sound: "sounds", talk: "dialogue" }[this.kind]];
  }
  chooseLayer(id) {
    this.kind = "ui";
    this.id = id;
    this.api.openDirector();
  }
  media(k) {
    return this.p.media.filter((m) => m.kind === k);
  }
  selected() {
    return this.list().find((x) => x.id === this.id);
  }
  refresh(rebuild = true) {
    if (rebuild) this.api.overlay();
    this.api.renderInspector();
    this.api.save();
  }
  reset() {
    this.id = null;
    this.previewLocked = false;
  }
  panel() {
    const root = $("inspector");
    let list = this.list();
    if (!list.some((x) => x.id === this.id)) this.id = list.at(-1)?.id;
    let item = this.selected();
    root.innerHTML =
      '<div class="director"><nav class="directorNav">' +
      [
        ["ui", "Giao diện"],
        ["sound", "Âm thanh"],
        ["talk", "Hội thoại"],
      ]
        .map(
          ([id, v]) =>
            '<button data-section="' +
            id +
            '" class="' +
            (id === this.kind ? "on" : "") +
            '">' +
            v +
            "</button>",
        )
        .join("") +
      '</nav><div class="group" id="createPart"></div><div class="group" id="editPart"></div></div>';
    root.querySelector(".directorNav").onclick = (e) => {
      if (e.target.dataset.section) {
        this.kind = e.target.dataset.section;
        this.id = null;
        this.panel();
      }
    };
    const create = $("createPart"),
      edit = $("editPart");
    if (this.kind === "ui") {
      create.innerHTML =
        field(
          "Mẫu giao diện",
          '<select id="uiType">' +
            options(
              Object.entries(widgetTypes).map(([k, v]) => [k, v.title]),
              "bar",
            ) +
            "</select>",
        ) + '<button type="button" id="newUI" class="presetInsert"></button>';
      const updatePreset = () => {
        const type = $("uiType").value,
          canDrag = !["image", "html"].includes(type),
          button = $("newUI");
        button.draggable = canDrag;
        button.title = canDrag
          ? "Bấm để thêm hoặc kéo vào khung nhìn"
          : "Chọn tệp để thêm lớp";
        button.innerHTML =
          (canDrag
            ? '<i class="sampleMeter sample-' +
              type +
              '" style="--tint:' +
              widgetTypes[type].color +
              '"></i>'
            : "") +
          "<span>" +
          (canDrag ? "＋ Thêm hoặc kéo vào cảnh" : "＋ Thêm lớp từ tệp") +
          "</span>";
      };
      $("uiType").onchange = updatePreset;
      updatePreset();
      $("newUI").ondragstart = (e) =>
        e.dataTransfer.setData("application/x-canh-widget", $("uiType").value);
      $("newUI").onclick = () => {
        const k = $("uiType").value;
        if (["image", "html"].includes(k)) {
          this.pickMedia(k, (m) => this.addUI(k, m.id));
          return;
        }
        this.addUI(k);
      };
    }

    if (this.kind === "sound") {
      create.innerHTML = btn("newSound", "＋ Thêm âm thanh");
      $("newSound").onclick = () =>
        this.pickMedia("audio", (m) => {
          let a = {
            id: crypto.randomUUID(),
            media: m.id,
            at: this.api.time(),
            start: 0,
            end: m.duration,
            volume: 0.8,
            loop: false,
          };
          this.s.sounds.push(a);
          this.id = a.id;
          this.refresh();
        });
    }
    if (this.kind === "talk") {
      create.innerHTML = btn("newLine", "＋ Thêm lời thoại");
      $("newLine").onclick = () => {
        let d = {
          id: crypto.randomUUID(),
          at: this.api.time(),
          length: 4,
          speaker: "Nhân vật",
          text: "Xin chào!",
          effect: "type",
          rate: 24,
          place: "bottom",
          portrait: "",
        };
        this.s.dialogue.push(d);
        this.id = d.id;
        this.api.seek(d.at);
        this.refresh();
      };
    }
    if (!item) {
      edit.innerHTML =
        '<p class="meta">Scene chưa có ' +
        { ui: "lớp giao diện", sound: "đoạn âm thanh", talk: "lời thoại" }[
          this.kind
        ] +
        ".</p>";
      this.api.mark(null);
      return;
    }
    let label = (i) =>
      this.kind === "ui"
        ? i.label
        : this.kind === "talk"
          ? i.speaker + " · " + i.at.toFixed(1) + "s"
          : this.p.media.find((m) => m.id === i.media)?.name;
    edit.innerHTML =
      field(
        "Đang chỉnh",
        '<select id="itemPick">' +
          options(
            list.map((x) => [x.id, label(x)]),
            this.id,
          ) +
          "</select>",
      ) +
      (this.kind === "ui"
        ? this.widgetFields(item)
        : this.kind === "sound"
          ? this.soundFields(item)
          : this.talkFields(item)) +
      row(
        btn("deletePart", "Xóa") +
          (this.kind === "ui"
            ? btn("toBack", "Hạ lớp") + btn("toFront", "Nâng lớp")
            : btn("seekPart", "Xem tại mốc")),
      );
    $("itemPick").onchange = (e) => {
      this.id = e.target.value;
      this.panel();
    };
    edit.onchange = (e) => {
      const t = e.target,
        k = t.dataset.key;
      if (!k) return;
      let val =
        t.type === "number"
          ? t.valueAsNumber
          : t.type === "checkbox"
            ? t.checked
            : t.value;
      if (
        !t.checkValidity() ||
        (typeof val === "number" && !Number.isFinite(val))
      ) {
        this.api.tell("Giá trị nằm ngoài khoảng cho phép.");
        this.panel();
        return;
      }
      item[k] = val;
      if (this.kind === "ui") {
        item.x = clamp(item.x, 0, 100 - item.w);
        item.y = clamp(item.y, 0, 100 - item.h);
      }
      this.refresh();
    };
    $("deletePart").onclick = () =>
      this.api.confirm("Xóa " + label(item) + " khỏi scene?", () => {
        list.splice(list.indexOf(item), 1);
        this.id = null;
        this.refresh();
      });
    if (this.kind === "ui") {
      this.api.mark(item.id);
      $("toBack").onclick = () => {
        where(item, list.indexOf(item), list, -1);
        this.refresh();
      };
      $("toFront").onclick = () => {
        where(item, list.indexOf(item), list, 1);
        this.refresh();
      };
      $("lockPreview").onchange = (e) => {
        this.previewLocked = e.target.checked;
        this.api.previewOverlay();
      };
      if ($("replaceMedia"))
        $("replaceMedia").onclick = () =>
          this.pickMedia(item.type, (m) => {
            item.media = m.id;
            this.refresh();
          });
      if ($("htmlEdit")) $("htmlEdit").onclick = () => this.editHtml(item);
    } else {
      this.api.mark(null);
      $("seekPart").onclick = () => this.api.seek(item.at);
      if ($("portraitPick"))
        $("portraitPick").onclick = () =>
          this.pickMedia("image", (m) => {
            item.portrait = m.id;
            this.refresh();
          });
    }
  }
  addUI(type, media = "", point = null) {
    let w = widget(type, clamp(12 + this.s.ui.length * 2, 0, 45), 32);
    if (point) {
      w.x = clamp(point[0], 0, 100 - w.w);
      w.y = clamp(point[1], 0, 100 - w.h);
    }
    if (media) {
      w.media = media;
      w.label = this.p.media.find((m) => m.id === media).name;
    }
    this.s.ui.push(w);
    this.id = w.id;
    this.refresh();
  }
  widgetFields(w) {
    const image = ["image", "html"].includes(w.type);
    return (
      textField("Tên hiển thị", "label", w.label) +
      (image
        ? row(
            btn("replaceMedia", "Đổi tệp") +
              (w.type === "html" ? btn("htmlEdit", "Sửa HTML") : ""),
          )
        : select(
            "Kiểu thanh",
            "type",
            w.type,
            Object.entries(widgetTypes)
              .filter(([k]) => !["html", "image"].includes(k))
              .map(([k, v]) => [k, v.title]),
          ) +
          pair(
            textField("Biểu tượng", "symbol", w.symbol) +
              field(
                "Màu",
                '<input type="color" data-key="color" value="' + w.color + '">',
              ),
          ) +
          select("Giá trị theo dõi", "source", w.source, [
            ["progress", "Tiến trình"],
            ["heat", "Độ nhạy cảm"],
          ])) +
      pair(
        number("X (%)", "x", w.x, 0, 100) + number("Y (%)", "y", w.y, 0, 100),
      ) +
      pair(
        number("Rộng (%)", "w", w.w, 4, 100) +
          number("Cao (%)", "h", w.h, 4, 100),
      ) +
      select("Liên kết scene", "target", w.target, [
        ["", "Scene hiện tại"],
        ...this.p.scenes.map((s) => [s.id, s.name]),
      ]) +
      select("Khi còn khóa", "locked", w.locked, [
        ["dim", "Làm mờ"],
        ["hide", "Ẩn lớp"],
        ["plain", "Bình thường"],
      ]) +
      select("Khi đã mở", "opened", w.opened, [
        ["glow", "Phát sáng"],
        ["pulse", "Nhịp sáng"],
        ["plain", "Bình thường"],
      ]) +
      field(
        "Xem thử trạng thái khóa",
        '<input type="checkbox" id="lockPreview" ' +
          (this.previewLocked ? "checked" : "") +
          ">",
      )
    );
  }
  soundFields(a) {
    const m = this.p.media.find((m) => m.id === a.media);
    return (
      number("Vị trí trên timeline (s)", "at", a.at, 0, 86400) +
      pair(
        number("Cắt từ (s)", "start", a.start, 0, a.end - 0.0001) +
          number("Đến (s)", "end", a.end, a.start + 0.0001, m.duration),
      ) +
      number("Âm lượng (0–1)", "volume", a.volume, 0, 1, 0.01) +
      field(
        "Lặp đoạn âm thanh",
        '<input data-key="loop" type="checkbox" ' +
          (a.loop ? "checked" : "") +
          ">",
      )
    );
  }
  talkFields(d) {
    return (
      textField("Người nói", "speaker", d.speaker) +
      field(
        "Nội dung",
        '<textarea rows="3" data-key="text">' + esc(d.text) + "</textarea>",
      ) +
      pair(
        number("Bắt đầu (s)", "at", d.at, 0, 86400) +
          number("Hiện trong (s)", "length", d.length, 0.05, 86400),
      ) +
      select("Hiệu ứng", "effect", d.effect, [
        ["type", "Hiện từng chữ"],
        ["fade", "Hiện dần"],
        ["instant", "Hiện ngay"],
      ]) +
      number("Ký tự mỗi giây", "rate", d.rate, 1, 250) +
      select("Vị trí hộp thoại", "place", d.place, [
        ["bottom", "Bên dưới"],
        ["top", "Bên trên"],
      ]) +
      select("Chân dung", "portrait", d.portrait, [
        ["", "Không dùng"],
        ...this.media("image").map((m) => [m.id, m.name]),
      ]) +
      btn("portraitPick", "Thêm ảnh chân dung")
    );
  }
  editHtml(w) {
    const m = this.p.media.find((m) => m.id === w.media);
    this.api.modal(
      "Chỉnh HTML5",
      '<textarea rows="12" id="htmlCode" aria-label="Mã HTML"></textarea>' +
        btn("htmlApply", "Áp dụng cho lớp này"),
    );
    $("htmlCode").value = m.data;
    $("htmlApply").onclick = () => {
      const n = { ...m, id: crypto.randomUUID(), data: $("htmlCode").value };
      this.p.media.push(n);
      w.media = n.id;
      $("dialog").close();
      this.refresh();
    };
  }
  pickMedia(kind, apply) {
    const owner = this.p,
      dest = this.s;
    this.api.modal(
      "Chọn " +
        { image: "ảnh PNG", html: "giao diện HTML5", audio: "âm thanh" }[kind],
      '<div class="mediaChoices">' +
        this.media(kind)
          .map(
            (m) =>
              '<button type="button" class="choice" data-media="' +
              esc(m.id) +
              '">' +
              esc(m.name) +
              "</button>",
          )
          .join("") +
        "</div>" +
        field(
          "Nhập từ máy",
          '<input type="file" id="mediaFile" accept="' +
            {
              image: ".png",
              html: ".html,.htm",
              audio: "audio/*,.wav,.mp3,.ogg,.m4a",
            }[kind] +
            '">',
        ) +
        '<p id="mediaMsg" role="status"></p>',
    );
    const choose = (m) => {
      if (this.p !== owner || this.s !== dest) return;
      $("dialog").close();
      apply(m);
    };
    $("dialogContent").querySelector(".mediaChoices").onclick = (e) => {
      let b = e.target.closest("[data-media]");
      if (b) choose(this.p.media.find((m) => m.id === b.dataset.media));
    };
    const input = $("mediaFile");
    input.onchange = async () => {
      const f = input.files[0];
      if (!f) return;
      input.disabled = true;
      try {
        const m = { id: crypto.randomUUID(), name: f.name, kind, data: "" };
        if (kind === "html") m.data = await f.text();
        else {
          if (kind === "image" && !/\.png$/i.test(f.name))
            throw Error("Hãy chọn ảnh PNG.");
          m.data = await readData(f);
          if (kind === "image") {
            const img = new Image();
            img.src = m.data;
            await img.decode();
            m.data = m.data.replace(/^data:[^;]*;/, "data:image/png;");
          } else {
            m.duration = await this.api.audio.measure(f);
            if (
              !Number.isFinite(m.duration) ||
              m.duration < 0.001 ||
              m.duration > 86400
            )
              throw Error("Độ dài âm thanh không hợp lệ.");
            m.data = m.data.replace(
              /^data:(?!audio\/)[^;]*;/,
              "data:application/octet-stream;",
            );
          }
        }
        if (
          !input.isConnected ||
          !$("dialog").open ||
          this.p !== owner ||
          this.s !== dest
        )
          return;
        this.p.media.push(m);
        choose(m);
      } catch (e) {
        if (input.isConnected) {
          $("mediaMsg").textContent = "Không thể đọc tệp. " + e.message;
          input.disabled = false;
        }
      }
    };
  }
}
export function editCuts(api, o, a) {
  let parts = structuredClone(o.cuts || [cut(a, o.clip || a.clips[0])]);
  const draw = () => {
    const root = $("dialogContent");
    root.innerHTML =
      '<div class="meta">Các đoạn phát nối tiếp từ trái sang phải trên timeline.</div><div class="cutStrip">' +
      parts
        .map(
          (c, i) =>
            '<span style="flex:' +
            Math.max(0.3, (c.end - c.start) * c.repeat) +
            '">' +
            (i + 1) +
            " · " +
            esc(c.clip) +
            "</span>",
        )
        .join("") +
      "</div>" +
      parts
        .map(
          (c, i) =>
            '<fieldset data-cut="' +
            i +
            '"><legend>Đoạn ' +
            (i + 1) +
            "</legend>" +
            select(
              "Animation clip",
              "clip",
              c.clip,
              a.clips.map((v) => [v, v]),
            ) +
            pair(
              number("Cắt từ (s)", "start", c.start, 0, c.end - 0.000001) +
                number(
                  "Đến (s)",
                  "end",
                  c.end,
                  c.start + 0.000001,
                  durationOf(a, c.clip),
                ),
            ) +
            number("Số lần lặp", "repeat", c.repeat, 1, 999, 1) +
            row(
              '<button type="button" data-do="left">Lên trước</button><button type="button" data-do="right">Ra sau</button><button type="button" data-do="drop" ' +
                (parts.length < 2 ? "disabled" : "") +
                ">Bỏ đoạn</button>",
            ) +
            "</fieldset>",
        )
        .join("") +
      row(
        btn("appendCut", "＋ Ghép clip") + btn("applyCuts", "Lưu chuỗi clip"),
      );
    root.querySelectorAll("[data-cut]").forEach((el) => {
      const i = +el.dataset.cut;
      el.onchange = (e) => {
        const t = e.target;
        if (!t.dataset.key) return;
        if (!t.checkValidity()) {
          api.tell("Điểm cắt hoặc số lần lặp không hợp lệ.");
          draw();
          return;
        }
        if (t.dataset.key === "clip") parts[i] = cut(a, t.value);
        else parts[i][t.dataset.key] = t.valueAsNumber;
        draw();
      };
      el.onclick = (e) => {
        const cmd = e.target.dataset.do;
        if (!cmd) return;
        if (cmd === "drop") parts.splice(i, 1);
        else where(parts[i], i, parts, cmd === "left" ? -1 : 1);
        draw();
      };
    });
    $("appendCut").onclick = () => {
      parts.push(
        cut(
          a,
          a.clips[(a.clips.indexOf(parts.at(-1).clip) + 1) % a.clips.length],
        ),
      );
      draw();
    };
    $("applyCuts").onclick = () => {
      o.cuts = parts;
      o.clip = parts[0].clip;
      $("dialog").close();
      api.seek(0);
      api.renderInspector();
      api.save();
    };
  };
  api.modal("Cắt & ghép hoạt ảnh", "");
  draw();
}
