import snowman from "./summer-assets/model-parts-snowman.glb";
import { createPartPreview } from "./part-preview.js";
import { PART_SHAPE_DEFAULTS, validatePartShapes } from "./part-shapes.js";
import { validateModelPose } from "./model-pose-data.js";
import { createPoseEditor } from "./pose-editor.js";

export const SNOWMAN_SAMPLE_ID = "sample-snowman-parts-v1";
const snowmanClip = "Idle Head Sway";

export function snowmanSampleAsset(project) {
  const original = project.assets.find((asset) =>
    asset.kind === "glb" && asset.data === snowman && asset.clips?.includes(snowmanClip),
  );
  if (original) return original;
  return {
    id: project.assets.some(({ id }) => id === SNOWMAN_SAMPLE_ID)
      ? crypto.randomUUID()
      : SNOWMAN_SAMPLE_ID,
    name: "Người tuyết · Mẫu chỉnh bộ phận",
    kind: "glb",
    clips: [snowmanClip],
    durations: [4],
    data: snowman,
  };
}

export function addSnowmanSample(project, scene, { position } = {}) {
  const asset = snowmanSampleAsset(project);
  if (!project.assets.includes(asset)) project.assets.push(asset);
  const object = {
    id: crypto.randomUUID(),
    asset: asset.id,
    name: asset.name,
    p: [...(position ?? (scene.interiorTemplate ? [-1.05, 0.025, 0.82] : [0, 0, 0]))],
    r: [0, 15, 0],
    s: [1, 1, 1],
    clip: snowmanClip,
    speed: 1,
    loop: true,
    visible: true,
  };
  scene.objects.push(object);
  return object;
}

const axes = ["x", "y", "z"];
const alternateAxis = (axis) => axis === "z" ? "y" : "z";
const number = (value, fallback) => Number.isFinite(value) ? value : fallback;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const cleanName = (name) => (name ?? "").replaceAll("_", " ").trim();
const validPoint = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

function element(tag, text, parent, attributes = {}) {
  const item = document.createElement(tag);
  if (text != null) item.textContent = text;
  for (const [key, value] of Object.entries(attributes)) item.setAttribute(key, value);
  parent?.append(item);
  return item;
}

function labelControl(parent, text, tag = "select") {
  const label = element("label", text, parent, { class: "vnField part-editor-field" });
  return element(tag, null, label, { "aria-label": text });
}

function addOptions(select, items) {
  for (const [value, text] of items) select.add(new Option(text, value));
}

function button(parent, text, name, className = "outline") {
  return element("button", text, parent, {
    type: "button",
    class: className,
    "data-parts-action": name,
  });
}

function defaultShape(part) {
  const extent = part.size ?? [1, 1, 1];
  const primary = /\bhat\b/i.test(cleanName(part.name)) ? "y" : (axes[extent.indexOf(Math.max(...extent))] ?? "z");
  return {
    ...PART_SHAPE_DEFAULTS,
    path: part.path,
    axis: primary,
    bendAxis: alternateAxis(primary),
  };
}

function makeRegion(part, anchor, fraction) {
  return {
    center: validPoint(anchor) ? [...anchor] : [...(part.center ?? [0, 0, 0])],
    size: (part.size ?? [1, 1, 1]).map((extent) => Math.max(extent * fraction, 0.0001)),
  };
}

function regionPercent(part, region) {
  const extent = part.size ?? [1, 1, 1];
  const primary = extent.indexOf(Math.max(...extent));
  return region && extent[primary] > 0
    ? Math.round(clamp(region.size[primary] / extent[primary] * 100, 1, 200))
    : 65;
}

const minimumRegionSize = (part, axis) => Math.max(0.0001, (part?.size?.[axis] ?? 0) * 0.001);

function scaleRegion(part, region, anchor, fraction) {
  if (!region) return makeRegion(part, anchor, fraction);
  const primary = part.size.indexOf(Math.max(...part.size));
  const scale = part.size[primary] * fraction / region.size[primary];
  return {
    ...region,
    size: region.size.map((value, axis) => Math.max(value * scale, minimumRegionSize(part, axis))),
  };
}

export function editModelParts(project, scene, object, {
  modal, onApplied, error, world, createPreview = createPartPreview, validate, keyframe,
} = {}) {
  const asset = project.assets.find((candidate) => candidate.id === object?.asset);
  if (asset?.kind !== "glb") {
    error?.(Error("Chọn một đối tượng GLB để chỉnh bộ phận."));
    return false;
  }
  if (!modal) return false;
  const original = structuredClone(Array.isArray(object.partShapes) ? object.partShapes : []);
  const originalPose = structuredClone(object.modelPose ?? null);
  const openPreview = keyframe ? createPreview || createPartPreview : createPreview;
  const sampledPose = structuredClone(keyframe?.sampledPose === undefined
    ? world?.items?.get(object.id)?.sampledPose
    : keyframe.sampledPose);
  let draft = structuredClone(original);
  let draftPose = structuredClone(keyframe ? keyframe.pose ?? null : originalPose);
  let preview, selectedPath, activeGesture, pointerGesture, poseEditor;
  let parts = [];
  let mode = "shape";
  let closed = false, committed = false;
  const undo = [], redo = [];
  const points = new Map();

  const time = keyframe && new Intl.NumberFormat("vi", { maximumFractionDigits: 3 }).format(keyframe.time);
  const title = keyframe ? "Tư thế tại " + time + " s" : "Chỉnh bộ phận";
  modal(title + " · " + object.name, '<div class="part-editor" id="modelPartsEditor"></div>');
  const root = document.getElementById("modelPartsEditor");
  const dialog = root.closest("dialog");
  dialog?.classList.add("part-editor-modal");

  const body = element("div", null, root, { class: "part-editor-body" });
  const view = element("div", null, body, { class: "part-editor-view" });
  const viewport = element("div", null, view, {
    class: "part-editor-viewport",
    "aria-label": "Xem thử mô hình GLB", tabindex: "0",
  });
  const viewBar = element("div", null, view, { class: "part-editor-viewbar" });
  const help = element("p", "Nhấn vào bộ phận để chọn. Kéo để xoay và cuộn để thu phóng.", viewBar);
  const closeUp = button(viewBar, "Cận bộ phận", "closeup");
  const reframe = button(viewBar, "Đặt lại góc nhìn", "reframe");
  const motion = button(viewBar, "Phát động tác", "motion");
  motion.hidden = true;
  reframe.hidden = true;
  const panel = element("div", null, body, { class: "part-editor-panel" });
  const modeBar = element("div", null, panel, { class: "part-editor-modes", role: "group", "aria-label": "Chế độ chỉnh mô hình" });
  modeBar.hidden = !!keyframe;
  const shapeMode = button(modeBar, "Bộ phận", "shape");
  const poseMode = button(modeBar, "Tư thế", "pose");
  shapeMode.setAttribute("aria-pressed", "true");
  poseMode.setAttribute("aria-pressed", "false");
  const picker = labelControl(panel, "Bộ phận của mô hình");
  picker.disabled = true;
  const info = element("p", "", panel, { class: "part-editor-meta", role: "status" });
  const controls = element("fieldset", null, panel, { class: "part-editor-fields" });
  controls.disabled = true;
  const pickMode = labelControl(controls, "Khi bấm trên mô hình");
  addOptions(pickMode, [["mesh","Chọn mesh"],["spot","Khoanh vùng nhỏ"],["joint","Theo trọng số xương"]]);
  const pickNote = element("p", "", controls, {class:"part-editor-meta", role:"status"});
  const axisControls = element("div", null, controls, { class: "part-editor-axes" });
  const axis = labelControl(axisControls, "Trục chính");
  addOptions(axis, axes.map((axis) => [axis, axis.toUpperCase()]));
  const bendAxis = labelControl(axisControls, "Hướng uốn");
  addOptions(bendAxis, axes.map((axis) => [axis, axis.toUpperCase()]));
  const direction = labelControl(axisControls, "Đầu tác động");
  addOptions(direction, [["1","Đầu dương"],["-1","Đầu âm"]]);
  const sliders = element("div", null, controls, { class: "part-editor-sliders" });

  function continuous(parent, title, { min, max, step, apply }) {
    const wrapper = element("div", null, parent, { class: "part-editor-slider" });
    const label = element("label", title, wrapper);
    const slider = element("input", null, label, {
      type: "range", min, max, step, "aria-label": title,
    });
    const value = element("input", null, wrapper, {
      type: "number", min, max, step, "aria-label": title + " dạng số",
    });
    const update = (event) => {
      const control = event.currentTarget;
      if (!Number.isFinite(control.valueAsNumber)) return;
      const next = clamp(control.valueAsNumber, min, max);
      if (control === slider) value.value = next;
      else slider.value = next;
      mutate(control, (operation) => apply(operation, next));
    };
    for (const input of [slider, value]) {
      input.addEventListener("input", update);
      input.addEventListener("change", () => {
        commitGesture();
        sync();
      });
      input.addEventListener("blur", commitGesture);
    }
    return { wrapper, set(n) { slider.value = n; value.value = n; } };
  }

  const bend = continuous(sliders, "Góc uốn (độ)", {
    min: -175, max: 175, step: 1, apply: (shape, value) => { shape.bend = value; },
  });
  const length = continuous(sliders, "Hệ số chiều dài", {
    min: 0.05, max: 8, step: 0.01, apply: (shape, value) => { shape.length = value; },
  });
  const straighten = continuous(sliders, "Nắn thẳng (%)", {
    min: 0, max: 100, step: 1, apply: (shape, value) => { shape.straighten = value / 100; },
  });
  const region = labelControl(controls, "Phạm vi tác động");
  addOptions(region, [["whole","Toàn bộ mesh"],["spot","Quanh điểm chọn"]]);
  const extent = continuous(controls, "Kích thước vùng (%)", {
    min: 1, max: 200, step: 1, apply: (shape, value) => {
      shape.region = scaleRegion(part(), shape.region, points.get(selectedPath), value / 100);
    },
  });
  const feather = continuous(controls, "Mềm biên (%)", {
    min: 0, max: 49, step: 1, apply: (shape, value) => {
      if (shape.region) shape.region.falloff = value / 100;
    },
  });
  const regionCoordinates = element("div", null, controls, { class: "part-region-coordinates" });
  const coordinates = ["center", "size"].flatMap((field) => axes.map((axis, index) => {
    const title = (field === "center" ? "Tâm " : "Cạnh ") + axis.toUpperCase();
    const input = labelControl(regionCoordinates, title, "input");
    input.type = "number";
    input.step = "any";
    input.addEventListener("input", () => {
      const value = input.valueAsNumber;
      if (!Number.isFinite(value) || (field === "size" && value <= 0)) return;
      mutate(input, (operation) => {
        operation.region[field][index] = field === "size" ? Math.max(value, minimumRegionSize(part(), index)) : value;
      });
    });
    input.addEventListener("change", () => {
      commitGesture();
      sync();
    });
    input.addEventListener("blur", commitGesture);
    return { input, field, index };
  }));
  extent.wrapper.hidden = true;
  const regionHelp = element("p", "Màu xanh đánh dấu đỉnh chịu tác động. Kéo dấu ✥ để dời tâm hoặc kéo X, Y, Z để đổi kích thước theo trục.", controls, { class: "part-editor-meta" });
  regionHelp.hidden = true;
  const reset = button(controls, "Đặt lại bộ phận", "reset");
  const poseHost = element("div", null, panel, { hidden: "" });
  const status = element("p", "Đang nạp mô hình…", root, { role: "status", class: "part-editor-status" });
  const footer = element("div", null, root, { class: "dialogActions part-editor-footer" });
  const historyControls = element("div", null, footer, {
    class: "part-editor-history", role: "group", "aria-label": "Lịch sử chỉnh sửa",
  });
  const undoButton = button(historyControls, "Hoàn tác", "undo");
  const redoButton = button(historyControls, "Làm lại", "redo");
  undoButton.title = "⌘Z / Ctrl+Z";
  undoButton.setAttribute("aria-keyshortcuts", "Meta+Z Control+Z");
  redoButton.title = "⌘⇧Z / Ctrl+Shift+Z / Ctrl+Y";
  redoButton.setAttribute("aria-keyshortcuts", "Meta+Shift+Z Control+Shift+Z Control+Y");
  const cancelButton = button(footer, "Hủy", "cancel");
  const save = button(footer, keyframe ? "Lưu keyframe" : "Lưu bộ phận", "save", "accent");
  undoButton.disabled = redoButton.disabled = save.disabled = true;
  const part = () => parts.find(({ path }) => path === selectedPath);
  const shape = () => draft.find(({ path }) => path === selectedPath);
  const dragRegion = {};

  function changeRegion(next, phase) {
    if (phase === "start") {
      commitGesture();
      pointerGesture = dragRegion;
      syncHistory();
      return;
    }
    if (phase === "cancel") {
      pointerGesture = null;
      cancelGesture(dragRegion);
      return;
    }
    if (phase === "change" || phase === "step") {
      if (mode === "pose") poseEditor?.changeRegion(next, dragRegion);
      else mutate(dragRegion, (operation) => { operation.region = next; });
      sync();
    }
    if (phase !== "change") {
      pointerGesture = null;
      commitGesture();
    }
  }

  function changeJoint(phase, handle, token, delta) {
    if (phase === "start") pointerGesture = token;
    if (phase === "end" || phase === "cancel") pointerGesture = null;
    poseEditor?.changeJoint(phase, handle, token, delta);
    syncHistory();
  }

  function highlight() {
    const activeRegion = mode === "pose" ? poseEditor?.region() : shape()?.region;
    const activePath = mode === "shape" || activeRegion ? selectedPath : undefined;
    preview?.highlightPart?.(object.id, activePath, activeRegion, {
      onChange: changeRegion,
      minSize: axes.map((axis, index) => minimumRegionSize(part(), index)),
    });
    const poseModeActive = mode === "pose";
    const handles = poseModeActive ? poseEditor?.jointHandles() : undefined;
    preview?.highlightJoint?.(
      object.id,
      poseModeActive ? poseEditor?.joint() : null,
      poseModeActive ? { handles, change: changeJoint } : undefined,
    );
    const hint = !openPreview
      ? "Bản xem thử cập nhật trên khung 3D của scene."
      : !poseModeActive
        ? "Nhấn vào bộ phận để chọn. Kéo để xoay và cuộn để thu phóng."
        : handles?.length
          ? "Kéo tay nắm ở hông hoặc gối để đổi tư thế. Kéo ngoài tay nắm để xoay góc nhìn."
          : "Chọn khớp hoặc vùng mesh. Kéo ngoài vùng chọn để xoay góc nhìn.";
    if (help.textContent !== hint) help.textContent = hint;
  }

  function synchronizePreview() {
    preview?.applyModelPose?.(object.id, draftPose);
    preview?.applyPartShapes?.(object.id, draft);
    highlight();
  }

  function syncPose() {
    poseEditor?.sync(draftPose, { part: part(), point: points.get(selectedPath) });
  }

  function sync() {
    const selected = part();
    picker.value = selectedPath ?? "";
    picker.disabled = !parts.length;
    controls.disabled = !selected;
    save.disabled = !parts.length || committed;
    syncHistory();
    reset.disabled = !shape();
    syncPose();
    if (!selected) return;
    const operation = shape() ?? defaultShape(selected);
    info.textContent = selected.vertexCount
      ? selected.vertexCount.toLocaleString("vi") + " đỉnh"
      : "";
    axis.value = operation.axis;
    for (const choice of bendAxis.options) choice.disabled = choice.value === axis.value;
    bendAxis.value = operation.bendAxis ?? alternateAxis(operation.axis);
    direction.value = String(operation.direction ?? 1);
    bend.set(number(operation.bend, 0));
    length.set(number(operation.length, 1));
    straighten.set(Math.round(number(operation.straighten, 0) * 100));
    region.value = operation.region ? "spot" : "whole";
    extent.wrapper.hidden = regionHelp.hidden = feather.wrapper.hidden = regionCoordinates.hidden = !operation.region;
    extent.set(regionPercent(selected, operation.region));
    feather.set(Math.round((operation.region?.falloff ?? 0.12) * 100));
    if (operation.region) {
      for (const { input, field, index } of coordinates) {
        input.value = Number(operation.region[field][index].toPrecision(6));
      }
    }
  }

  function snapshot() {
    return structuredClone({ draft, draftPose, selectedPath });
  }

  function syncHistory() {
    const unavailable = committed || !!pointerGesture;
    undoButton.disabled = unavailable || (!undo.length && !activeGesture);
    redoButton.disabled = unavailable || !redo.length || !!activeGesture;
  }

  function beginGesture(token) {
    if (token !== undefined && activeGesture?.token === token) return;
    commitGesture();
    activeGesture = { token, before: snapshot(), value: JSON.stringify([draft, draftPose]) };
    syncHistory();
  }

  function commitGesture() {
    const entry = activeGesture;
    activeGesture = null;
    if (entry && entry.value !== JSON.stringify([draft, draftPose])) {
      undo.push(entry.before);
      if (undo.length > 60) undo.shift();
      redo.length = 0;
    }
    syncHistory();
  }

  function restore(state) {
    ({ draft, draftPose, selectedPath } = state);
    sync();
    synchronizePreview();
  }

  function cancelGesture(token) {
    const entry = activeGesture;
    if (entry && entry.token === token) {
      activeGesture = null;
      restore(entry.before);
    } else syncHistory();
  }

  function stepHistory(source, destination) {
    if (committed || pointerGesture) return;
    commitGesture();
    const next = source.pop();
    if (!next) return;
    destination.push(snapshot());
    restore(next);
  }

  function mutate(control, apply) {
    const selected = part();
    if (!selected || committed) return;
    const stored = shape();
    const operation = stored ? structuredClone(stored) : defaultShape(selected);
    apply(operation);
    if (JSON.stringify(operation) === JSON.stringify(stored ?? defaultShape(selected))) return;
    beginGesture(control);
    draft = stored
      ? draft.map((row) => row.path === selectedPath ? operation : row)
      : [...draft, operation];
    reset.disabled = false;
    synchronizePreview();
  }

  function selectPath(path, point, joint) {
    if (!parts.some((entry) => entry.path === path)) return;
    commitGesture();
    const same = selectedPath === path;
    selectedPath = path;
    if (validPoint(point)) {
      points.set(path, point);
      if (mode === "shape" && pickMode.value !== "mesh") {
        const byBone = pickMode.value === "joint" && joint;
        const span = Math.max(...part().size);
        const diameter = Math.max(0.0001, span * (byBone ? 0.46 : 0.12));
        mutate(region, operation => {
          operation.region = {
            center: [...point], size: [diameter,diameter,diameter], falloff: 0.32,
            ...(byBone ? {bone: joint.bone} : {}),
          };
        });
        commitGesture();
        pickNote.textContent = byBone ? "Xương · " + joint.name :
          pickMode.value === "joint" ? "Điểm này chưa có xương. Đã chọn vùng nhỏ." : "Đã chọn vùng quanh điểm bấm.";
      } else if (mode === "shape" && same && shape()?.region) {
        mutate(region, (operation) => {
          operation.region.center = [...point];
        });
        commitGesture();
      }
    }
    sync();
    highlight();
  }

  function setMode(next) {
    if (mode !== next) cancelPointerGesture();
    commitGesture();
    mode = next;
    controls.hidden = mode === "pose";
    poseHost.hidden = mode === "shape";
    shapeMode.setAttribute("aria-pressed", String(mode === "shape"));
    poseMode.setAttribute("aria-pressed", String(mode === "pose"));
    sync();
    highlight();
  }
  shapeMode.onclick = () => setMode("shape");
  poseMode.onclick = () => setMode("pose");
  if (keyframe) setMode("pose");

  for (const [control, change] of [
    [axis, (s) => {
      s.axis = axis.value;
      if (s.axis === s.bendAxis) s.bendAxis = alternateAxis(s.axis);
    }],
    [bendAxis, (s) => { s.bendAxis = bendAxis.value; }],
    [direction, (s) => { s.direction = Number(direction.value); }],
    [region, (s) => {
      if (region.value === "spot") s.region = makeRegion(part(), points.get(selectedPath), 0.65);
      else delete s.region;
    }],
  ]) {
    control.addEventListener("change", () => {
      mutate(control, change);
      commitGesture();
      sync();
    });
  }

  picker.addEventListener("change", () => selectPath(picker.value));
  reset.onclick = () => {
    if (!shape()) return;
    beginGesture();
    draft = draft.filter(({ path }) => path !== selectedPath);
    commitGesture();
    sync();
    synchronizePreview();
  };
  undoButton.onclick = () => stepHistory(undo, redo);
  redoButton.onclick = () => stepHistory(redo, undo);
  cancelButton.onclick = () => dialog?.close();
  closeUp.onclick = () => preview?.reframe?.(object.id, selectedPath);
  reframe.onclick = () => preview?.reframe?.(object.id);
  motion.onclick = () => {
    preview.setPartAnimationPaused(!preview.animationPaused);
    motion.textContent = preview.animationPaused ? "Phát động tác" : "Tạm dừng động tác";
  };

  let down;
  viewport.addEventListener("pointerdown", (event) => {
    down = null;
    if (event.button !== 0) return;
    const regionHandle = event.target.closest("[data-part-region-handle]");
    if (regionHandle) {
      regionHandle.focus({ preventScroll: true });
      return;
    }
    if (event.target.closest("[data-pose-joint-handle]")) return;
    down = [event.clientX, event.clientY];
    viewport.focus({ preventScroll: true });
  }, true);
  viewport.addEventListener("pointerup", (event) => {
    if (!down || event.button !== 0) return;
    const movement = Math.hypot(event.clientX - down[0], event.clientY - down[1]);
    down = null;
    if (movement > 5) return;
    if (mode === "pose" && poseEditor?.selectAt(event.clientX, event.clientY)) return;
    const hit = preview?.pickPart?.(event.clientX, event.clientY, object.id);
    if (hit) selectPath(hit.path, hit.point?.toArray?.() ?? hit.point, hit.joint);
  }, true);
  viewport.addEventListener("pointercancel", () => { down = null; }, true);

  function cancelPointerGesture() {
    if (!pointerGesture) return;
    const region = preview?.regionPreview;
    if (region?.drag) region.endDrag({ pointerId: region.drag.pointer }, true);
    else preview?.finishJointDrag?.("cancel");
  }

  function historyShortcut(event) {
    if (!root.isConnected || event.defaultPrevented || event.isComposing) return;
    if (event.key === "Escape" && pointerGesture) {
      event.preventDefault();
      event.stopPropagation();
      cancelPointerGesture();
      return;
    }
    if (event.altKey || !(event.metaKey || event.ctrlKey) ||
        event.target.closest('textarea, [contenteditable]:not([contenteditable="false"]), input:not([type="range"])')) return;
    const key = event.key.toLowerCase();
    const reverse = key === "z" && !event.shiftKey;
    const forward = (key === "z" && event.shiftKey) ||
      (key === "y" && event.ctrlKey && !event.metaKey && !event.shiftKey);
    if (!reverse && !forward) return;
    event.preventDefault();
    event.stopPropagation();
    if (reverse) stepHistory(undo, redo);
    else stepHistory(redo, undo);
  }
  dialog?.addEventListener("keydown", historyShortcut);
  root.addEventListener("pointercancel", (event) => {
    if (event.target.matches('input[type="range"]') && activeGesture)
      cancelGesture(activeGesture.token);
  });

  const dispose = () => {
    // A close event queued by a previous view can arrive after this dialog was reopened.
    if (dialog.open && root.isConnected) return;
    dialog.removeEventListener("close", dispose);
    dialog.removeEventListener("keydown", historyShortcut);
    closed = true;
    if (!dialog.open || !dialog.querySelector("#modelPartsEditor")) dialog.classList.remove("part-editor-modal");
    poseEditor?.dispose();
    if (openPreview) preview?.dispose?.();
    else {
      preview?.applyModelPose?.(object.id, committed ? object.modelPose ?? null : originalPose);
      preview?.applyPartShapes?.(object.id, committed ? object.partShapes ?? [] : original);
    }
  };
  dialog?.addEventListener("close", dispose);
  save.onclick = async () => {
    if (committed || pointerGesture || !parts.length) return;
    commitGesture();
    const previous = object.partShapes;
    const previousPose = object.modelPose;
    try {
      const candidate = { ...object, partShapes: draft, modelPose: draftPose ?? undefined };
      validateModelPose(candidate);
      committed = save.disabled = cancelButton.disabled = controls.disabled = poseHost.inert = true;
      syncHistory();
      if (keyframe) {
        await keyframe.onSave(structuredClone(draftPose));
      } else {
        validatePartShapes(candidate);
        validate?.(candidate);
        if (draft.length) object.partShapes = structuredClone(draft);
        else delete object.partShapes;
        if (draftPose) object.modelPose = structuredClone(draftPose);
        else delete object.modelPose;
        await onApplied?.(object);
      }
      dialog?.close();
    } catch (cause) {
      if (!keyframe) {
        if (previous === undefined) delete object.partShapes;
        else object.partShapes = previous;
        if (previousPose === undefined) delete object.modelPose;
        else object.modelPose = previousPose;
      }
      committed = cancelButton.disabled = poseHost.inert = false;
      sync();
      status.textContent = cause?.message || "Không thể lưu thay đổi.";
      error?.(cause);
    }
  };

  Promise.resolve().then(async () => {
    const previewObject = keyframe ? { ...object, modelPose: draftPose ?? undefined } : object;
    preview = openPreview
      ? await openPreview({ host: viewport, project, scene, object: structuredClone(previewObject), sampledPose })
      : world;
    if (closed) {
      if (openPreview) preview?.dispose?.();
      return;
    }
    parts = preview?.listParts?.(object.id) ?? [];
    const sorted = [...parts].sort((left, right) => cleanName(left.name).localeCompare(cleanName(right.name)));
    addOptions(picker, sorted.map((part) => [part.path, cleanName(part.name) || part.path]));
    const samplePart = asset.clips?.includes(snowmanClip)
      ? sorted.find((part) => /carrot nose/i.test(cleanName(part.name)))
      : undefined;
    const largestPart = sorted.reduce((largest, part) =>
      !largest || part.vertexCount > largest.vertexCount ? part : largest, undefined);
    if (!samplePart && largestPart?.vertexCount > 10000) pickMode.value = "spot";
    const regionPart = keyframe
      ? sorted.find((part) => draftPose?.regions?.some(({ path }) => path === part.path))
      : undefined;
    selectedPath = (regionPart ?? sorted.find((part) => draft.some(({ path }) => path === part.path))
      ?? samplePart ?? largestPart)?.path;
    poseEditor = createPoseEditor({
      host: poseHost, object, preview,
      onChange(pose, gesture) {
        if (committed) return;
        if (JSON.stringify(draftPose) === JSON.stringify(pose)) return;
        beginGesture(gesture);
        draftPose = pose;
        synchronizePreview();
      },
      onCommitGesture: commitGesture,
      onCancelGesture: cancelGesture,
      onSelection: highlight,
    });
    reframe.hidden = typeof preview?.reframe !== "function";
    motion.hidden = !!keyframe || !preview?.items?.get(object.id)?.previewAction || typeof preview?.setPartAnimationPaused !== "function";
    status.textContent = parts.length ? "" : "Mô hình này chưa có mesh để chỉnh.";
    sync();
    synchronizePreview();
    if (parts.length) picker.focus();
  }).catch((cause) => {
    if (!closed) {
      status.textContent = cause?.message || "Không thể nạp mô hình.";
      error?.(cause);
    }
  });
  return true;
}
