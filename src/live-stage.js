import { Plane, Vector3 } from "three";
import { storySceneOutcomeOptions } from "./story-model.js";
import {
  parseSceneResult,
  sceneOutcomes,
  sceneResultValue,
  setSceneResult,
} from "./scene-routes.js";

export function attachLiveDrag(
  world,
  { enabled, selectable, inspect, drop, mode },
) {
  const canvas = world.renderer.domElement;
  const plane = new Plane(new Vector3(0, 1, 0));
  let gesture;
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (!enabled() || event.button !== 0 || !event.isPrimary) return;
      const item = world.itemAt(event, true);
      if (!item || !selectable(item)) return;
      event.stopImmediatePropagation();
      const rect = canvas.getBoundingClientRect();
      const origin = item.node.position.clone(),
        pixel = origin.clone().project(world.cam);
      gesture = {
        item,
        origin,
        startYaw: item.node.rotation.y,
        startScale: item.node.scale.clone(),
        mode: event.shiftKey ? "height" : mode?.() || "screen",
        right: new Vector3()
          .setFromMatrixColumn(world.cam.matrixWorld, 0)
          .setY(0)
          .normalize(),
        units:
          (2 *
            Math.max(
              0.01,
              -origin.clone().applyMatrix4(world.cam.matrixWorldInverse).z,
            ) *
            Math.tan((world.cam.getEffectiveFOV() * Math.PI) / 360)) /
          Math.max(rect.height, 1),
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        offsetX: rect.left + ((pixel.x + 1) * rect.width) / 2 - event.clientX,
        offsetY: rect.top + ((1 - pixel.y) * rect.height) / 2 - event.clientY,
        moved: false,
      };
      plane.constant = -origin.y;
      canvas.setPointerCapture(event.pointerId);
    },
    true,
  );
  canvas.addEventListener(
    "pointermove",
    (event) => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const g = gesture;
      if (!g.moved && Math.hypot(event.clientX - g.x, event.clientY - g.y) < 5)
        return;
      g.moved = true;
      if (g.mode === "turn") {
        g.item.node.rotation.y = g.startYaw + (event.clientX - g.x) * Math.PI / 180;
        return;
      }
      if (g.mode === "resize") {
        const factor = Math.pow(2, Math.max(-6, Math.min(6, (g.y - event.clientY) / 140)));
        const base = Math.abs(g.startScale.y) || 1;
        const limited = Math.max(Math.min(base, 0.02), Math.min(Math.max(base, 50), base * factor));
        g.item.node.scale.copy(g.startScale).multiplyScalar(limited / base);
        return;
      }
      let dest;
      if (g.mode === "floor") {
        world.pointer({
          clientX: event.clientX + g.offsetX,
          clientY: event.clientY + g.offsetY,
        });
        dest = world.ray.ray.intersectPlane(plane, new Vector3());
        if (!dest) return;
      } else {
        dest = g.origin.clone();
        if (g.mode === "screen")
          dest.addScaledVector(g.right, (event.clientX - g.x) * g.units);
        dest.y -= (event.clientY - g.y) * g.units;
      }
      if (world.interior && g.mode === "floor") {
        dest.x = Math.max(-3.48, Math.min(3.48, dest.x));
        dest.z = Math.max(-2.78, Math.min(2.78, dest.z));
      }
      g.item.node.position.copy(dest);
    },
    true,
  );
  function finish(event) {
    if (!gesture || gesture.id !== event.pointerId) return;
    const g = gesture;
    gesture = null;
    event.stopImmediatePropagation();
    if (canvas.hasPointerCapture(event.pointerId))
      canvas.releasePointerCapture(event.pointerId);
    if (event.type === "pointercancel" || !enabled()) {
      g.item.node.position.copy(g.origin);
      g.item.node.rotation.y = g.startYaw;
      g.item.node.scale.copy(g.startScale);
    } else if (!g.moved) inspect(g.item);
    else if (g.mode === "turn") drop(g.item, { yaw: g.item.node.rotation.y * 180 / Math.PI });
    else if (g.mode === "resize") drop(g.item, { scale: g.item.node.scale.y });
    else {
      const { x, y, z } = g.item.node.position;
      drop(g.item, { x, y, z });
    }
  }
  canvas.addEventListener("pointerup", finish, true);
  canvas.addEventListener("pointercancel", finish, true);
}

export function editActorPose({
  name,
  clips,
  pose,
  model,
  models,
  onApply,
  onCamera,
  onParts,
  onTimeline,
  modal,
}) {
  modal(
    "Dàn nhân vật · " + name,
    '<div id="liveCastForm" class="live-cast-form"></div>',
  );
  const root = document.getElementById("liveCastForm"),
    form = document.createElement("div");
  root.append(form);
  function control(label, input) {
    const wrap = document.createElement("label");
    wrap.textContent = label;
    input.setAttribute("aria-label", label);
    wrap.append(input);
    form.append(wrap);
    return input;
  }
  function select(label, rows, value) {
    const node = document.createElement("select");
    for (const [id, name] of rows) node.add(new Option(name, id));
    node.value = value;
    return control(label, node);
  }
  const modelSelect =
    models &&
    select(
      "Mô hình trong phòng",
      models.map((a) => [a.id, a.name]),
      model,
    );
  const motion = select("Hoạt ảnh", [], "");
  function animationOptions(list, current) {
    motion.replaceChildren(new Option("Đứng yên", ""));
    for (const clip of list) motion.add(new Option(clip, clip));
    motion.value = list.includes(current) ? current : "";
  }
  animationOptions(clips, pose.anim);
  if (modelSelect)
    modelSelect.onchange = () => {
      const list = models.find((a) => a.id === modelSelect.value)?.clips || [];
      animationOptions(list, list[0]);
    };
  const fields = {};
  for (const [key, label, min, max, step] of [
    ["x", "Vị trí X", -1000, 1000, 0.01],
    ["y", "Độ cao", -1000, 1000, 0.01],
    ["z", "Vị trí Z", -1000, 1000, 0.01],
    ["yaw", "Hướng xoay (°)", -360, 360, 1],
    ["scale", "Tỉ lệ", 0.02, 50, 0.01],
    ["speed", "Tốc độ hoạt ảnh", 0.05, 8, 0.05],
  ]) {
    const input = document.createElement("input");
    Object.assign(input, {
      type: "number",
      min,
      max,
      step: "any",
      value: Number(pose[key] ?? 1).toFixed(3),
      required: true,
    });
    fields[key] = control(label, input);
  }
  const actions = document.createElement("div");
  actions.className = "dialogActions";
  const cancel = document.createElement("button"),
    apply = document.createElement("button");
  cancel.type = apply.type = "button";
  cancel.textContent = "Hủy";
  apply.textContent = "Lưu dàn cảnh";
  apply.className = "accent";
  cancel.onclick = () => root.closest("dialog").close();
  apply.onclick = () => {
    if (!Object.values(fields).every((el) => el.reportValidity())) return;
    const next = Object.fromEntries(
      Object.entries(fields).map(([key, input]) => [key, input.valueAsNumber]),
    );
    onApply({
      ...next,
      anim: motion.value,
      ...(modelSelect ? { model: modelSelect.value } : {}),
    });
    root.closest("dialog").close();
  };
  const tools = document.createElement("div");
  tools.className = "row live-asset-shortcuts";
  for (const [id, title, open] of [
    ["liveEditCamera", "Camera vào cảnh", onCamera],
    ["liveEditParts", "Chỉnh hình bộ phận", onParts],
    ["liveEditTimeline", "Timeline đa asset", onTimeline],
  ]) {
    if (!open) continue;
    const b = document.createElement("button");
    b.type = "button";
    b.id = id;
    b.className = "outline";
    b.textContent = title;
    b.onclick = open;
    tools.append(b);
  }
  form.addEventListener("input", () => {
    for (const b of tools.children) {
      b.disabled = true;
      b.title = "Lưu dàn cảnh để dùng các thay đổi vừa nhập.";
    }
  });
  root.append(tools);
  actions.append(cancel, apply);
  root.append(actions);
}

export function editStoryLine(project, id, { modal, applied, sceneNode }) {
  const node = project.story.nodes.find((n) => n.id === id);
  if (!node) return;
  modal(
    "Sửa màn truyện",
    '<div id="editStoryLine" class="live-cast-form"></div>',
  );
  const root = document.getElementById("editStoryLine");
  function field(label, el, parent = root) {
    const group = document.createElement("label");
    group.textContent = label;
    group.append(el);
    parent.append(group);
    return el;
  }
  const text = field("Nội dung", document.createElement("textarea"));
  text.value = node.text ?? "";
  const rows = (
    node.type === "choice"
      ? node.choices
      : node.type === "explore"
        ? node.spots
        : [node]
  ).map((row, i) => {
    const nextKey = row === node ? "next" : "to";
    const current =
      node.type === "scene"
        ? node
        : project.story.nodes.find(
            (candidate) =>
              candidate.id === row[nextKey] && candidate.type === "scene",
          );
    const block = document.createElement("div");
    block.className = "live-cast-form";
    root.append(block);
    const label =
      row === node
        ? null
        : field("Lựa chọn " + (i + 1), document.createElement("input"), block);
    if (label) label.value = row.label;
    const select = field(
      "Scene chơi sau khi chọn",
      document.createElement("select"),
      block,
    );
    select.add(new Option("Giữ nhánh hiện tại", ""));
    for (const sc of project.scenes) select.add(new Option(sc.name, sc.id));
    select.value = current?.sceneId || "";
    if (row === node && node.type === "scene") select.disabled = true;
    const outcomes = Object.fromEntries(
      sceneOutcomes.map((outcome) => [
        outcome,
        field(
          outcome === "success" ? "Khi thắng" : "Khi thua",
          document.createElement("select"),
          block,
        ),
      ]),
    );
    function refresh() {
      for (const [outcome, input] of Object.entries(outcomes)) {
        const value = input.options.length
          ? input.value
          : sceneResultValue(current?.sceneResult?.[outcome]);
        input.replaceChildren();
        input.disabled = !select.value;
        for (const [key, text] of storySceneOutcomeOptions(
          project,
          {
            id: current?.id,
            sceneId: select.value,
          },
          outcome,
        ))
          input.add(new Option(text, key));
        input.value = [...input.options].some((entry) => entry.value === value)
          ? value
          : "";
      }
    }
    select.onchange = refresh;
    refresh();
    return { row, label, select, outcomes, current, nextKey };
  });
  const save = document.createElement("button");
  save.type = "button";
  save.className = "accent";
  save.textContent = "Lưu màn truyện";
  root.append(save);
  save.onclick = () => {
    node.text = text.value;
    for (const { row, label, select, outcomes, current, nextKey } of rows) {
      if (label) row.label = label.value.trim() || row.label;
      if (!select.value) continue;
      const scene = project.scenes.find((x) => x.id === select.value);
      if (!scene) continue;
      let linked = current;
      if (linked?.sceneId !== scene.id) {
        linked = sceneNode("scene", scene.name, scene.id);
        linked.next = current?.next ?? (row[nextKey] || "");
        project.story.nodes.push(linked);
        if (row === node && node.type === "end") node.type = "line";
        row[nextKey] = linked.id;
      }
      for (const [outcome, control] of Object.entries(outcomes))
        setSceneResult(linked, outcome, parseSceneResult(control.value));
    }
    root.closest("dialog").close();
    applied();
  };
}
