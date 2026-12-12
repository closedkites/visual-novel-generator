import { solveHandContacts } from "./contacts.js";
import { evaluateModelPose, sampleModelPose } from "./model-pose.js";
import { artSrc } from "./story-art.js";
import { roomKinds, buildFurniture } from "./interiors.js";
import { sampleCuts } from "./composition.js";
import { sampleAnimationTrack } from "./timeline.js";
import * as T from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { storyActor } from "./story-actor.js";
import { builtIn } from "./art.js";
import { readEmbeddedGlb } from "./embedded-gltf.js";
import { installDualQuaternionSkinning, setLinearSkinning } from "./dq-skinning.js";
import { modelBounds } from "./bounds.js";
import { faceOnlyClips } from "./humanoid.js";

installDualQuaternionSkinning();
import {
  aimOffset,
  attachFor,
  chainReach,
  pinTarget,
  rigOf,
  solvePins,
} from "./ik-pins.js";
import { gizmoSize, pickRadius } from "./touch.js";
const cache = new WeakMap();
const defaultCamera = { eye: [6.8, 5.45, 8.85], target: [0, 1.1, 0], fov: 35 };
const defaultInteriorCamera = {
  eye: [-2.38, 1.64, 2.64],
  target: [0, 0.99, -1.07],
  fov: 73,
};
// The stock room shell measures 7.2 by 5.8 metres with a 2.96 m ceiling.
// Leave clearance for the trim and the camera's near plane.
const roomEyeBounds = new T.Box3(
  new T.Vector3(-3.35, 0.16, -2.67),
  new T.Vector3(3.35, 2.75, 2.67),
);
const roomTargetBounds = roomEyeBounds.clone().expandByScalar(-0.12);
function load(a) {
  if (!cache.has(a))
    cache.set(
      a,
      readEmbeddedGlb(a.data).then((g) => {
        a.durations = g.animations.map((c) => Math.max(0.00001, c.duration));
        // Clips that only drive blend shapes (facial expressions) carry no
        // bone motion, so they cannot be retargeted onto another skeleton.
        a.faceClips = faceOnlyClips(g.animations, g.scene);
        return g;
      }),
    );
  return cache.get(a);
}
// The parsed model of a GLB asset, shared with every placed copy.
export const parsedGlb = load;
// Large models stay parsed only while a scene shows them. A 100 MB GLB takes
// several hundred MB once parsed, so keeping every model the library ever
// thumbnailed or inspected exhausts a phone's memory.
const KEEP_PARSED = 8 * 1024 * 1024;
export function releaseParsed(a, inUse = false) {
  const p = cache.get(a);
  if (!p || inUse || (a.data?.length || 0) < KEEP_PARSED) return false;
  cache.delete(a);
  p.then((g) =>
    g.scene.traverse((n) => {
      if (!n.isMesh) return;
      n.geometry?.dispose();
      for (const m of [n.material].flat())
        if (m) {
          for (const v of Object.values(m)) if (v?.isTexture) v.dispose();
          m.dispose();
        }
    }),
  ).catch(() => {});
  return true;
}
export async function inspect(a) {
  let g = await load(a);
  return g.animations.map((c) => c.name);
}
// Facial expression layer: a clip that only drives blend shapes loops on
// top of the body clip (their tracks never overlap).
function faceLayer(item, time, deferUpdate = false) {
  const { o, mixer, clips } = item;
  if (!mixer) return;
  const name = o.faceClip && o.faceClip !== item.active ? o.faceClip : null;
  const face = name ? clips.find((c) => c.name === name) : null;
  if (item.faceName !== name || (item.faceAction && !mixer.existingAction(item.faceAction.getClip()))) {
    item.faceAction?.stop();
    item.faceAction = face ? mixer.clipAction(face) : null;
    item.faceName = name;
  }
  const action = item.faceAction;
  if (!action) return;
  if (!action.isScheduled()) {
    action.reset().setLoop(T.LoopRepeat, Infinity).play();
    action.paused = true;
  }
  action.time = (Math.max(0, time) * (o.speed || 1)) % Math.max(1e-4, face.duration);
  if (!deferUpdate) mixer.update(0);
}
function lights(scene) {
  scene.add(new T.HemisphereLight(0xfff4dd, 0x8a9eb5, 2.15));
  const sun = new T.DirectionalLight(0xffe6bf, 3.0);
  sun.position.set(-3, 8, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -8,
    right: 8,
    top: 8,
    bottom: -8,
    far: 30,
  });
  sun.shadow.normalBias = 0.025;
  sun.shadow.bias = -0.00015;
  scene.add(sun);
  const rim = new T.DirectionalLight(0xa7d5fa, 1.45);
  rim.position.set(4, 4, -4);
  scene.add(rim);
}
const illustratedTextures = new WeakMap();
const illustratedQuad = new T.PlaneGeometry(1, 1);
async function illustratedModel(asset, story) {
  const slot = story[asset.artKind].find((a) => a.id === asset.artId);
  if (!slot) throw Error("Thiếu tranh " + asset.name);
  const uri = artSrc(slot);
  let cached = illustratedTextures.get(slot);
  if (!cached || cached.uri !== uri) {
    cached = {
      uri,
      texture: new T.TextureLoader().loadAsync(uri).then((tex) => {
        tex.colorSpace = T.SRGBColorSpace;
        return tex;
      }),
    };
    illustratedTextures.set(slot, cached);
  }
  const map = await cached.texture,
    ratio = map.image.width / map.image.height,
    group = new T.Group();
  const actor = asset.artKind === "characters",
    height = actor ? 1.85 : 3.0;
  const settings = {
    map,
    transparent: true,
    alphaTest: 0.04,
    toneMapped: false,
  };
  const mesh = actor
    ? new T.Sprite(new T.SpriteMaterial(settings))
    : new T.Mesh(
        illustratedQuad,
        new T.MeshBasicMaterial({ ...settings, side: T.DoubleSide }),
      );
  mesh.scale.set(height * ratio, height, 1);
  mesh.position.y = height / 2;
  group.add(mesh);
  return group;
}
export class World {
  constructor(host, callbacks) {
    this.cb = callbacks;
    this.host = host;
    this.items = new Map();
    this.pool = new Map();
    this.epoch = 0;
    this.renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    const r = this.renderer;
    const fullResolution = Math.min(devicePixelRatio, 1.75);
    r.setPixelRatio(fullResolution);
    // Reduce fill cost only while dragging the viewport on a HiDPI display.
    // Leave static previews, screenshots and exported playback at full size.
    if (fullResolution > 1) {
      let timer;
      const restore = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          if (r.getPixelRatio() !== fullResolution) r.setPixelRatio(fullResolution);
        }, 180);
      };
      r.domElement.addEventListener("pointermove", event => {
        if (this.playMode || !event.buttons) return;
        if (r.getPixelRatio() > 1) r.setPixelRatio(1);
        restore();
      }, {capture:true});
    }
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    r.setClearColor(0, 0);
    host.prepend(r.domElement);
    this.scene = new T.Scene();
    lights(this.scene);
    this.fill = new T.DirectionalLight(0xffe5cb, 0.7);
    this.fill.position.set(-2.4, 2.2, 2.6);
    this.fill.visible = false;
    this.scene.add(this.fill);

    this.roomLights = new T.Group();
    const ceiling = new T.SpotLight(0xffe3c0, 18, 12, 1.22, 0.82, 2);
    ceiling.target.position.set(-0.35, 0.15, -0.6);
    ceiling.position.set(0.2, 2.52, 0.8);
    ceiling.castShadow = true;
    ceiling.shadow.mapSize.set(512, 512);
    ceiling.shadow.normalBias = 0.024;
    ceiling.shadow.bias = -0.0003;
    const windowFill = new T.SpotLight(0xd3e6fb, 12, 11, 1.08, 0.8, 2);
    windowFill.target.position.set(0.6, 0.5, -0.3);
    windowFill.position.set(-2.7, 1.95, -0.45);
    this.roomLights.add(ceiling, ceiling.target, windowFill, windowFill.target);
    this.roomLights.visible = false;
    this.scene.add(this.roomLights);
    this.root = new T.Group();
    this.scene.add(this.root);
    const ground = new T.Mesh(
      new T.PlaneGeometry(200, 200),
      new T.MeshStandardMaterial({ color: 0x28313a, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.024;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.grid = new T.GridHelper(100, 100, 0x64747e, 0x53606a);
    this.grid.position.y = -0.017;
    this.scene.add(this.grid);
    this.scene.fog = new T.FogExp2(0x303a42, 0.04);
    this.cam = new T.PerspectiveCamera(35, 1, 0.03, 600);
    this.orbit = new OrbitControls(this.cam, r.domElement);
    this.orbit.maxDistance = 150;
    this.roomRay = new T.Ray();
    this.roomLimit = new T.Vector3();
    this.orbit.addEventListener("change", () => this.keepCameraInRoom());
    this.transform = new TransformControls(this.cam, r.domElement);
    this.transform.setSize(gizmoSize(0.69));
    this.scene.add(this.transform.getHelper());
    this.transform.addEventListener("dragging-changed", (e) => {
      this.orbit.enabled = !this.fixed && !e.value;
      if (!e.value) this.cb.change();
    });
    this.transform.addEventListener("objectChange", () => {
      let item = this.items.get(this.selected);
      if (!item) return;
      let m = item.node,
        o = item.o;
      o.p = m.position.toArray();
      o.r = [m.rotation.x, m.rotation.y, m.rotation.z].map(
        T.MathUtils.radToDeg,
      );
      o.s = m.scale.toArray();
      this.cb.transform();
    });
    this.ray = new T.Raycaster();
    let down;
    r.domElement.addEventListener("pointerdown", (e) => {
      down = [e.clientX, e.clientY, !!this.transform.axis];
    });
    r.domElement.addEventListener("pointerup", (e) => {
      if (
        !down ||
        down[2] ||
        e.button !== 0 ||
        Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4
      )
        return;
      if (this.playMode) {
        this.cb.hit(e);
        return;
      }
      const item = this.itemAt(e, true);
      if (item) this.cb.select(item.o.id);
    });
    this.installPoseTool();
    this.restoreCamera();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
  }
  daylight(shift) {
    const looks = [
      { sky: 0xffecd3, sun: 0xffddad, exposure: 1.06, daylight: 1 },
      { sky: 0xfff1db, sun: 0xffcf94, exposure: 1.02, daylight: 0.93 },
      { sky: 0xc8cce4, sun: 0xffaa80, exposure: 0.91, daylight: 0.53 },
      { sky: 0xa5bad4, sun: 0xffdbac, exposure: 0.76, daylight: 0.24 },
    ];
    const look = looks[shift],
      w = this;
    for (const l of w.scene.children) {
      if (l === this.fill || (!l.isHemisphereLight && !l.isDirectionalLight))
        continue;
      l.userData.natural ??= { color: l.color.getHex(), power: l.intensity };
      l.color.setHex(
        look
          ? l.isHemisphereLight
            ? look.sky
            : look.sun
          : l.userData.natural.color,
      );
      l.intensity =
        l.userData.natural.power *
        (look
          ? l.isHemisphereLight
            ? 0.6 + look.daylight * 0.4
            : look.daylight
          : 1);
    }
    this.fill.visible = Boolean(look);
    this.fill.intensity = look ? 0.55 + look.daylight * 0.25 : 0;
    w.renderer.toneMappingExposure = look?.exposure ?? (w.interior ? 1.05 : 1);
  }
  resize() {
    let w = this.host.clientWidth,
      h = this.host.clientHeight;
    if (w && h) {
      this.renderer.setSize(w, h, false);
      this.cam.aspect = w / h;
      if (this.fitAspect)
        this.cam.zoom = Math.min(1, this.cam.aspect / this.fitAspect);
      this.cam.updateProjectionMatrix();
    }
  }
  cameraPose() {
    return {
      eye: this.cam.position.toArray(),
      target: this.orbit.target.toArray(),
      fov: this.cam.fov,
    };
  }
  restoreCamera(
    pose,
    { locked = this.fixed ?? false, interior = this.interior ?? false } = {},
  ) {
    if (this.interior !== interior || this.fixed !== locked)
      this.grid.visible = !interior && !locked;
    this.fixed = locked;
    this.interior = interior;
    this.roomLights.visible = interior;
    this.renderer.toneMapping = interior
      ? T.ACESFilmicToneMapping
      : T.NoToneMapping;
    this.renderer.toneMappingExposure = interior ? 1.05 : 1;
    this.orbit.enabled = !locked && !this.transform.dragging;
    this.orbit.minDistance = interior ? 0.11 : 0.3;
    this.orbit.maxPolarAngle = Math.PI * (interior ? 1 : 0.494);
    const shot = pose || (interior ? defaultInteriorCamera : defaultCamera);
    const eye = new T.Vector3(...shot.eye);
    const target = new T.Vector3(...shot.target);
    if (interior) eye.clamp(roomEyeBounds.min, roomEyeBounds.max);
    if (eye.distanceToSquared(target) < 1e-10) target.z -= 1;
    this.cam.fov = shot.fov ?? defaultCamera.fov;
    this.cam.updateProjectionMatrix();
    this.aimCamera(eye, target);
  }
  aimCamera(eye, target) {
    // Discard the previous orbit's inertia before moving to the new shot.
    this.orbit.enableDamping = false;
    this.orbit.update();
    this.orbit.enableDamping = true;
    this.cam.position.copy(eye);
    this.orbit.target.copy(target);
    this.cam.lookAt(target);
    this.cam.updateMatrixWorld();
  }
  keepCameraInRoom() {
    if (!this.interior || this.fixed) return;
    const target = this.orbit.target;
    const eye = this.cam.position;
    if (
      roomTargetBounds.containsPoint(target) &&
      roomEyeBounds.containsPoint(eye)
    )
      return;
    // Keep the orbit centered on its subject. Shorten only the part of the
    // orbit radius that would put the eye beyond a wall, ceiling, or floor.
    const direction = this.roomRay.direction.copy(eye).sub(target);
    const distance = direction.length();
    direction.normalize();
    target.clamp(roomTargetBounds.min, roomTargetBounds.max);
    this.roomRay.origin.copy(target);
    const limit = this.roomRay
      .intersectBox(roomEyeBounds, this.roomLimit)
      .distanceTo(target);
    eye.copy(target).addScaledVector(direction, Math.min(distance, limit));
    this.cam.lookAt(target);
  }
  pointer(e) {
    const b = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - b.left) / b.width) * 2 - 1,
        1 - ((e.clientY - b.top) / b.height) * 2,
      ),
      this.cam,
    );
  }
  // Locked objects are skipped while editing so a click reaches whatever is
  // behind them; gameplay clicks still see every visible object.
  itemAt(e, skipLocked = false) {
    this.root.updateMatrixWorld(true);
    this.pointer(e);
    const targets = [...this.items.values()]
      .filter((item) => item.o.visible && !(skipLocked && item.o.locked))
      .map((item) => item.node);
    let hit = this.ray.intersectObjects(targets, true)[0]?.object;
    while (hit && !hit.userData.itemId) hit = hit.parent;
    return hit && this.items.get(hit.userData.itemId);
  }
  dropPoint(e) {
    this.pointer(e);
    const p = new T.Vector3(),
      hit = this.ray.intersectObjects(
        [...this.items.values()].filter((i) => i.o.visible).map((i) => i.node),
        true,
      )[0];
    if (hit) return hit.point.toArray();
    return this.ray.ray.intersectPlane(
      new T.Plane(new T.Vector3(0, 1, 0), 0),
      p,
    )
      ? p.toArray()
      : [0, 0, 0];
  }
  async populate(scene, assets, story) {
    const epoch = ++this.epoch;
    this.transform.detach();
    for (const item of this.items.values()) {
      item.mirror?.dispose();
      item.mirror?.geometry.dispose();
      if (item.kind === "glb") item.model.traverse(n => n.skeleton?.dispose());
      item.mixer?.stopAllAction();
      if (item.mixer) item.mixer.uncacheRoot(item.model);
      if (item.kind === "vn-art") {
        item.model.children[0]?.material.dispose();
      } else if (item.kind !== "glb") {
        if (!this.pool.has(item.kind)) this.pool.set(item.kind, []);
        this.pool.get(item.kind).push(item.model);
      }
    }
    this.root.clear();
    this.items.clear();
    const used = new Set(scene.objects.map((o) => o.asset));
    for (const a of assets) if (a.kind === "glb" && !used.has(a.id)) releaseParsed(a);
    await Promise.all(
      scene.objects.map(async (o) => {
        const a = assets.find((x) => x.id === o.asset);
        let model,
          mirror,
          clips = [];
        if (a.kind === "glb") {
          let g = await load(a);
          if (epoch !== this.epoch) return;
          model = clone(g.scene);
          setLinearSkinning(model, !!a.linearSkin);
          clips = g.animations;
          model.traverse((n) => {
            if (n.isMesh) {
              n.castShadow = true;
              n.receiveShadow = true;
            }
          });
          if (a.mirrorSurface) {
            mirror = new Reflector(new T.PlaneGeometry(0.667, 1.579), {
              textureWidth: 320,
              textureHeight: 512,
              color: 0xc1c9c7,
              clipBias: 0,
              multisample: 0,
            });
            mirror.position.set(0, 1, 0.064);
            model.add(mirror);
          }
        } else if (a.kind === "vn-art") {
          model = await illustratedModel(a, story);
          if (epoch !== this.epoch) {
            model.children[0].material.dispose();
            return;
          }
        } else
          model =
            this.pool.get(a.kind)?.pop() ||
            (a.kind.startsWith("actor-")
              ? storyActor(a.kind)
              : roomKinds.has(a.kind)
                ? buildFurniture(a.kind)
                : builtIn(a.kind));
        const node = new T.Group();
        if (
          Number.isFinite(o.narrativeHeight) &&
          o.narrativeHeight > 0 &&
          a.kind === "glb"
        ) {
          const pivot = new T.Group();
          pivot.add(model);
          const bounds = modelBounds(model);
          const height = bounds.max.y - bounds.min.y;
          if (height > 0 && Number.isFinite(height)) {
            const center = bounds.getCenter(new T.Vector3());
            const scale = o.narrativeHeight / height;
            pivot.scale.setScalar(scale);
            pivot.position.set(
              -center.x * scale,
              -bounds.min.y * scale,
              -center.z * scale,
            );
          }
          node.add(pivot);
        } else node.add(model);
        node.userData.itemId = o.id;
        this.root.add(node);
        const item = {
          node,
          model,
          o,
          asset: a,
          clips,
          kind: a.kind,
          mirror,
          mixer: clips.length ? new T.AnimationMixer(model) : null,
        };
        this.items.set(o.id, item);
        this.update(o.id);
      }),
    );
    if (epoch === this.epoch) this.select(this.selected);
  }
  update(id) {
    const e = this.items.get(id);
    if (!e) return;
    let { o, node } = e;
    node.position.fromArray(o.p);
    node.rotation.set(...o.r.map(T.MathUtils.degToRad));
    node.scale.fromArray(o.s);
    node.visible = o.visible;
    this.select(this.selected);
  }
  select(id, center = false) {
    if (id !== this.selected || center) this.focusOnLoad = center ? id : null;
    this.selected = id;
    const item = this.items.get(id);
    if (
      item?.o.visible &&
      !item.o.locked &&
      !this.playMode &&
      this.mode &&
      this.mode !== "select" &&
      this.mode !== "pose"
    )
      this.transform.attach(item.node);
    else this.transform.detach();
    if (item && this.focusOnLoad === id) {
      this.focusOnLoad = null;
      this.focus();
    }
  }
  tool(mode) {
    this.mode = mode;
    if (mode !== "select" && mode !== "pose") this.transform.setMode(mode);
    this.select(this.selected);
  }
  frame(time, sequenceTime = time) {
    if (this.orbit.enabled) this.orbit.update();
    for (const item of this.items.values()) {
      const changedPoseGeometry = sampleModelPose(item, sequenceTime);
      evaluateModelPose(item, () => {
        const { o, model, mixer, clips } = item;
        const override =
          this.interactionClip?.actorId === o.id ? this.interactionClip : null;
        const clip = override?.clip || o.clip || o.animationTrack?.[0]?.clip;
        if (!clip) {
          item.sampledPose = null;
          if (item.active) {
            mixer?.stopAllAction();
            item.active = item.action = null;
          }
          faceLayer(item, sequenceTime);
          return;
        }
        const t = Math.max(0, override ? time - (override.start || 0) : sequenceTime) * o.speed;
        const c = clips.find((c) => c.name === clip),
          span = c?.duration || (item.kind.startsWith("actor-") ? 4 : 1);
        const pose =
          !override && o.animationTrack !== undefined
            ? sampleAnimationTrack(o.animationTrack, sequenceTime) ?? { clip, time: 0 }
            : !override && o.cuts?.length
            ? sampleCuts(o.cuts, t, o.loop)
            : { clip, time: override || o.loop ? t % span : Math.min(t, span) };
        item.sampledPose = pose;
        if (!pose) return;
        if (mixer) {
          if (item.active !== pose.clip) {
            mixer.stopAllAction();
            const source = clips.find((c) => c.name === pose.clip);
            item.action = source ? mixer.clipAction(source) : null;
            if (item.action) {
              item.action.reset().setLoop(T.LoopOnce, 1).play();
              item.action.clampWhenFinished = true;
              item.action.paused = true;
            }
            item.active = pose.clip;
          }
          if (item.action) item.action.time = pose.time;
          faceLayer(item, sequenceTime, true);
          mixer.update(0);
        } else model.userData.pose?.(pose.time, pose.clip);
      });
      if (changedPoseGeometry) this.updatePoseTrackGeometry?.(item.o.id);
    }
    // Contact pins run after every object is animated so a hand can follow
    // another character's moving shoulder.
    for (const item of this.items.values())
      if (item.o.ikPins?.length && item.o.visible) solvePins(item, this.items);
    solveHandContacts(this.items);
    this.drawPoseHandles();
    this.renderer.render(this.scene, this.cam);
  }
  isRigged(id) {
    return !!rigOf(this.items.get(id));
  }
  // --- Pose tool: drag joints of the selected rigged model -------------
  installPoseTool() {
    this.poseGroup = new T.Group();
    this.poseGroup.renderOrder = 30;
    this.scene.add(this.poseGroup);
    const geo = new T.SphereGeometry(1, 14, 10);
    const mat = (color) =>
      new T.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.92 });
    this.poseMats = {
      ik: mat(0x58d6c4),
      aim: mat(0xe9eef2),
      move: mat(0xf2c35b),
      pinned: mat(0xf08a3c),
      hover: mat(0xffffff),
    };
    this.poseGeo = geo;
    this.poseLine = new T.LineSegments(
      new T.BufferGeometry(),
      new T.LineBasicMaterial({ color: 0xf08a3c, depthTest: false, transparent: true }),
    );
    this.poseLine.renderOrder = 29;
    this.scene.add(this.poseLine);
    const canvas = this.renderer.domElement;
    let drag = null;
    const handleAt = (e) => {
      const item = this.poseItem();
      const rig = rigOf(item);
      if (!rig) return null;
      const r = canvas.getBoundingClientRect();
      let best = null,
        bestD = pickRadius(e, 13) ** 2;
      for (const h of rig.handles) {
        const p = h.bone.getWorldPosition(new T.Vector3()).project(this.cam);
        if (Math.abs(p.z) > 1) continue;
        const dx = ((p.x + 1) / 2) * r.width - (e.clientX - r.left);
        const dy = ((1 - p.y) / 2) * r.height - (e.clientY - r.top);
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = h;
        }
      }
      return best && { item, rig, handle: best };
    };
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (this.mode !== "pose" || this.playMode || e.button !== 0) return;
        const hit = handleAt(e);
        if (!hit) return;
        e.stopImmediatePropagation();
        e.preventDefault();
        this.orbit.enabled = false;
        canvas.setPointerCapture(e.pointerId);
        pendingMove = null;
        const start = hit.handle.bone.getWorldPosition(new T.Vector3());
        const normal = this.cam.getWorldDirection(new T.Vector3());
        drag = {
          ...hit,
          id: e.pointerId,
          fk: e.ctrlKey || e.metaKey,
          plane: new T.Plane().setFromNormalAndCoplanarPoint(normal, start),
          reach: Math.max(0.15, chainReach(hit.handle)),
          before: JSON.stringify([hit.item.o.ikPins, hit.item.o.modelPose]),
          moved: false,
        };
        this.cb.poseStatus?.(
          hit.handle.label +
            (drag.fk
              ? " · xoay khớp cha theo chuột (lưu vào tư thế)"
              : " · kéo tới điểm tiếp xúc · giữ Alt để không bám bề mặt"),
        );
      },
      true,
    );
    // High-rate devices can send many pointer samples between renders.
    // Raycast the dense animated meshes once per frame and flush on release.
    let pendingMove, frameId;
    const applyMove = (e) => {
      if (!drag || drag.id !== e.pointerId) {
        if (this.mode === "pose" && !this.playMode && !drag) {
          const h = handleAt(e);
          this.poseHover = h?.handle.name || null;
          canvas.style.cursor = h ? "grab" : "";
        }
        return;
      }
      drag.moved = true;
      canvas.style.cursor = "grabbing";
      this.pointer(e);
      const planePoint = this.ray.ray.intersectPlane(drag.plane, new T.Vector3());
      if (!planePoint) return;
      let target = planePoint,
        attach = null;
      if (!e.altKey && !drag.fk) {
        const others = [...this.items.values()].filter(
          (i) => i.o.visible && i !== drag.item,
        );
        const hit = this.ray.intersectObjects(others.map((i) => i.node), true)[0];
        if (hit && hit.point.distanceTo(planePoint) < drag.reach * 0.9) {
          target = hit.point;
          let n = hit.object;
          while (n && !n.userData.itemId) n = n.parent;
          const owner = n && this.items.get(n.userData.itemId);
          // Moving objects carry the contact along; static ones stay put.
          attach = owner && (owner.mixer || rigOf(owner)) ? attachFor(owner, target) : null;
        }
      }
      const o = drag.item.o;
      if (drag.fk) {
        aimOffset(drag.item, drag.handle.bone, target);
      } else {
        o.ikPins ??= [];
        let pin = o.ikPins.find((p) => p.bone === drag.handle.name);
        if (!pin) {
          pin = { bone: drag.handle.name };
          o.ikPins.push(pin);
        }
        pin.target = target.toArray().map((n) => +n.toFixed(4));
        delete pin.off;
        delete pin.paired;
        if (attach) pin.attach = attach;
        else delete pin.attach;
        drag.attach = attach;
      }
      this.cb.poseStatus?.(
        drag.handle.label +
          (drag.fk
            ? " · đang xoay"
            : attach
              ? " · bám vào " + (this.items.get(attach.object)?.o.name || "đối tượng")
              : " · điểm cố định trong phòng"),
      );
    };
    const flushMove = () => {
      frameId = 0;
      const e = pendingMove;
      pendingMove = null;
      if (e && this.mode === "pose" && !this.playMode) applyMove(e);
    };
    canvas.addEventListener("pointermove", e => {
      if (this.mode !== "pose" || this.playMode || (drag && e.pointerId !== drag.id)) return;
      pendingMove = e;
      if (!frameId) frameId = requestAnimationFrame(flushMove);
    });
    const end = (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (frameId) cancelAnimationFrame(frameId);
      if (e.type === "pointercancel") pendingMove = null;
      flushMove();
      if (e.type === "pointercancel") {
        const [pins, pose] = JSON.parse(drag.before);
        if (pins) drag.item.o.ikPins = pins;
        else delete drag.item.o.ikPins;
        if (pose) drag.item.o.modelPose = pose;
        else delete drag.item.o.modelPose;
        drag.moved = false;
      }
      const changed =
        drag.moved &&
        JSON.stringify([drag.item.o.ikPins, drag.item.o.modelPose]) !== drag.before;
      drag = null;
      canvas.style.cursor = "";
      this.orbit.enabled = !this.fixed;
      e.stopImmediatePropagation();
      this.cb.poseStatus?.("");
      if (changed) this.cb.poseEdit?.();
    };
    canvas.addEventListener("pointerup", end, true);
    canvas.addEventListener("pointercancel", end, true);
    canvas.addEventListener("dblclick", (e) => {
      if (this.mode !== "pose" || this.playMode) return;
      const hit = handleAt(e);
      const pins = hit?.item.o.ikPins;
      const i = pins?.findIndex((p) => p.bone === hit.handle.name) ?? -1;
      if (i < 0) return;
      pins.splice(i, 1);
      if (!pins.length) delete hit.item.o.ikPins;
      this.cb.poseEdit?.();
    });
  }
  poseItem() {
    if (this.mode !== "pose" || this.playMode) return null;
    const item = this.items.get(this.selected);
    return item?.o.visible && !item.o.locked ? item : null;
  }
  drawPoseHandles() {
    const item = this.poseItem();
    const rig = rigOf(item);
    const group = this.poseGroup;
    if (!rig) {
      if (group.children.length) group.clear();
      group.userData.rig = null;
      this.poseLine.visible = false;
      return;
    }
    if (group.userData.rig !== rig) {
      group.clear();
      group.userData.rig = rig;
      for (const h of rig.handles) {
        const m = new T.Mesh(this.poseGeo, this.poseMats[h.kind]);
        m.renderOrder = 30;
        m.userData.handle = h;
        group.add(m);
      }
    }
    const pinned = new Map((item.o.ikPins || []).map((p) => [p.bone, p]));
    const height = this.renderer.domElement.clientHeight || 1;
    const k = (2 * Math.tan(T.MathUtils.degToRad(this.cam.getEffectiveFOV()) / 2)) / height;
    const lines = [];
    for (const m of group.children) {
      const h = m.userData.handle;
      h.bone.getWorldPosition(m.position);
      const px = h.kind === "ik" ? 7 : h.kind === "move" ? 6.5 : 4.5;
      m.scale.setScalar(m.position.distanceTo(this.cam.position) * k * px);
      const pin = pinned.get(h.name);
      m.material =
        this.poseHover === h.name
          ? this.poseMats.hover
          : pin && !pin.off
            ? this.poseMats.pinned
            : this.poseMats[h.kind];
      if (pin && !pin.off) {
        const t = pinTarget(pin, this.items);
        if (t.distanceTo(m.position) > 0.01) lines.push(...m.position.toArray(), ...t.toArray());
      }
    }
    this.poseLine.visible = lines.length > 0;
    if (lines.length) {
      const geometry = this.poseLine.geometry;
      let buffer = geometry.getAttribute("position");
      if (!buffer || buffer.array.length < lines.length) {
        geometry.dispose();
        buffer = new T.Float32BufferAttribute(new Float32Array(Math.max(384, lines.length)), 3);
        buffer.setUsage(T.DynamicDrawUsage);
        geometry.setAttribute("position", buffer);
        this.poseLine.frustumCulled = false;
      }
      buffer.array.set(lines);
      buffer.needsUpdate = true;
      geometry.setDrawRange(0, lines.length / 3);
    }
  }
  focus() {
    if (this.playMode || this.fixed) return;
    const item = this.items.get(this.selected);
    if (!item?.o.visible) return;
    const box = modelBounds(item.node, { visibleOnly: true });
    const target = box.getCenter(new T.Vector3());
    if (box.isEmpty()) item.node.getWorldPosition(target);
    if (this.interior) target.clamp(roomTargetBounds.min, roomTargetBounds.max);
    const direction = this.cam.position
      .clone()
      .sub(this.interior ? target : this.orbit.target);
    if (direction.lengthSq() < 1e-10) direction.set(0.7, 0.5, 1);
    direction.normalize();
    const halfFov = T.MathUtils.degToRad(this.cam.getEffectiveFOV()) / 2;
    const halfWidth = Math.atan(Math.tan(halfFov) * this.cam.aspect);
    const radius = Math.max(0.18, box.getSize(new T.Vector3()).length() / 2);
    const distance = (radius * 1.08) / Math.sin(Math.min(halfFov, halfWidth));
    const eye = target.clone().addScaledVector(direction, distance);
    this.aimCamera(eye, target);
    this.keepCameraInRoom();
  }
  // GLB thumbnails need the model parsed first, so they come back later.
  async glbThumbnail(a) {
    if (a.kind !== "glb" || a.interiorModel) return null;
    const g = await load(a);
    this.thumbnail({ kind: "__none" });
    const model = clone(g.scene);
    setLinearSkinning(model, !!a.linearSkin);
    const src = this.snapshot(model);
    // Free the GPU copy the thumbnail renderer made, and the parsed model
    // when no scene shows it.
    this.thumb.renderLists.dispose();
    this.thumb.info.reset();
    if (![...this.items.values()].some((item) => item.asset === a)) releaseParsed(a);
    return src;
  }
  snapshot(model) {
    this.ts.add(model);
    const box = modelBounds(model),
      center = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3());
    let h = Math.max(size.y * 1.2, (size.x + size.z) * 0.52) * 0.6;
    const cam = new T.OrthographicCamera(-h * 1.53, h * 1.53, h, -h, 0.01, 100);
    cam.position.copy(center).add(new T.Vector3(5, 3, 7).multiplyScalar(Math.max(1, size.length() / 4)));
    cam.far = cam.position.distanceTo(center) * 4;
    cam.updateProjectionMatrix();
    cam.lookAt(center);
    this.thumb.render(this.ts, cam);
    this.ts.remove(model);
    return this.thumb.domElement.toDataURL();
  }
  thumbnail(a) {
    if (a.kind === "glb") return null;
    if (!this.thumb) {
      this.thumb = new T.WebGLRenderer({ antialias: true, alpha: true });
      this.thumb.setSize(160, 105);
      this.ts = new T.Scene();
      lights(this.ts);
    }
    if (a.kind === "__none") return null;
    let model = roomKinds.has(a.kind)
      ? buildFurniture(a.kind)
      : builtIn(a.kind);
    return this.snapshot(model);
  }
}
