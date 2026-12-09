// "Đàn hồi" tab of the Asset editor: mark skin, cloth and hair regions that
// jiggle, swing and can be pulled by hand in game scenes.
import * as T from "three";
import { boxOf, hitColor, restBounds, restVertices, SoftBodyRig } from "./soft-body.js";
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
export function bakeSoftRegions(regions, matrix) {
  return regions.map((region) => {
    const box = boxOf(region).applyMatrix4(matrix);
    const center = box.getCenter(new T.Vector3()).toArray().map(round);
    const size = box.getSize(new T.Vector3()).toArray().map((n) => round(Math.max(n, 0.001)));
    return { ...region, space: "model", center, size };
  });
}

export function createSoftPanel({ asset, work, scene, cam, renderer, orbit, panel, hint, markDirty, clipNames, playClip }) {
  let regions = readSoftRegions(asset.softBody?.regions).map((region) => ({ ...region, space: "model" }));
  let selected = regions[0]?.id ?? null;
  let rig = null;
  let active = false;
  let placing = null;
  let gesture = null;
  let showDots = true;
  const helpers = new T.Group();
  helpers.matrixAutoUpdate = false;
  scene.add(helpers);
  const dotGeometry = new T.BufferGeometry();
  const dots = new T.Points(dotGeometry, new T.PointsMaterial({ size: 7, sizeAttenuation: false, color: 0xffffff, depthTest: false, transparent: true, opacity: 0.85 }));
  dots.renderOrder = 10;
  dots.frustumCulled = false;
  scene.add(dots);
  const ray = new T.Raycaster();

  function bounds() {
    return restBounds(restVertices(work));
  }

  function drawHelpers() {
    helpers.clear();
    if (!active) return;
    for (const region of regions) {
      if (!region.enabled) continue;
      const helper = new T.Box3Helper(boxOf(region), COLORS[region.type]);
      helper.material.transparent = true;
      helper.material.opacity = region.id === selected ? 1 : 0.35;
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
    if (!rig.active) {
      rig.dispose();
      rig = null;
      hint("Vùng chưa chứa đủ đỉnh của mô hình. Kéo tâm hoặc tăng kích thước vùng.");
    }
  }

  function changed() {
    markDirty();
    rebuild();
  }

  function pointer(e) {
    const r = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), cam);
    return ray.intersectObject(work, true).find((hit) => hit.object.isMesh && hit.object.visible);
  }

  const canvas = renderer.domElement;
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (!active || gesture || (e.pointerType === "mouse" && e.button !== 0)) return;
      const hit = pointer(e);
      if (!hit) return;
      if (placing) {
        e.stopImmediatePropagation();
        const region = regions.find(({ id }) => id === placing);
        placing = null;
        if (region) {
          region.center = work.worldToLocal(hit.point.clone()).toArray().map(round);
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
      if (!rig) return;
      e.stopImmediatePropagation();
      canvas.setPointerCapture?.(e.pointerId);
      orbit.enabled = false;
      const normal = cam.getWorldDirection(new T.Vector3()).negate();
      gesture = {
        id: e.pointerId,
        point: hit.point.clone(),
        start: [e.clientX, e.clientY],
        moved: false,
        plane: new T.Plane().setFromNormalAndCoplanarPoint(normal, hit.point),
        grabbing: rig.grab(hit.point.toArray()),
      };
    },
    { capture: true },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!gesture || e.pointerId !== gesture.id) return;
      e.stopImmediatePropagation();
      if (Math.hypot(e.clientX - gesture.start[0], e.clientY - gesture.start[1]) > 8) gesture.moved = true;
      if (!gesture.grabbing) return;
      pointer(e);
      const target = new T.Vector3();
      if (ray.ray.intersectPlane(gesture.plane, target)) rig?.drag(target.toArray());
    },
    { capture: true },
  );
  const finish = (e) => {
    if (!gesture || e.pointerId !== gesture.id) return;
    e.stopImmediatePropagation();
    rig?.release();
    if (!gesture.moved) {
      pointer(e);
      const push = ray.ray.direction.clone().multiplyScalar(1.6);
      push.y += 0.25;
      rig?.poke(gesture.point.toArray(), push.toArray());
    }
    canvas.releasePointerCapture?.(e.pointerId);
    orbit.enabled = true;
    gesture = null;
  };
  canvas.addEventListener("pointerup", finish, { capture: true });
  canvas.addEventListener("pointercancel", finish, { capture: true });

  function add(type, at) {
    const box = bounds();
    const extent = box.getSize(new T.Vector3());
    const center = at ?? box.getCenter(new T.Vector3());
    const base = Math.max(0.02, extent.y * (type === "skin" ? 0.12 : 0.2));
    const region = readSoftRegions([{
      id: crypto.randomUUID(),
      type,
      name: SOFT_PRESETS[type].label + " " + (regions.filter((r) => r.type === type).length + 1),
      center: center.toArray().map(round),
      size: [Math.max(0.02, extent.x * 0.5), base, Math.max(0.02, extent.z * 0.9)].map(round),
    }])[0];
    regions.push(region);
    selected = region.id;
    placing = region.id;
    hint("Bấm lên mô hình để đặt tâm vùng “" + region.name + "”.");
    changed();
    draw();
  }

  function field(label, key, region, min, max, step) {
    return '<label class="vnField aeSoftRange">' + label + ' <output>' + region[key] + '</output><input type="range" data-soft-key="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + region[key] + '"></label>';
  }

  function draw() {
    if (!active) return;
    const current = regions.find(({ id }) => id === selected);
    panel.innerHTML =
      '<section class="aeSec"><h3>Đàn hồi da, vải, tóc</h3><p class="meta">Đánh dấu vùng sẽ nảy, đung đưa hoặc kéo được bằng tay khi chạy animation và trong Game scene. Kéo trên mô hình để thử bằng “tay”, chạm nhẹ để nảy.</p>' +
      '<div class="aeRow"><button type="button" class="outline" data-soft-add="skin">＋ Da</button><button type="button" class="outline" data-soft-add="cloth">＋ Vải</button><button type="button" class="outline" data-soft-add="hair">＋ Tóc</button></div>' +
      '<div class="aeRow"><button type="button" class="outline" id="aeSoftSuggest">Gợi ý vùng tự động</button><button type="button" class="outline" id="aeSoftShake">Lắc thử</button></div>' +
      '<label class="vnField">Phát animation để xem<select id="aeSoftClip"><option value="">Không phát</option>' +
      clipNames().map((name) => '<option>' + esc(name) + "</option>").join("") +
      '</select></label><label><input type="checkbox" id="aeSoftDots"' + (showDots ? " checked" : "") + "> Hiện điểm điều khiển</label></section>" +
      '<section class="aeSec"><h3>Các vùng</h3>' +
      (regions.length
        ? '<ul class="aeSoftList">' +
          regions.map((region) => '<li><button type="button" class="' + (region.id === selected ? "accent" : "outline") + '" data-soft-pick="' + esc(region.id) + '"><span class="aeSoftDot" data-type="' + region.type + '"></span>' + esc(region.name) + (region.enabled ? "" : " (tắt)") + "</button></li>").join("") +
          "</ul>"
        : '<p class="meta">Chưa có vùng nào.</p>') +
      "</section>" +
      (current
        ? '<section class="aeSec aeSoftEdit"><h3>' + esc(current.name) + '</h3>' +
          '<label class="vnField">Tên<input id="aeSoftName" value="' + esc(current.name) + '"></label>' +
          '<label class="vnField">Loại<select id="aeSoftType">' + Object.entries(SOFT_PRESETS).map(([key, preset]) => '<option value="' + key + '"' + (key === current.type ? " selected" : "") + ">" + preset.label + "</option>").join("") + "</select></label>" +
          '<div class="aeRow"><button type="button" class="outline" id="aeSoftPlace">Đặt tâm bằng cách bấm lên mô hình</button></div>' +
          '<div class="aeSoftAxes">' + ["X", "Y", "Z"].map((axis, i) => '<label class="vnField">Cỡ ' + axis + ' (m)<input type="number" min="0.005" step="0.01" data-soft-size="' + i + '" value="' + current.size[i] + '"></label>').join("") + "</div>" +
          field("Độ cứng", "stiffness", current, 0, 1, 0.01) +
          field("Giảm chấn", "damping", current, 0, 0.9, 0.01) +
          field("Trọng lực", "gravity", current, 0, 1, 0.01) +
          field("Biên độ", "amount", current, 0, 2, 0.05) +
          field("Số điểm điều khiển", "particles", current, 3, 32, 1) +
          '<label><input type="checkbox" id="aeSoftColor"' + (current.color || current.colorFrom ? " checked" : "") + (current.color || current.colorFrom ? "" : " disabled") + '> Chỉ lấy phần cùng màu với điểm đã bấm ' +
          (current.color ? '<span class="aeSoftSwatch" style="background:rgb(' + current.color.map((c) => Math.round(c * 255)).join(",") + ')"></span>' : "") + "</label>" +
          (current.color || current.colorFrom ? field("Độ lệch màu cho phép", "colorTolerance", current, 0.02, 0.6, 0.01) : '<p class="meta">Bấm “Đặt tâm” lên đúng chất liệu (váy, tóc) để chỉ phần đó chuyển động.</p>') +
          '<label><input type="checkbox" id="aeSoftOn"' + (current.enabled ? " checked" : "") + '> Bật vùng này</label>' +
          '<div class="aeRow"><button type="button" class="outline" id="aeSoftDel">Xoá vùng</button></div></section>'
        : "");
    panel.querySelectorAll("[data-soft-add]").forEach((b) => (b.onclick = () => add(b.dataset.softAdd)));
    panel.querySelector("#aeSoftSuggest").onclick = () => {
      const suggested = readSoftRegions(suggestedSoftRegions(bounds()));
      regions.push(...suggested);
      selected = suggested[0]?.id ?? selected;
      hint("Đã thêm vùng gợi ý cho nhân vật đứng, quay mặt theo mũi tên cam. Chỉnh lại nếu lệch.");
      changed();
      draw();
    };
    panel.querySelector("#aeSoftShake").onclick = () => rig?.shake(1.6);
    panel.querySelector("#aeSoftClip").onchange = (e) => playClip(e.target.value);
    panel.querySelector("#aeSoftDots").onchange = (e) => {
      showDots = e.target.checked;
    };
    panel.querySelectorAll("[data-soft-pick]").forEach((b) => (b.onclick = () => {
      selected = b.dataset.softPick;
      drawHelpers();
      draw();
    }));
    if (!current) return;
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
    panel.querySelector("#aeSoftPlace").onclick = () => {
      placing = current.id;
      hint("Bấm lên mô hình để đặt tâm vùng “" + current.name + "”.");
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
    panel.querySelector("#aeSoftColor").onchange = (e) => {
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
      changed();
      draw();
    };
    panel.querySelector("#aeSoftDel").onclick = () => {
      regions = regions.filter(({ id }) => id !== current.id);
      selected = regions[0]?.id ?? null;
      changed();
      draw();
    };
  }

  return {
    get regions() {
      return regions;
    },
    enter() {
      active = true;
      rebuild();
      draw();
      hint(regions.length ? "Kéo trên mô hình để thử đàn hồi; chạm nhẹ để nảy." : "Thêm vùng Da, Vải hoặc Tóc, rồi bấm lên mô hình để đặt.");
    },
    leave() {
      active = false;
      placing = null;
      rig?.dispose();
      rig = null;
      helpers.clear();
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
      dots.visible = showDots;
      if (showDots) {
        const points = rig.particlePositions().flatMap(({ points }) => points);
        dotGeometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
      }
    },
    // Undo our material/geometry swaps (before export) and return the
    // regions baked into the saved model's space.
    exportRegions(matrix) {
      rig?.dispose();
      rig = null;
      return regions.length ? bakeSoftRegions(regions.map(({ space, ...rest }) => rest), matrix) : [];
    },
    resume() {
      if (active) rebuild();
    },
    dispose() {
      rig?.dispose();
      rig = null;
      scene.remove(helpers, dots);
      dotGeometry.dispose();
    },
  };
}
