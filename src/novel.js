import { validateSummerConfig } from "./summer-rules.js";
import { codexArchive } from "./handoff.js";
import {
  nodeNames,
  storyNode,
  scriptFile,
  readScript,
  storySceneOutcomeOptions,
} from "./story-model.js";
import {
  parseSceneResult,
  sceneOutcomes,
  sceneResultValue,
  setSceneResult,
} from "./scene-routes.js";
import { StoryStage, castPose, shots } from "./story-stage.js";
import { roomCatalog } from "./interiors.js";
import { artSrc } from "./story-art.js";
const $ = (k) => document.getElementById(k);
const safe = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const find = (items, id) => items.find((i) => i.id === id);
const types = Object.entries(nodeNames),
  symbols = { line: "❝", choice: "⑂", explore: "⌖", scene: "◇", end: "◼" };
const option = (items, value) =>
  items
    .map(
      ([id, label]) =>
        '<option value="' +
        safe(id) +
        '" ' +
        (id === value ? "selected" : "") +
        ">" +
        safe(label) +
        "</option>",
    )
    .join("");
const label = (name, html) =>
  '<label class="vnField">' + name + html + "</label>";
const input = (name, id, v) =>
  label(name, '<input id="' + id + '" value="' + safe(v) + '">');
const sel = (name, id, value, items) =>
  label(name, '<select id="' + id + '">' + option(items, value) + "</select>");
const button = (id, text, cls = "outline") =>
  '<button type="button" id="' +
  id +
  '" class="' +
  cls +
  '">' +
  text +
  "</button>";
const shortList = (items) => items.map((i) => [i.id, i.name || i.title]);
function decodeArt(file) {
  return new Promise((resolve, reject) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
      return reject(Error("Hãy chọn ảnh PNG, JPEG hoặc WebP."));
    const r = new FileReader();
    r.onerror = () => reject(r.error);
    r.onload = async () => {
      try {
        const img = new Image();
        img.src = r.result;
        await img.decode();
        resolve(r.result);
      } catch {
        reject(Error("Không thể đọc ảnh."));
      }
    };
    r.readAsDataURL(file);
  });
}
export class Novel {
  constructor(api) {
    this.api = api;
    this.current = null;
    this.tab = "node";
    this.artKind = "characters";
    this.artId = null;
    this.running = false;
    this.finished = false;
    this.sceneOrigin = null;
    this.sceneRelay = null;
  }
  get project() {
    return this.api.project();
  }
  get s() {
    return this.project.story;
  }
  get n() {
    return find(this.s.nodes, this.current) || find(this.s.nodes, this.s.entry);
  }
  get bgs() {
    return [["", "Không treo tranh"], ...shortList(this.s.backgrounds)];
  }
  get chars() {
    return [["", "Không có"], ...shortList(this.s.characters)];
  }
  get exits() {
    return [["", "Kết thúc game"], ...shortList(this.s.nodes)];
  }
  reset() {
    this.current = this.s.entry;
    this.running = false;
    this.finished = false;
    this.sceneOrigin = null;
    this.sceneRelay = null;
    this.tab = "node";
    this.artId = null;
  }
  change() {
    this.api.save();
    this.draw();
  }
  select(id) {
    this.current = id;
    this.tab = "node";
    this.draw();
  }
  draw() {
    const n = this.n;
    if (!n) return;
    $("vnNodeTitle").textContent = this.finished ? "Hết truyện" : n.title;
    $("vnType").textContent = nodeNames[n.type];
    $("vnCount").textContent = this.s.nodes.length;
    $("vnNodes").innerHTML = this.s.nodes
      .map(
        (r, i) =>
          '<button class="vnNode ' +
          (n.id === r.id ? "active" : "") +
          '" data-node="' +
          safe(r.id) +
          '"><span class="nodeSymbol">' +
          symbols[r.type] +
          "</span><span><small>" +
          String(i + 1).padStart(2, "0") +
          " · " +
          nodeNames[r.type] +
          (this.s.entry === r.id ? " · Mở đầu" : "") +
          "</small><strong>" +
          safe(r.title) +
          "</strong></span></button>",
      )
      .join("");
    $("vnNodes").onclick = (e) => {
      let b = e.target.closest("[data-node]");
      if (b) this.select(b.dataset.node);
    };
    $("vnNodes")
      .querySelector(".vnNode.active")
      ?.scrollIntoView({ block: "nearest" });
    this.preview();
    if (this.running) this.api.localize?.($("vnLayer"));
    this.inspector();
  }
  ensureStage() {
    if (!this.stage && !this.stageFailed) {
      try {
        this.stage = new StoryStage($("vnStage"));
        $("vnStage").addEventListener("stageerror", (e) =>
          this.stageError(e.detail),
        );
        new ResizeObserver(() => this.locateSpots()).observe($("vnCanvas"));
      } catch (e) {
        this.stageFailed = true;
        this.stageError(
          "Cần WebGL 2 để hiển thị màn truyện 3D. Hãy bật tăng tốc đồ họa trong trình duyệt.",
        );
      }
    }
  }
  preview() {
    const n = this.n,
      host = $("vnCanvas"),
      play = this.running;
    this.spotButtons = [];
    this.cancelPick();
    this.ensureStage();
    if (this.stage) {
      $("vnStageError").hidden = true;
      this.stage.set(this.project, n);
    }
    const layer = $("vnLayer");
    layer.innerHTML = '<div class="vnShade"></div><div class="vnSpeech"></div>';
    const speech = host.querySelector(".vnSpeech"),
      speaker = find(this.s.characters, n.speaker);
    if (this.finished) {
      speech.innerHTML =
        "<strong>Hết truyện</strong>" + button("vnAgain", "Chơi lại", "accent");
      $("vnAgain").onclick = () => this.run();
      return;
    }
    if (n.type === "scene") {
      const sc = find(this.project.scenes, n.sceneId);
      speech.innerHTML =
        "<small>GAME SCENE</small><strong>" +
        safe(sc?.name || "Chưa chọn scene") +
        "</strong>" +
        button("vnJumpScene", "Chỉnh game scene", "accent");
      $("vnJumpScene").onclick = () => this.api.editScene(n.sceneId);
      return;
    }
    speech.innerHTML =
      (speaker
        ? '<span class="speakerName">' + safe(speaker.name) + "</span>"
        : "") +
      "<p>" +
      safe(n.text || n.title) +
      '</p><div class="vnResponses"></div>';
    const choices = speech.querySelector(".vnResponses");
    if (n.type === "explore") {
      for (const point of n.spots) {
        const b = document.createElement("button");
        b.className = "vnSpot";
        b.textContent = point.label;
        b.title = point.label;
        b.style.width = point.w + "%";
        b.style.height = point.h + "%";
        b.onclick = () => this.link(point.to);
        if (!play && this.stage)
          b.onpointerdown = (e) => {
            if (e.button !== 0) return;
            const start = [e.clientX, e.clientY],
              rect = b.getBoundingClientRect();
            let moved = false;
            b.setPointerCapture(e.pointerId);
            const move = (ev) => {
              if (
                !moved &&
                Math.hypot(ev.clientX - start[0], ev.clientY - start[1]) < 4
              )
                return;
              moved = true;
              point.anchor = this.stage.pick(
                rect.left + rect.width / 2 + ev.clientX - start[0],
                rect.top + rect.height / 2 + ev.clientY - start[1],
              );
              this.locateSpots();
            };
            b.onpointermove = move;
            b.onpointerup = b.onpointercancel = () => {
              b.onpointermove = b.onpointerup = b.onpointercancel = null;
              if (moved) {
                b.onclick = null;
                this.change();
              }
            };
          };
        layer.append(b);
        if (!point.anchor && this.stage)
          point.anchor = this.stage.legacyPoint(point);
        this.spotButtons.push({ point, b });
        this.locateSpots();
      }
    } else if (n.type === "choice") {
      n.choices.forEach((c) => {
        const b = document.createElement("button");
        b.textContent = c.label;
        b.className = "vnChoice";
        b.onclick = () => this.link(c.to);
        choices.append(b);
      });
    } else {
      choices.innerHTML = button(
        "vnContinue",
        n.type === "end" ? "Kết thúc" : "Tiếp tục",
        "vnChoice",
      );
      $("vnContinue").onclick = () => this.link(n.type === "end" ? "" : n.next);
    }
    if (!play && n.type === "end") $("vnContinue").disabled = true;
  }
  stageError(msg) {
    $("vnStageError").hidden = false;
    $("vnStageError").textContent = msg;
  }
  frame(elapsed) {
    if (this.stage) this.stage.frame(elapsed);
  }
  cancelPick() {
    $("vnCanvas").classList.remove("pickSurface");
    $("vnStage").onclick = null;
    document.removeEventListener("keydown", this.onCancelPick);
  }
  pickSpot(point) {
    if (!this.stage) return;
    this.cancelPick();
    $("vnCanvas").classList.add("pickSurface");
    this.api.tell("Bấm lên vật thể để đặt điểm tương tác. Esc để hủy.");
    this.onCancelPick = (e) => {
      if (e.key === "Escape") this.cancelPick();
    };
    document.addEventListener("keydown", this.onCancelPick);
    $("vnStage").onclick = (e) => {
      point.anchor = this.stage.pick(e.clientX, e.clientY);
      this.change();
    };
  }
  locateSpots() {
    for (const { point, b } of this.spotButtons || []) {
      const p = this.stage
        ? this.stage.projectPoint(point.anchor || this.stage.legacyPoint(point))
        : { x: point.x + point.w / 2, y: point.y + point.h / 2, visible: true };
      b.hidden = !p.visible;
      b.style.left = p.x + "%";
      b.style.top = p.y + "%";
    }
  }
  link(id) {
    if (this.running) {
      this.visit(id);
      return;
    }
    if (id) this.select(id);
    else this.api.tell("Đây là điểm kết thúc của nhánh.");
  }
  run(id = this.s.entry, savedRoute) {
    if (!this.running) this.returnId = this.n.id;
    this.running = true;
    this.finished = false;
    const origin = find(this.s.nodes, savedRoute?.origin);
    this.sceneOrigin = origin && origin.type !== "scene" ? origin.id : null;
    this.sceneRelay = find(this.project.scenes, savedRoute?.relay)?.id || null;
    this.api.storyMode(true);
    this.visit(id, false);
  }
  visit(id, trackOrigin = true) {
    if (!id) {
      this.finished = true;
      this.sceneRelay = null;
      this.sceneOrigin = null;
      this.api.storyMode(true);
      this.draw();
      this.api.complete();
      return;
    }
    const n = find(this.s.nodes, id);
    if (!n) {
      this.api.tell("Đích đến của màn không tồn tại.");
      return;
    }
    if (trackOrigin) {
      const from = find(this.s.nodes, this.current);
      if (from && from.type !== "scene") this.sceneOrigin = from.id;
      this.sceneRelay = null;
    }
    this.current = id;
    if (n.type === "scene") {
      this.api.runScenes(
        this.sceneRelay || n.sceneId,
        this.sceneRelay || n.endSceneId,
      );
      return;
    }
    this.sceneRelay = null;
    this.sceneOrigin = null;
    this.api.storyMode(true);
    this.draw();
  }
  handlesFailure() {
    return !this.sceneRelay && !!this.n?.sceneResult?.failure;
  }
  sceneRouteSnapshot() {
    return { origin: this.sceneOrigin, relay: this.sceneRelay };
  }
  resume(outcome = "success") {
    const n = this.n;
    if (!n || outcome === "cancel") return false;
    const route = this.sceneRelay ? undefined : n.sceneResult?.[outcome];
    if (route?.kind === "return") {
      this.visit(this.sceneOrigin || n.id);
    } else if (route?.kind === "node") {
      this.visit(route.id);
    } else if (route?.kind === "scene") {
      this.sceneRelay = route.id;
      this.api.runScenes(route.id, route.id);
    } else if (outcome === "success") {
      this.visit(n.next);
    } else return false;
    return true;
  }
  stop() {
    this.running = false;
    this.finished = false;
    this.sceneRelay = null;
    this.sceneOrigin = null;
    this.current = this.returnId || this.s.entry;
    this.api.storyMode(false);
    this.draw();
  }
  inspector() {
    const n = this.n;
    const h = $("vnInspector");
    $("vnNodeTab").classList.toggle("on", this.tab === "node");
    $("vnArtTab").classList.toggle("on", this.tab === "art");
    if (this.tab === "art") {
      this.artPanel(h);
      return;
    }
    const refs =
      n.type === "scene"
        ? sel(
            "Scene bắt đầu",
            "vnGame",
            n.sceneId,
            shortList(this.project.scenes),
          ) +
          sel(
            "Chơi đến hết scene",
            "vnGameEnd",
            n.endSceneId,
            shortList(this.project.scenes),
          )
        : "";
    const art =
      n.type === "scene"
        ? ""
        : sel(
            "Bối cảnh 3D",
            "vnRoom",
            n.setId ? "scene:" + n.setId : n.room || "office-linen",
            [
              ...roomCatalog.map((r) => [r.id, r.category + " · " + r.name]),
              ...this.project.scenes.map((sc) => [
                "scene:" + sc.id,
                "Game scene · " + sc.name,
              ]),
            ],
          ) +
          (n.setId
            ? button("editSet", "Chỉnh bối cảnh trong Game scene")
            : sel("Góc máy cố định", "vnShot", n.shot || "wide", shots)) +
          sel("Tranh trang trí", "vnBg", n.background, this.bgs) +
          '<div class="vnPair">' +
          sel("Nhân vật trái", "vnLeft", n.left, this.chars) +
          sel("Nhân vật phải", "vnRight", n.right, this.chars) +
          "</div>" +
          ["left", "right"]
            .filter((side) => n[side])
            .map((side) => {
              const pose = castPose(n, side);
              return (
                '<details class="vnPose"><summary>Bố trí ' +
                safe(find(this.s.characters, n[side])?.name) +
                '</summary><div class="vnPair">' +
                Object.entries({
                  x: "X (m)",
                  y: "Y · cao (m)",
                  z: "Z (m)",
                  yaw: "Hướng (°)",
                  scale: "Tỉ lệ",
                })
                  .map(([k, name]) =>
                    label(
                      name,
                      '<input data-cast="' +
                        side +
                        '" data-key="' +
                        k +
                        '" type="number" step="' +
                        (k === "yaw" ? 1 : 0.05) +
                        '" value="' +
                        pose[k] +
                        '">',
                    ),
                  )
                  .join("") +
                "</div></details>"
              );
            })
            .join("") +
          sel("Người nói", "vnSpeaker", n.speaker, [
            ["", "Lời dẫn"],
            ...shortList(this.s.characters),
          ]) +
          label(
            n.type === "choice" ? "Câu hỏi" : "Lời thoại",
            '<textarea id="vnText" rows="4">' + safe(n.text) + "</textarea>",
          );
    let exits = "";
    if (n.type === "choice") {
      exits =
        "<h3>Nhánh lựa chọn</h3>" +
        n.choices
          .map(
            (c, i) =>
              '<div class="branch" data-branch="' +
              i +
              '">' +
              input("Nhãn nút", "choiceLabel" + i, c.label) +
              sel("Đi tới", "choiceTo" + i, c.to, this.exits) +
              '<button type="button" data-remove-choice="' +
              i +
              '" class="textbtn" ' +
              (n.choices.length < 2 ? "disabled" : "") +
              ">Bỏ lựa chọn</button></div>",
          )
          .join("") +
        button("addChoice", "＋ Thêm lựa chọn");
    } else if (n.type === "explore") {
      exits =
        "<h3>Điểm tương tác trong phòng</h3>" +
        n.spots
          .map(
            (spot, i) =>
              '<div class="branch">' +
              input("Tên điểm", "spotLabel" + i, spot.label) +
              sel("Đi tới", "spotTo" + i, spot.to, this.exits) +
              '<div class="vnPair">' +
              ["w", "h"]
                .map((k, j) =>
                  label(
                    ["Rộng (%)", "Cao (%)"][j],
                    '<input type="number" min="0" max="100" step="any" data-spot="' +
                      i +
                      '" data-k="' +
                      k +
                      '" value="' +
                      Number(spot[k].toFixed(2)) +
                      '">',
                  ),
                )
                .join("") +
              "</div>" +
              button("pickSpot" + i, "Đặt điểm lên vật thể 3D") +
              '<button data-delspot="' +
              i +
              '" class="textbtn" ' +
              (n.spots.length < 2 ? "disabled" : "") +
              ">Bỏ vùng bấm</button></div>",
          )
          .join("") +
        button("newSpot", "＋ Thêm vùng bấm");
    } else if (n.type !== "end")
      exits = sel("Sau màn này", "vnNext", n.next, this.exits);
    if (n.type === "scene") {
      exits += sceneOutcomes
        .map((outcome) =>
          sel(
            outcome === "success" ? "Khi thắng" : "Khi thua",
            "vnOutcome-" + outcome,
            sceneResultValue(n.sceneResult?.[outcome]),
            storySceneOutcomeOptions(this.project, n, outcome),
          ),
        )
        .join("");
    }
    h.innerHTML =
      input("Tên màn", "vnTitle", n.title) +
      sel("Loại màn", "vnNodeKind", n.type, types) +
      art +
      refs +
      exits +
      '<div class="vnTools">' +
      button(
        "setEntry",
        n.id === this.s.entry ? "Màn mở đầu" : "Đặt làm mở đầu",
      ) +
      button("dupNode", "Nhân đôi màn") +
      button("delNode", "Xóa màn", "danger") +
      "</div>";
    $("setEntry").disabled = n.id === this.s.entry;
    $("delNode").disabled = this.s.nodes.length === 1;
    const edit = (id, k) => {
      const el = $(id);
      if (el)
        el.onchange = () => {
          let v = el.value;
          if (k === "title") v = v.trim() || n.title;
          if (k === "room") {
            n.setId = v.startsWith("scene:") ? v.slice(6) : "";
            if (!n.setId) n.room = v;
            const set = this.project.scenes.find((sc) => sc.id === n.setId);
            const room = this.project.summer?.rooms.find(
              (r) => n.id === "visit-" + r.id,
            );
            for (const row of [n, room]) {
              const target = row?.cameraFx?.targetId;
              if (
                target &&
                !target.startsWith("person:") &&
                !set?.objects.some((o) => o.id === target) &&
                !(
                  row === room &&
                  this.project.scenes
                    .find((sc) => sc.id === room.sceneId)
                    ?.objects.some((o) => o.id === target)
                )
              )
                delete row.cameraFx;
            }
          } else n[k] = v;
          if (this.project.summer) {
            const room = this.project.summer.rooms.find(
              (r) => n.id === "visit-" + r.id,
            );
            const ending = this.project.summer.endings.find(
              (r) => n.id === "ending-" + r.id,
            );
            if (room) {
              if (k === "text") room.description = v;
              if (k === "title") room.name = room.label = v;
            }
            if (ending && ["text", "title"].includes(k)) ending[k] = v;
          }
          if (k === "type") {
            if (v === "explore" && !n.spots.length)
              n.spots.push({
                id: crypto.randomUUID(),
                label: "Khám phá",
                x: 40,
                y: 30,
                w: 22,
                h: 16,
                to: n.next,
              });
            if (v === "choice" && !n.choices.length)
              n.choices.push({ label: "Tiếp tục", to: n.next });
            if (v === "scene" && !find(this.project.scenes, n.sceneId)) {
              n.sceneId = n.endSceneId = this.project.scenes[0].id;
            }
          }
          if (k === "sceneId" || k === "endSceneId") {
            const a = this.project.scenes.findIndex(
                (sc) => sc.id === n.sceneId,
              ),
              b = this.project.scenes.findIndex((sc) => sc.id === n.endSceneId);
            if (b < a) {
              if (k === "sceneId") n.endSceneId = n.sceneId;
              else n.sceneId = n.endSceneId;
            }
            for (const outcome of sceneOutcomes)
              if (
                n.sceneResult?.[outcome]?.kind === "scene" &&
                n.sceneResult[outcome].id === n.sceneId
              )
                setSceneResult(n, outcome, undefined);
          }
          this.change();
        };
    };
    for (const [id, k] of Object.entries({
      vnTitle: "title",
      vnNodeKind: "type",
      vnNext: "next",
      vnLeft: "left",
      vnRight: "right",
      vnSpeaker: "speaker",
      vnBg: "background",
      vnRoom: "room",
      vnShot: "shot",
      vnText: "text",
      vnGame: "sceneId",
      vnGameEnd: "endSceneId",
    }))
      edit(id, k);
    for (const outcome of sceneOutcomes) {
      const el = $("vnOutcome-" + outcome);
      if (el)
        el.onchange = () => {
          setSceneResult(n, outcome, parseSceneResult(el.value));
          this.change();
        };
    }
    if ($("editSet")) $("editSet").onclick = () => this.api.editScene(n.setId);
    for (const el of h.querySelectorAll("[data-cast]"))
      el.onchange = () => {
        const side = el.dataset.cast,
          k = el.dataset.key,
          num = el.valueAsNumber;
        if (Number.isFinite(num) && (k !== "scale" || num > 0)) {
          n.cast ??= {};
          n.cast[side] = { ...castPose(n, side), [k]: num };
          this.api.save();
          this.preview();
        } else el.value = castPose(n, side)[k];
      };
    $("dupNode").onclick = () => this.duplicate();
    $("setEntry").onclick = () => {
      this.s.entry = n.id;
      this.change();
    };
    if (n.type === "choice") {
      n.choices.forEach((c, i) => {
        $("choiceLabel" + i).onchange = (e) => {
          c.label = e.target.value.trim() || c.label;
          this.change();
        };
        $("choiceTo" + i).onchange = (e) => {
          c.to = e.target.value;
          this.change();
        };
      });
      $("addChoice").onclick = () => {
        n.choices.push({ label: "Lựa chọn mới", to: "" });
        this.change();
      };
      h.querySelectorAll("[data-remove-choice]").forEach(
        (b) =>
          (b.onclick = () => {
            n.choices.splice(+b.dataset.removeChoice, 1);
            this.change();
          }),
      );
    }
    if (n.type === "explore") {
      n.spots.forEach((v, i) => {
        $("pickSpot" + i).onclick = () => this.pickSpot(v);
        $("spotLabel" + i).onchange = (e) => {
          v.label = e.target.value.trim() || v.label;
          this.change();
        };
        $("spotTo" + i).onchange = (e) => {
          v.to = e.target.value;
          this.change();
        };
      });
      $("newSpot").onclick = () => {
        n.spots.push({
          id: crypto.randomUUID(),
          label: "Khám phá",
          x: 12,
          y: 24,
          w: 20,
          h: 15,
          to: "",
        });
        this.change();
      };
      h.querySelectorAll("[data-delspot]").forEach(
        (el) =>
          (el.onclick = () => {
            n.spots.splice(+el.dataset.delspot, 1);
            this.change();
          }),
      );
      h.querySelectorAll("[data-spot]").forEach(
        (el) =>
          (el.onchange = () => {
            const v = n.spots[+el.dataset.spot],
              k = el.dataset.k,
              num = el.valueAsNumber;
            if (Number.isFinite(num)) {
              v[k] = Math.max(
                k === "w" || k === "h" ? 2 : 0,
                Math.min(100, num),
              );
              v.x = Math.min(100 - v.w, v.x);
              v.y = Math.min(100 - v.h, v.y);
            }
            this.change();
          }),
      );
    }
    $("delNode").onclick = () =>
      this.api.confirm(
        "Xóa màn “" +
          n.title +
          "”? Các nhánh dẫn tới màn này sẽ kết thúc tại đó.",
        () => {
          this.s.nodes = this.s.nodes.filter((v) => v !== n);
          if (this.s.entry === n.id) this.s.entry = this.s.nodes[0].id;
          for (const v of this.s.nodes) {
            if (v.next === n.id) v.next = "";
            for (const outcome of sceneOutcomes)
              if (
                v.sceneResult?.[outcome]?.kind === "node" &&
                v.sceneResult[outcome].id === n.id
              )
                setSceneResult(v, outcome, undefined);
            for (const c of v.choices) if (c.to === n.id) c.to = "";
            for (const spot of v.spots) if (spot.to === n.id) spot.to = "";
          }
          this.current = this.s.entry;
          this.change();
        },
      );
  }
  // New and duplicated nodes go right after the selected one, so they
  // appear where the author is working instead of at the end of the list.
  insertAfter(prior, n) {
    const at = this.s.nodes.indexOf(prior);
    if (at < 0) this.s.nodes.push(n);
    else this.s.nodes.splice(at + 1, 0, n);
  }
  duplicate() {
    const source = this.n;
    if (!source) return;
    const n = structuredClone(source);
    n.id = crypto.randomUUID();
    n.title = source.title + " · bản sao";
    for (const row of [...(n.choices || []), ...(n.spots || [])])
      if (row.id) row.id = crypto.randomUUID();
    this.insertAfter(source, n);
    this.current = n.id;
    this.tab = "node";
    this.change();
    this.api.tell?.("Đã nhân đôi màn “" + source.title + "”.");
  }
  add() {
    this.api.modal(
      "Thêm màn truyện",
      input("Tên màn", "newVnName", "Màn mới") +
        sel("Loại màn", "newVnKind", "line", types) +
        button("createVnNode", "Thêm màn", "accent"),
    );
    $("createVnNode").onclick = () => {
      const n = storyNode(
        $("newVnKind").value,
        $("newVnName").value.trim() || "Màn mới",
        this.project.scenes[0].id,
      );
      n.background = this.s.backgrounds[0]?.id || "";
      if (n.type === "explore")
        n.spots = [
          {
            id: crypto.randomUUID(),
            label: "Khám phá",
            x: 40,
            y: 30,
            w: 22,
            h: 16,
            to: "",
          },
        ];
      if (n.type === "choice") n.choices = [{ label: "Tiếp tục", to: "" }];
      const prior = this.n;
      if (prior.type === "line" && !prior.next) prior.next = n.id;
      this.insertAfter(prior, n);
      this.current = n.id;
      this.tab = "node";
      $("dialog").close();
      this.change();
    };
  }
  artPanel(h) {
    const kind = this.artKind,
      list = this.s[kind];
    if (!find(list, this.artId)) this.artId = list[0]?.id;
    const a = find(list, this.artId);
    h.innerHTML =
      sel("Thư viện", "artKind", kind, [
        ["characters", "Nhân vật"],
        ["backgrounds", "Phông nền"],
      ]) +
      sel("Mục đang chọn", "artItem", this.artId, shortList(list)) +
      button("addArt", "＋ Thêm mục base") +
      (a
        ? '<img class="artThumb" src="' +
          safe(artSrc(a)) +
          '" alt="' +
          safe(a.name) +
          '">' +
          input("Tên hiển thị", "artName", a.name) +
          (kind === "characters"
            ? sel("Nhân vật trong màn 3D", "artModel", a.model || "", [
                ["", a.image ? "Tranh của họa sĩ" : "Nhân vật 3D base"],
                ...shortList(
                  this.project.assets.filter(
                    (v) => v.kind === "glb" && !v.interiorModel,
                  ),
                ),
              ]) +
              (a.model
                ? sel("Animation lặp", "artAnim", a.anim || "", [
                    ["", "Clip mặc định"],
                    ...(
                      this.project.assets.find((v) => v.id === a.model)
                        ?.clips || []
                    ).map((c) => [c, c]),
                  ])
                : "")
            : "") +
          sel(
            "Tranh base",
            "artBase",
            a.base,
            kind === "characters"
              ? [
                  ["mai", "Mai"],
                  ["minh", "Minh"],
                ]
              : [["studio", "Phòng tập"]],
          ) +
          label(
            "Thay tranh cho toàn project",
            '<input id="artFile" type="file" accept="image/png,image/jpeg,image/webp">',
          ) +
          (a.image ? button("resetArt", "Dùng lại tranh base") : "")
        : "");
    $("artKind").onchange = (e) => {
      this.artKind = e.target.value;
      this.artId = null;
      this.draw();
    };
    $("artItem").onchange = (e) => {
      this.artId = e.target.value;
      this.draw();
    };
    $("addArt").onclick = () => {
      const item = {
        id: crypto.randomUUID(),
        name: kind === "characters" ? "Nhân vật mới" : "Phông mới",
        base: kind === "characters" ? "mai" : "studio",
        image: "",
      };
      list.push(item);
      this.artId = item.id;
      this.change();
    };
    if (!a) return;
    if ($("artModel"))
      $("artModel").onchange = (e) => {
        a.model = e.target.value;
        a.anim = "";
        this.change();
      };
    if ($("artAnim"))
      $("artAnim").onchange = (e) => {
        a.anim = e.target.value;
        this.change();
      };
    $("artName").onchange = (e) => {
      a.name = e.target.value.trim() || a.name;
      this.change();
    };
    $("artBase").onchange = (e) => {
      a.base = e.target.value;
      this.change();
    };
    $("artFile").onchange = async (e) => {
      const f = e.target.files[0],
        owner = this.project;
      if (!f) return;
      try {
        const data = await decodeArt(f);
        if (owner !== this.project) return;
        a.image = data;
        if (kind === "characters") {
          a.model = "";
          a.anim = "";
        }
        this.change();
      } catch (err) {
        this.api.tell(err.message);
      }
    };
    if ($("resetArt"))
      $("resetArt").onclick = () => {
        a.image = "";
        this.change();
      };
  }
  codex() {
    this.api.modal(
      "Kịch bản cho Codex",
      "<p>Xuất kịch bản JSON, gửi cho Codex cùng mô tả chương mới, rồi nạp lại vào đúng project. Tệp chứa lời thoại, nhánh truyện, mã tranh và mã scene để Codex liên kết.</p>" +
        button("scriptOut", "Xuất kịch bản JSON", "accent") +
        button("projectZip", "Bộ project cho Codex (.zip)") +
        label(
          "Nạp kịch bản đã chỉnh",
          '<input id="scriptIn" type="file" accept=".json">',
        ) +
        '<p id="scriptMsg"></p>',
    );
    $("projectZip").onclick = () =>
      this.api.download(
        codexArchive(this.project),
        this.project.name + ".zip",
        "application/zip",
      );
    $("scriptOut").onclick = () =>
      this.api.download(
        JSON.stringify(scriptFile(this.project), null, 2),
        this.project.name + ".story.json",
        "application/json",
      );
    $("scriptIn").onchange = async (e) => {
      try {
        const f = e.target.files[0];
        if (!f) return;
        const owner = this.project,
          file = JSON.parse(await f.text()),
          s = readScript(file, owner);
        if (file.summer) validateSummerConfig(file.summer, owner.scenes, s);
        if (this.project !== owner) return;
        $("scriptMsg").textContent =
          "Bản mới có " +
          s.nodes.length +
          " màn. Áp dụng để thay phần kịch bản trong project.";
        const apply = document.createElement("button");
        apply.type = "button";
        apply.className = "accent";
        apply.textContent = "Áp dụng kịch bản";
        apply.id = "applyScript";
        $("scriptMsg").append(apply);
        apply.onclick = () => {
          owner.story = s;
          if (file.summer) owner.summer = file.summer;
          if (file.gameShell && typeof file.gameShell === "object")
            owner.gameShell = {
              ...file.gameShell,
              cover: owner.gameShell?.cover,
            };
          if (file.localization && typeof file.localization === "object")
            owner.localization = file.localization;
          this.reset();
          $("dialog").close();
          this.change();
        };
      } catch (err) {
        $("scriptMsg").textContent = err.message;
      }
    };
  }
}
