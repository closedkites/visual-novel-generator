// "Đàn hồi" tab of the Asset editor: mark skin, cloth and hair regions that
// jiggle, swing and can be pulled by hand in game scenes.
import * as T from "three";
import { boxOf, hitColor, MAX_SOFT_PARTICLES, resolveRegionBox, restBounds, restVertices, SoftBodyRig } from "./soft-body.js";
import { softPaintMeshId, vertexAtHit } from "./soft-body-paint.js";
import { readSoftRegions, SOFT_PRESETS } from "./soft-solver.js";

const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const COLORS = { skin: 0xf2a07b, cloth: 0x6fb7ff, hair: 0xe6d36b };
const round = (n) => Math.round(n * 1000) / 1000;

// Suggested regions for a standing humanoid facing +Z, as bounds fractions.
const SUGGESTIONS = [
  { type: "hair", name: "Tóc", center: [0.5, 0.9, 0.42], size: [0.6, 0.2, 0.9], colorFrom: [0.5, 1, 0.5] },
  { type: "skin", name: "Ngực", center: [0.5, 0.71, 0.68], size: [0.42, 0.1, 0.45] },
  { type: "cloth", name: "Váy / vạt áo", center: [0.5, 0.45, 0.5], size: [0.8, 0.18, 1], colorFrom: [0.5, 0.45, 1] },
];

export function suggestedSoftRegions(bounds) {
  const min = bounds.min.toArray();
  const extent = bounds.getSize(new T.Vector3()).toArray();
  return SUGGESTIONS.map((item) => ({
    id: crypto.randomUUID(),
    name: item.name,
    type: item.type,
    center: item.center.map((f, axis) => round(min[axis] + f * extent[axis])),
    size: item.size.map((f, axis) => round(Math.max(0.01, f * extent[axis]))),
    ...(item.colorFrom ? { colorFrom: item.colorFrom } : {}),
  }));
}

// Regions live in the model's own space while editing; saving bakes the
// editor's size/rotation fix into the GLB, so bake them the same way.
export function bakeSoftRegions(regions, matrix, bounds) {
  const scale = matrix.getMaxScaleOnAxis();
  return regions.map((region) => {
    const box = boxOf(bounds ? resolveRegionBox(region, bounds) : region).applyMatrix4(matrix);
    const center = box.getCenter(new T.Vector3()).toArray().map(round);
    const size = box.getSize(new T.Vector3()).toArray().map((n) => round(Math.max(n, 0.001)));
    const strokes = region.strokes?.map((stroke) => ({ ...stroke, radius: stroke.radius * scale }));
    return { ...region, space: "model", center, size, ...(strokes ? { strokes } : {}) };
  });
}

export function createSoftPanel({ asset, work, scene, cam, renderer, orbit, panel, hint, markDirty, clipNames, playClip }) {
  let regions = readSoftRegions(asset.softBody?.regions);
  let selected = regions[0]?.id ?? null;
  let rig = null;
  let active = false;
  let placing = null;
  let gesture = null;
  let showDots = true;
  let showMask = true;
  let mode = "test";
  let brushSize = 7;
  let previewClip = "";
  let modelBounds = null;
  const undoPaint = new Map();
  const helpers = new T.Group();
  helpers.matrixAutoUpdate = false;
  scene.add(helpers);
  const dotGeometry = new T.BufferGeometry();
  const dotPositions = new T.BufferAttribute(new Float32Array(MAX_SOFT_PARTICLES * 3), 3).setUsage(T.DynamicDrawUsage);
  dotGeometry.setAttribute("position", dotPositions);
  const dots = new T.Points(dotGeometry, new T.PointsMaterial({ size: 7, sizeAttenuation: false, color: 0xffffff, depthTest: false, transparent: true, opacity: 0.85 }));
  dots.renderOrder = 10;
  dots.frustumCulled = false;
  dots.visible = false;
  scene.add(dots);
  const ray = new T.Raycaster();

  function bounds() {
    return modelBounds ??= restBounds(restVertices(work));
  }

  function clearHelpers() {
    for (const helper of helpers.children) {
      helper.geometry.dispose();
      helper.material.dispose();
    }
    helpers.clear();
  }

  function drawHelpers() {
    clearHelpers();
    if (!active) return;
    for (const region of regions) {
      if (!region.enabled || region.strokes || region.id !== selected) continue;
      const helper = new T.Box3Helper(boxOf(resolveRegionBox(region, bounds())), COLORS[region.type]);
      helper.material.transparent = true;
      helper.material.opacity = 0.7;
      helper.material.depthTest = false;
      helper.renderOrder = 9;
      helpers.add(helper);
    }
  }

  function rebuild() {
    rig?.dispose();
    rig = null;
    drawHelpers();
    if (!active || !regions.some(({ enabled }) => enabled)) return;
    work.updateMatrixWorld(true);
    rig = new SoftBodyRig(work, regions);
    if (rig.active) {
      for (const { region, resolved } of rig.groups) {
        const stored = regions.find(({ id }) => id === region.id);
        if (stored?.strokes) Object.assign(stored, resolved);
      }
      previewSelection();
    }
  }

  function previewSelection() {
    const current = regions.find(({ id }) => id === selected);
    rig?.showSelection(showMask ? selected : null, COLORS[current?.type] ?? 0xffffff);
  }

  function changed() {
    markDirty();
    rebuild();
  }

  function pointer(e, surface = true) {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
    if (surface) return ray.intersectObject(work, true).find((hit) => {
      if (!hit.object.isMesh || !hit.face) return false;
      for (let item = hit.object; item && item !== work.parent; item = item.parent)
        if (!item.visible || item.userData.softIgnore) return false;
      return true;
    });
  }

  const canvas = renderer.domElement;
  function setMode(next) {
    mode = next;
    if (mode !== "place") placing = null;
    canvas.dataset.softMode = mode;
  }

  function stamp(e, hit) {
    if (!hit || (gesture.last && Math.hypot(e.clientX - gesture.last[0], e.clientY - gesture.last[1]) < 10)) return;
    const mesh = mode === "erase" ? hit.object.userData.formaSoftMesh : softPaintMeshId(hit.object);
    if (!mesh || (mode === "erase" && !gesture.region.strokes.some((stroke) => !stroke.erase && stroke.mesh === mesh))) return;
    const vertex = vertexAtHit(hit);
    const last = gesture.region.strokes.at(-1);
    if (last?.mesh === mesh && last.vertex === vertex && !!last.erase === (mode === "erase") && last.radius === gesture.radius) return;
    gesture.region.strokes.push({ mesh, vertex, radius: gesture.radius, ...(mode === "erase" ? { erase: true } : {}) });
    gesture.last = [e.clientX, e.clientY];
  }

  function releasePointer(id) {
    gesture = null;
    if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
    orbit.enabled = true;
  }

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!active || gesture || mode === "orbit" || e.altKey || (e.pointerType === "mouse" && e.button !== 0)) return;
      const hit = pointer(e);
      if (!hit) return;
      if (placing) {
        e.stopImmediatePropagation();
        const region = regions.find(({ id }) => id === placing);
        setMode("test");
        if (region) {
          const entry = restVertices(work).find(({ mesh }) => mesh === hit.object);
          const vertex = vertexAtHit(hit);
          region.center = entry ? Array.from(entry.positions.subarray(vertex * 3, vertex * 3 + 3)) : work.worldToLocal(hit.point.clone()).toArray();
          // Cloth and hair often share a mesh with skin: remember the colour
          // that was clicked so only that material moves.
          const picked = region.type !== "skin" && hitColor(hit);
          delete region.colorFrom;
          if (picked) region.color = picked.map(round);
          else delete region.color;
          // Hair on its own mesh: keep the region on that mesh only.
          if (picked && hit.object.name) region.mesh = hit.object.name;
          else delete region.mesh;
          selected = region.id;
          hint("Đã đặt vùng “" + region.name + "”. Kéo trên mô hình để thử, hoặc chỉnh cỡ ở bảng bên.");
          changed();
          draw();
        }
        return;
      }
      if (mode === "paint" || mode === "erase") {
        const region = regions.find(({ id }) => id === selected);
        if (!region?.strokes || !region.enabled || (mode === "erase" && !region.strokes.length)) return;
        e.stopImmediatePropagation();
        canvas.setPointerCapture?.(e.pointerId);
        orbit.enabled = false;
        const radius = Math.max(bounds().getSize(new T.Vector3()).y * brushSize / 100, 0.0001);
        gesture = { id: e.pointerId, region, radius, from: region.strokes.length };
        stamp(e, hit);
        return;
      }
      const grabbing = rig?.grab(hit.point.toArray(), hit);
      if (!grabbing) return;
      e.stopImmediatePropagation();
      canvas.setPointerCapture?.(e.pointerId);
      orbit.enabled = false;
      const normal = cam.getWorldDirection(new T.Vector3()).negate();
      gesture = {
        id: e.pointerId,
        hit,
        point: hit.point.clone(),
        start: [e.clientX, e.clientY],
        moved: false,
        plane: new T.Plane().setFromNormalAndCoplanarPoint(normal, hit.point),
      };
    },
    { capture: true },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!gesture || e.pointerId !== gesture.id) return;
      e.stopImmediatePropagation();
      if (gesture.region) {
        if (!gesture.last || Math.hypot(e.clientX - gesture.last[0], e.clientY - gesture.last[1]) >= 10) stamp(e, pointer(e));
        return;
      }
      if (Math.hypot(e.clientX - gesture.start[0], e.clientY - gesture.start[1]) > 8) gesture.moved = true;
      pointer(e, false);
      const target = new T.Vector3();
      if (ray.ray.intersectPlane(gesture.plane, target)) rig?.drag(target.toArray());
    },
    { capture: true },
  );
  const finish = (e) => {
    if (!gesture || e.pointerId !== gesture.id) return;
    e.stopImmediatePropagation();
    if (gesture.region) {
      const { region, from } = gesture;
      releasePointer(e.pointerId);
      if (e.type === "pointercancel" || e.type === "lostpointercapture") {
        region.strokes.length = from;
      } else if (region.strokes.length > from) {
        const history = undoPaint.get(region.id) ?? [];
        history.push(from);
        undoPaint.set(region.id, history);
        changed();
        draw();
      }
      return;
    }
    rig?.release();
    if (!gesture.moved && e.type === "pointerup") {
      pointer(e, false);
      const push = ray.ray.direction.clone().multiplyScalar(1.6);
      push.y += 0.25;
      rig?.poke(gesture.point.toArray(), push.toArray(), gesture.hit);
    }
    releasePointer(e.pointerId);
  };
  canvas.addEventListener("pointerup", finish, { capture: true });
  canvas.addEventListener("pointercancel", finish, { capture: true });
  canvas.addEventListener("lostpointercapture", finish, { capture: true });

  function add(type) {
    const box = bounds();
    const extent = box.getSize(new T.Vector3());
    const center = box.getCenter(new T.Vector3());
    const base = Math.max(0.02, extent.y * (type === "skin" ? 0.12 : 0.2));
    const region = readSoftRegions([{
      id: crypto.randomUUID(),
      type,
      name: SOFT_PRESETS[type].label + " " + (regions.filter((r) => r.type === type).length + 1),
      center: center.toArray().map(round),
      size: [Math.max(0.02, extent.x * 0.5), base, Math.max(0.02, extent.z * 0.9)].map(round),
      strokes: [],
    }])[0];
    regions.push(region);
    selected = region.id;
    setMode("paint");
    hint("Kéo cọ trên mô hình để tô vùng “" + region.name + "”.");
    changed();
    draw();
  }

  function field(label, key, region, min, max, step) {
    return '<label class="vnField aeSoftRange">' + label + ' <output>' + region[key] + '</output><input type="range" data-soft-key="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + region[key] + '"></label>';
  }

  function draw() {
    if (!active) return;
    const current = regions.find(({ id }) => id === selected);
    const painted = Array.isArray(current?.strokes);
    const group = rig?.groups.find(({ region }) => region.id === selected);
    const tools = [
      ...(painted ? [["paint", "Tô thêm"], ["erase", "Tẩy"]] : []),
      ["test", "Thử kéo"],
      ["orbit", "Xoay góc nhìn"],
    ];
    panel.innerHTML =
      '<section class="aeSec"><h3>Đàn hồi da, vải, tóc</h3><p class="meta">Thêm một vùng, rồi tô trực tiếp lên bề mặt cần chuyển động.</p>' +
      '<div class="aeRow"><button type="button" class="outline" data-soft-add="skin">＋ Da</button><button type="button" class="outline" data-soft-add="cloth">＋ Vải</button><button type="button" class="outline" data-soft-add="hair">＋ Tóc</button></div>' +
      '<div class="aeRow"><button type="button" class="outline" id="aeSoftSuggest">Gợi ý vùng</button><button type="button" class="outline" id="aeSoftShake"' + (rig?.active ? "" : " disabled") + '>Lắc thử</button></div>' +
      '<label class="vnField">Phát animation để xem<select id="aeSoftClip"><option value="">Không phát</option>' +
      clipNames().map((name) => '<option' + (name === previewClip ? " selected" : "") + '>' + esc(name) + "</option>").join("") +
      '</select></label><div class="aeSoftToggles"><label><input type="checkbox" id="aeSoftMask"' + (showMask ? " checked" : "") + '> Hiện vùng chọn</label>' +
      '<label><input type="checkbox" id="aeSoftDots"' + (showDots ? " checked" : "") + "> Hiện điểm điều khiển</label></div></section>" +
      '<section class="aeSec"><h3>Các vùng</h3>' +
      (regions.length
        ? '<ul class="aeSoftList">' +
          regions.map((region) => '<li><button type="button" class="' + (region.id === selected ? "accent" : "outline") + '" data-soft-pick="' + esc(region.id) + '"><span class="aeSoftDot" data-type="' + region.type + '"></span>' + esc(region.name) + (region.enabled ? "" : " (tắt)") + "</button></li>").join("") +
          "</ul>"
        : '<p class="meta">Chưa có vùng nào.</p>') +
      "</section>" +
      (current
        ? '<section class="aeSec aeSoftEdit"><h3>' + esc(current.name) + '</h3>' +
          '<div class="aeRow aeSoftTools" role="group" aria-label="Chế độ con trỏ">' +
          tools.map(([key, label]) => '<button type="button" data-soft-mode="' + key + '" class="' + (mode === key ? "accent" : "outline") + '" aria-pressed="' + (mode === key) + '"' +
            ((key === "paint" && !current.enabled) || (key === "erase" && (!current.enabled || !current.strokes.length)) ? " disabled" : "") + ">" + label + "</button>").join("") + "</div>" +
          (painted
            ? '<label class="vnField aeSoftRange">Cỡ cọ <output>' + brushSize + '%</output><input type="range" id="aeSoftBrush" min="1" max="24" value="' + brushSize + '"></label>' +
              '<div class="aeRow"><button type="button" class="outline" id="aeSoftUndo"' + (undoPaint.get(current.id)?.length ? "" : " disabled") + '>Hoàn tác nét</button></div>'
            : '<div class="aeRow"><button type="button" class="' + (mode === "place" ? "accent" : "outline") + '" id="aeSoftPlace">Đặt tâm vùng</button></div>' +
              '<div class="aeSoftAxes">' + ["X", "Y", "Z"].map((axis, i) => '<label class="vnField">Cỡ ' + axis + '<input type="number" min="0.0001" step="0.01" data-soft-size="' + i + '" value="' + current.size[i] + '"></label>').join("") + "</div>") +
          '<p class="meta" role="status">' + (group ? group.sources.length + " điểm điều khiển đang hoạt động" : current.enabled ? "Vùng chưa có chuyển động" : "Đã tắt vùng") + "</p>" +
          '<label class="vnField">Tên<input id="aeSoftName" value="' + esc(current.name) + '"></label>' +
          '<label class="vnField">Loại<select id="aeSoftType">' + Object.entries(SOFT_PRESETS).map(([key, preset]) => '<option value="' + key + '"' + (key === current.type ? " selected" : "") + ">" + preset.label + "</option>").join("") + "</select></label>" +
          '<details class="aeSoftSettings"><summary>Thông số chuyển động</summary>' +
          field("Độ cứng", "stiffness", current, 0, 1, 0.01) +
          field("Giảm chấn", "damping", current, 0, 0.9, 0.01) +
          field("Trọng lực", "gravity", current, 0, 1, 0.01) +
          field("Biên độ", "amount", current, 0, 2, 0.05) +
          field("Độ mềm ở viền", "falloff", current, 0, 0.5, 0.01) +
          field("Số điểm điều khiển", "particles", current, 3, 32, 1) +
          (current.color || current.colorFrom
            ? '<label><input type="checkbox" id="aeSoftColor" checked> Lọc theo màu</label>' + field("Độ lệch màu cho phép", "colorTolerance", current, 0.02, 0.6, 0.01)
            : "") +
          '</details><label><input type="checkbox" id="aeSoftOn"' + (current.enabled ? " checked" : "") + '> Bật vùng này</label>' +
          '<div class="aeRow"><button type="button" class="outline" id="aeSoftDel">Xoá vùng</button></div></section>'
        : "");
    panel.querySelectorAll("[data-soft-add]").forEach((b) => (b.onclick = () => add(b.dataset.softAdd)));
    panel.querySelector("#aeSoftSuggest").onclick = () => {
      const suggested = readSoftRegions(suggestedSoftRegions(bounds()));
      regions.push(...suggested);
      selected = suggested[0]?.id ?? selected;
      setMode("test");
      hint("Đã thêm vùng gợi ý cho nhân vật đứng, quay mặt theo mũi tên cam. Chỉnh lại nếu lệch.");
      changed();
      draw();
    };
    panel.querySelector("#aeSoftShake").onclick = () => rig?.shake(1.6);
    panel.querySelector("#aeSoftClip").onchange = (e) => {
      previewClip = e.target.value;
      playClip(previewClip);
    };
    panel.querySelector("#aeSoftMask").onchange = (e) => {
      showMask = e.target.checked;
      previewSelection();
    };
    panel.querySelector("#aeSoftDots").onchange = (e) => {
      showDots = e.target.checked;
    };
    panel.querySelectorAll("[data-soft-pick]").forEach((b) => (b.onclick = () => {
      selected = b.dataset.softPick;
      const next = regions.find(({ id }) => id === selected);
      setMode(next.strokes && next.enabled && !next.strokes.length ? "paint" : "test");
      drawHelpers();
      previewSelection();
      draw();
    }));
    if (!current) return;
    panel.querySelectorAll("[data-soft-mode]").forEach((button) => (button.onclick = () => {
      setMode(button.dataset.softMode);
      const hints = {
        paint: "Kéo trên bề mặt để tô thêm. Dùng Alt + kéo hoặc chế độ Xoay góc nhìn để đổi góc.",
        erase: "Kéo cọ qua phần cần bỏ khỏi vùng.",
        test: "Kéo trên vùng để thử đàn hồi, hoặc chạm nhẹ để tạo nhịp nảy.",
        orbit: "Kéo để xoay và cuộn hoặc chụm hai ngón để thu phóng.",
      };
      hint(hints[mode]);
      draw();
    }));
    if (painted) {
      const brush = panel.querySelector("#aeSoftBrush");
      brush.oninput = () => {
        brushSize = Number(brush.value);
        brush.previousElementSibling.textContent = brushSize + "%";
      };
      panel.querySelector("#aeSoftUndo").onclick = () => {
        current.strokes.length = undoPaint.get(current.id).pop();
        if (!current.strokes.length) setMode("paint");
        changed();
        draw();
      };
    } else {
      panel.querySelector("#aeSoftPlace").onclick = () => {
        placing = current.id;
        setMode("place");
        hint("Bấm lên mô hình để đặt tâm vùng “" + current.name + "”.");
        draw();
      };
    }
    panel.querySelector("#aeSoftName").onchange = (e) => {
      current.name = e.target.value.trim() || SOFT_PRESETS[current.type].label;
      markDirty();
      draw();
    };
    panel.querySelector("#aeSoftType").onchange = (e) => {
      const preset = SOFT_PRESETS[e.target.value];
      Object.assign(current, { type: e.target.value, stiffness: preset.stiffness, damping: preset.damping, gravity: preset.gravity, particles: preset.particles });
      changed();
      draw();
    };
    panel.querySelectorAll("[data-soft-size]").forEach((input) => (input.onchange = () => {
      const value = +input.value;
      if (value > 0) {
        current.size[+input.dataset.softSize] = value;
        changed();
      }
    }));
    panel.querySelectorAll("[data-soft-key]").forEach((input) => {
      input.oninput = () => (input.previousElementSibling.textContent = input.value);
      input.onchange = () => {
        current[input.dataset.softKey] = +input.value;
        changed();
      };
    });
    const colorFilter = panel.querySelector("#aeSoftColor");
    if (colorFilter) colorFilter.onchange = (e) => {
      if (!e.target.checked) {
        delete current.color;
        delete current.colorFrom;
        delete current.mesh;
      }
      changed();
      draw();
    };
    panel.querySelector("#aeSoftOn").onchange = (e) => {
      current.enabled = e.target.checked;
      if (!current.enabled) setMode("test");
      changed();
      draw();
    };
    panel.querySelector("#aeSoftDel").onclick = () => {
      regions = regions.filter(({ id }) => id !== current.id);
      undoPaint.delete(current.id);
      selected = regions[0]?.id ?? null;
      setMode("test");
      changed();
      draw();
    };
  }

  return {
    get regions() {
      return regions;
    },
    enter() {
      modelBounds = null;
      active = true;
      const current = regions.find(({ id }) => id === selected);
      setMode(current?.enabled && current.strokes?.length === 0 ? "paint" : "test");
      rebuild();
      draw();
      hint(regions.length ? "Chọn một vùng để kiểm tra phần bề mặt đang chuyển động." : "Thêm vùng Da, Vải hoặc Tóc rồi kéo cọ trên bề mặt.");
    },
    leave() {
      active = false;
      if (gesture) {
        if (gesture.region) gesture.region.strokes.length = gesture.from;
        releasePointer(gesture.id);
      }
      setMode("test");
      delete canvas.dataset.softMode;
      rig?.dispose();
      rig = null;
      clearHelpers();
      dots.visible = false;
    },
    step(dt) {
      helpers.matrix.copy(work.matrixWorld);
      helpers.matrixWorldNeedsUpdate = true;
      if (!rig || !active) {
        dots.visible = false;
        return;
      }
      work.updateMatrixWorld(true);
      rig.step(dt);
      dots.visible = showDots && rig.active;
      if (dots.visible) {
        let used = 0;
        for (const { solver } of rig.groups) {
          dotPositions.array.set(solver.x, used);
          used += solver.x.length;
        }
        dotGeometry.setDrawRange(0, used / 3);
        dotPositions.needsUpdate = true;
      }
    },
    // Undo our material/geometry swaps (before export) and return the
    // regions baked into the saved model's space.
    exportRegions(matrix) {
      rig?.dispose();
      rig = null;
      return regions.length ? bakeSoftRegions(regions, matrix, bounds()) : [];
    },
    resume() {
      if (active) rebuild();
    },
    dispose() {
      this.leave();
      scene.remove(helpers, dots);
      dotGeometry.dispose();
      dots.material.dispose();
    },
  };
}
