import {
  ACESFilmicToneMapping,
  AmbientLight,
  AnimationMixer,
  Box3,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  LoopOnce,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { readEmbeddedGlb } from "./embedded-gltf.js";
import {
  canDragPoseJoint,
  evaluateModelPose,
  jointAdjustmentGuide,
} from "./model-pose.js";
import { installPartEditing } from "./part-shapes.js";
import { PartRegionPreview } from "./part-region-preview.js";

export function releaseModel(root) {
  const geometries = new Set(),
    materials = new Set(),
    textures = new Set();
  root.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    for (const m of [o.material].flat().filter(Boolean)) {
      materials.add(m);
      for (const v of Object.values(m)) if (v?.isTexture) textures.add(v);
    }
    o.skeleton?.dispose();
  });
  for (const t of textures) t.dispose();
  for (const m of materials) m.dispose();
  for (const g of geometries) g.dispose();
}

export class PartPreviewWorld {
  constructor(host) {
    this.host = host;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.toneMapping = ACESFilmicToneMapping;
    host.append(this.renderer.domElement);
    this.scene = new Scene();
    this.scene.background = new Color(0x28323c);
    this.cam = new PerspectiveCamera(43, 1, 0.01, 2000);
    this.cam.position.set(2.4, 1.6, 4.3);
    this.orbit = new OrbitControls(this.cam, this.renderer.domElement);
    this.orbit.target.set(0, 1, 0);
    this.scene.add(
      new HemisphereLight(0xfffaf0, 0xa9b5c9, 2.1),
      new AmbientLight(0xffffff, 0.65),
    );
    for (const [color, intensity, p] of [
      [0xffe6c6, 2.7, [3, 5, 4]],
      [0xa5cdff, 2, [-2, 3, -4]],
    ]) {
      const light = new DirectionalLight(color, intensity);
      light.position.set(...p);
      this.scene.add(light);
    }
    this.root = new Group();
    this.scene.add(this.root);
    this.items = new Map();
    this.animationPaused = true;
    this.regionPreview = new PartRegionPreview(this);
    this.jointHandles = new Map();
    this.jointMarker = document.createElement("span");
    this.jointMarker.className = "part-pose-joint-marker";
    this.jointMarker.hidden = true;
    this.jointMarker.setAttribute("aria-hidden", "true");
    host.append(this.jointMarker);
    const syncSize = () => {
      const { width, height } = host.getBoundingClientRect();
      if (width < 1 || height < 1) return;
      this.renderer.setSize(width, height, false);
      this.cam.aspect = width / height;
      this.cam.updateProjectionMatrix();
    };
    this.resize = new ResizeObserver(syncSize);
    this.resize.observe(host);
    syncSize();
    this.time = 0;
    this.last = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const dt = document.hidden
        ? 0
        : Math.min(0.15, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.time += dt;
      this.onFrame?.(dt);
      for (const item of this.items.values()) {
        evaluateModelPose(item, () => {
          if (!this.animationPaused) item.mixer?.update(dt);
        });
      }
      if (this.orbit.enabled) this.orbit.update();
      this.scene.updateMatrixWorld(true);
      this.regionPreview.frame();
      this.frameJointMarker();
      this.renderer.render(this.scene, this.cam);
    });
  }
  async populate(scene, assets, { sampledPose } = {}) {
    const epoch = (this.epoch = (this.epoch || 0) + 1);
    this.clear();
    const byId = new Map(assets.map((a) => [a.id, a]));
    await Promise.all(
      scene.objects.map(async (o) => {
        const a = byId.get(o.asset);
        if (
          a?.kind !== "glb" ||
          typeof a.data !== "string" ||
          !a.data.startsWith("data:")
        )
          return;
        const parsed = await readEmbeddedGlb(a.data);
        if (this.epoch !== epoch || this.disposed) {
          releaseModel(parsed.scene);
          return;
        }
        const model = parsed.scene,
          node = new Group();
        node.add(model);
        node.position.fromArray(o.p);
        node.rotation.set(...o.r.map((v) => (v * Math.PI) / 180));
        node.scale.fromArray(o.s);
        node.visible = o.visible !== false;
        this.root.add(node);
        const mixer = new AnimationMixer(model);
        const sampledClip = parsed.animations.find(
          (clip) => clip.name === sampledPose?.clip,
        );
        const clip =
          sampledClip ?? parsed.animations.find((clip) => clip.name === o.clip);
        let previewAction;
        if (clip) {
          previewAction = mixer.clipAction(clip);
          if (o.loop === false) {
            previewAction.setLoop(LoopOnce, 1);
            previewAction.clampWhenFinished = true;
          }
          previewAction.timeScale = o.speed ?? 1;
          previewAction.time =
            sampledClip && Number.isFinite(sampledPose?.time)
              ? Math.max(0, Math.min(sampledPose.time, clip.duration))
              : 0;
          previewAction.play();
          mixer.update(0);
        }
        const item = {
          o,
          node,
          model,
          mixer,
          previewAction,
          kind: "glb",
          clips: parsed.animations,
        };
        evaluateModelPose(item);
        this.items.set(o.id, item);
      }),
    );
  }
  update(id) {
    this.items.get(id)?.node.updateWorldMatrix(true, true);
  }
  highlightPart(id, path, region, options) {
    this.regionPreview.update(
      path ? (this.inspectPartMesh(id, path) ?? {}) : {},
      region,
      options,
    );
  }
  canDragPoseJoint(id, path, adjustment) {
    return canDragPoseJoint(this.items.get(id), path, adjustment);
  }
  highlightJoint(id, path, { handles = [], change } = {}) {
    this.joint = path == null ? null : { id, path };
    if (
      this.jointDrag &&
      !handles.some(({ path }) => path === this.jointDrag.handle.path)
    )
      this.finishJointDrag("cancel");
    for (const [key, control] of this.jointHandles) {
      if (!handles.some(({ path }) => path === key)) {
        control.button.remove();
        this.jointHandles.delete(key);
      }
    }
    for (const handle of handles) {
      const control =
        this.jointHandles.get(handle.path) ?? this.makeJointHandle(handle.path);
      Object.assign(control, { id, handle, change });
      const { button } = control;
      button.dataset.selected = String(path === handle.path);
      button.dataset.direction = handle.direction;
      button.textContent = handle.direction === "vertical" ? "↕" : "↔";
      button.title = handle.label + ". " + handle.hint + ".";
      button.setAttribute("aria-label", handle.label);
      button.setAttribute("aria-description", handle.hint);
      button.setAttribute("aria-orientation", handle.direction);
      button.setAttribute("aria-valuemin", handle.min);
      button.setAttribute("aria-valuemax", handle.max);
      button.setAttribute("aria-valuenow", handle.value);
      button.setAttribute(
        "aria-valuetext",
        handle.value + (handle.direction === "vertical" ? "%" : "°"),
      );
    }
    this.frameJointMarker();
  }
  makeJointHandle(path) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pose-joint-handle";
    button.setAttribute("role", "slider");
    button.dataset.poseJointHandle = path;
    const control = { button };
    this.jointHandles.set(path, control);
    this.host.append(button);
    button.addEventListener("pointerdown", (event) =>
      this.startJointDrag(event, control),
    );
    button.addEventListener("pointermove", (event) =>
      this.moveJointDrag(event),
    );
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
      button.addEventListener(type, (event) => {
        if (this.jointDrag?.pointer !== event.pointerId) return;
        event.preventDefault();
        event.stopPropagation();
        this.finishJointDrag(type === "pointerup" ? "end" : "cancel");
      });
    }
    button.addEventListener("keydown", (event) =>
      this.jointKey(event, control),
    );
    return control;
  }
  startJointDrag(event, { id, handle, change, button }) {
    if (!event.isPrimary || event.button !== 0 || this.jointDrag || !change)
      return;
    const item = this.items.get(id);
    if (!item) return;
    const guide = jointAdjustmentGuide(item, handle.path, handle.adjustment);
    if (!guide) return;
    const rect = this.host.getBoundingClientRect();
    this.cam.updateWorldMatrix(true, false);
    const from = guide.point.clone().project(this.cam);
    const to = guide.point.add(guide.change).project(this.cam);
    const dx = ((to.x - from.x) * rect.width) / 2;
    const dy = ((from.y - to.y) * rect.height) / 2;
    const vertical = handle.direction === "vertical";
    const fallback = vertical ? -1 : handle.side === "left" ? 1 : -1;
    const screen = vertical ? dy : dx;
    const ratio =
      Math.abs(screen) < 0.2
        ? fallback
        : Math.sign(screen) * Math.max(0.75, Math.abs(screen));
    event.preventDefault();
    event.stopPropagation();
    button.focus({ preventScroll: true });
    const token = {};
    this.jointDrag = {
      handle,
      button,
      change,
      token,
      pointer: event.pointerId,
      from: vertical ? event.clientY : event.clientX,
      ratio,
      vertical,
      orbit: this.orbit.enabled,
      animationPaused: this.animationPaused,
    };
    this.orbit.enabled = false;
    this.animationPaused = true;
    button.dataset.dragging = "true";
    button.setPointerCapture(event.pointerId);
    change("start", handle, token);
  }
  moveJointDrag(event) {
    const drag = this.jointDrag;
    if (drag?.pointer !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    const current = drag.vertical ? event.clientY : event.clientX;
    drag.change(
      "move",
      drag.handle,
      drag.token,
      (current - drag.from) / drag.ratio,
    );
  }
  finishJointDrag(phase, notify = true) {
    const drag = this.jointDrag;
    if (!drag) return;
    this.jointDrag = null;
    this.orbit.enabled = drag.orbit;
    this.animationPaused = drag.animationPaused;
    delete drag.button.dataset.dragging;
    if (drag.button.hasPointerCapture(drag.pointer))
      drag.button.releasePointerCapture(drag.pointer);
    if (notify) drag.change(phase, drag.handle, drag.token);
  }
  jointKey(event, { handle, change }) {
    if (event.key === "Escape" && this.jointDrag) {
      event.preventDefault();
      event.stopPropagation();
      this.finishJointDrag("cancel");
      return;
    }
    if (this.jointDrag || !change) return;
    const increment = event.shiftKey ? 5 : 1;
    const deltas = {
      ArrowUp: increment,
      ArrowRight: increment,
      ArrowDown: -increment,
      ArrowLeft: -increment,
      Home: handle.min - handle.value,
      End: handle.max - handle.value,
    };
    if (!Object.hasOwn(deltas, event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const token = {};
    change("start", handle, token);
    change("move", handle, token, deltas[event.key]);
    change("end", handle, token);
  }
  placeJointMarker(button, id, path) {
    const point = this.poseJointPosition?.(id, path);
    if (!point) {
      button.hidden = true;
      return;
    }
    point.project(this.cam);
    button.hidden =
      [point.x, point.y, point.z].some((value) => Math.abs(value) > 1) &&
      this.jointDrag?.button !== button;
    button.style.left = (point.x + 1) * 50 + "%";
    button.style.top = (1 - point.y) * 50 + "%";
  }
  frameJointMarker() {
    this.cam.updateWorldMatrix(true, false);
    for (const { button, id, handle } of this.jointHandles.values())
      this.placeJointMarker(button, id, handle.path);
    if (this.joint && !this.jointHandles.has(this.joint.path))
      this.placeJointMarker(this.jointMarker, this.joint.id, this.joint.path);
    else this.jointMarker.hidden = true;
  }
  setPartAnimationPaused(paused) {
    const previous = this.animationPaused;
    this.animationPaused = paused;
    return previous;
  }
  frameObject(id) {
    const item = this.items.get(id);
    if (!item) return;
    const box = new Box3().setFromObject(item.node, true);
    this.frameBounds(box);
  }
  frameBounds(box) {
    if (!box || box.isEmpty()) return;
    const target = box.getCenter(new Vector3()),
      span = box.getSize(new Vector3());
    const radius = Math.max(0.04, span.length() / 2),
      aspect = Math.max(0.3, this.cam.aspect);
    this.orbit.target.copy(target);
    this.cam.position
      .copy(target)
      .addScaledVector(
        new Vector3(0.65, 0.26, 1).normalize(),
        (radius * 1.15) /
          (Math.sin((this.cam.fov * Math.PI) / 360) * Math.min(1, aspect)),
      );
    this.cam.near = Math.max(0.001, radius / 200);
    this.cam.far = Math.max(100, radius * 150);
    this.cam.updateProjectionMatrix();
    this.orbit.update();
  }
  cameraPose() {
    return {
      eye: this.cam.position.toArray(),
      target: this.orbit.target.toArray(),
      fov: this.cam.fov,
    };
  }
  restoreCamera(pose, { locked = false, interior = false } = {}) {
    this.fixed = locked;
    this.interior = interior;
    this.cam.position.fromArray(pose.eye);
    this.orbit.target.fromArray(pose.target);
    this.cam.fov = pose.fov;
    this.cam.lookAt(this.orbit.target);
    this.cam.updateProjectionMatrix();
    this.orbit.enabled = !locked;
  }
  reframe(id, path) {
    if (path) {
      const box = this.partBounds?.(id, path);
      if (box?.isBox3) return this.frameBounds(box);
    }
    this.frameObject(id);
  }
  clear() {
    this.finishJointDrag("cancel", false);
    this.regionPreview.update();
    this.highlightJoint();
    for (const item of this.items.values()) {
      item.mixer.stopAllAction();
      item.mixer.uncacheRoot(item.model);
      releaseModel(item.node);
    }
    this.items.clear();
    this.root.clear();
  }
  dispose() {
    this.disposed = true;
    this.epoch = (this.epoch || 0) + 1;
    this.renderer.setAnimationLoop(null);
    this.disposePartShapes?.();
    this.clear();
    this.regionPreview.dispose();
    this.jointMarker.remove();
    this.resize.disconnect();
    this.orbit.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
installPartEditing(PartPreviewWorld);

export async function createPartPreview({
  host,
  project,
  object,
  sampledPose,
}) {
  const world = new PartPreviewWorld(host);
  try {
    const isolated = {
      ...object,
      p: [0, 0, 0],
      r: [0, 0, 0],
      s: [1, 1, 1],
      visible: true,
    };
    await world.populate({ objects: [isolated] }, project.assets, {
      sampledPose,
    });
    if (!world.items.has(object.id))
      throw Error("Không đọc được dữ liệu GLB của đối tượng này.");
    world.frameObject(object.id);
    return world;
  } catch (e) {
    world.dispose();
    throw e;
  }
}
