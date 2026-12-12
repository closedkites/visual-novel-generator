import { weightBrush } from "./weight-brush.js";
// Asset editor for imported GLB models: size against a reference figure,
// humanoid auto-rig with draggable joints, bone mapping, rest-joint editing
// and an animation library that retargets clips between rigs.
import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { TransformControls } from "three/addons/controls/TransformControls.js";
import { clone as cloneRig } from "three/addons/utils/SkeletonUtils.js";
import {
  BUILTIN_CLIPS,
  CORE_SLOTS,
  LEAF_OF,
  SLOTS,
  SLOT_LABEL,
  SLOT_PARENT,
  autoMapBones,
  bakeBuiltinClip,
  createMannequin,
  faceOnlyClips,
  missingCore,
  rigBones,
} from "./humanoid.js";
import { bakeStaticMeshes, bindAutoRig, estimateJoints, isSkinned } from "./auto-rig.js";
import { retargetClip } from "./retarget.js";
import { POSE_LINKS, bvhToClip, landmarksToClip, smoothTrack, trackVideo } from "./video-mocap.js";
import { copyableClips, transferRig } from "./rig-transfer.js";
import { faceClipsFor, graftHead, trimClip, undoGraft } from "./head-graft.js";
import { exportGlbDataUrl } from "./glb-export.js";
import { installDualQuaternionSkinning, setLinearSkinning } from "./dq-skinning.js";
import { modelBounds } from "./bounds.js";
import { createSoftPanel } from "./asset-soft-panel.js";
import { gizmoSize, pickRadius } from "./touch.js";
import { EFFECTORS, LIMBS, PosePrior, applyPose, capturePose, mirrorPose, poseFromClip, posesToClip, reachPoseLimb, solvePose } from "./pose-tools.js";

installDualQuaternionSkinning();

const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = (n, d = 2) => Number(n).toLocaleString("vi-VN", { maximumFractionDigits: d, minimumFractionDigits: d });
const JOINT_KEYS = [...SLOTS.map(([s]) => s), "HeadTop", "LeftHandEnd", "RightHandEnd", "LeftToeEnd", "RightToeEnd"];
const JOINT_LABEL = { ...SLOT_LABEL, HeadTop: "Đỉnh đầu", LeftHandEnd: "Đầu ngón tay trái", RightHandEnd: "Đầu ngón tay phải", LeftToeEnd: "Đầu ngón chân trái", RightToeEnd: "Đầu ngón chân phải" };
const JOINT_PARENT = { ...SLOT_PARENT, HeadTop: "Head", LeftHandEnd: "LeftHand", RightHandEnd: "RightHand", LeftToeEnd: "LeftToeBase", RightToeEnd: "RightToeBase" };
const mirrorKey = (k) => (k.startsWith("Left") ? "Right" + k.slice(4) : k.startsWith("Right") ? "Left" + k.slice(5) : null);

function textSprite(text) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 48;
  const g = c.getContext("2d");
  g.font = "600 26px system-ui, sans-serif";
  g.fillStyle = "#e9dcc8";
  g.textBaseline = "middle";
  g.fillText(text, 6, 24);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(0.32, 0.12, 1);
  s.renderOrder = 10;
  return s;
}

export async function openAssetEditor({ asset, project, readGlb, onSave, onImportLibrary, tell }) {
  const gltf = await readGlb(asset.data);
  const work = gltf.scene;
  const wrapper = new T.Group();
  wrapper.add(work);
  const restLocals = new Map();
  const snapshotRest = (root) =>
    root.traverse((n) => n.isBone && restLocals.set(n, { p: n.position.clone(), q: n.quaternion.clone(), s: n.scale.clone() }));
  snapshotRest(work);
  const originalLocals = new Map([...restLocals].map(([b, r]) => [b, { p: r.p.clone() }]));
  const restoreRest = () => {
    for (const [b, r] of restLocals) {
      b.position.copy(r.p);
      b.quaternion.copy(r.q);
      b.scale.copy(r.s);
    }
  };
  let rigState = isSkinned(work) ? "rigged" : "static";
  let rigMap = rigState === "rigged" ? { ...autoMapBones(rigBones(work)), ...(asset.rigMap || {}) } : null;
  let copiedFrom = null; // name of the asset a copied rig came from
  let joints = null,
    staticParts = null,
    rigRoot = null,
    boundBones = null,
    sharpness = 4,
    smoothing = 4,
    linearSkin = !!asset.linearSkin,
    keepContacts = true,
    mirror = true,
    dirty = false,
    tab = "size",
    jointEdit = false;
  const clips = gltf.animations.map((c) => ({ clip: c, name: c.name, orig: c.name }));
  const removed = new Set();
  let trimming = null; // clip entry whose trim row is open
  setLinearSkinning(work, linearSkin);

  // --- DOM -------------------------------------------------------------
  const dlg = document.createElement("dialog");
  dlg.className = "assetEditor";
  dlg.innerHTML =
    '<div class="aeHead"><div><small>ASSET EDITOR</small><h2></h2></div><span class="aeStatus" role="status"></span><button type="button" class="ic aeClose" aria-label="Đóng" title="Đóng">✕</button></div>' +
    '<div class="aeBody"><div class="aeView"><div class="aeBar"><button type="button" data-cam="front">Trước</button><button type="button" data-cam="side">Bên</button><button type="button" data-cam="free">Tự do</button><span class="spacer"></span><label><input type="checkbox" class="aeRefOn" checked> Tham chiếu</label><select class="aeRefPlace" aria-label="Vị trí tham chiếu"><option value="side">Đứng cạnh</option><option value="overlay">Chồng lên</option></select><button type="button" class="aePlay">⏸ Dừng</button></div><p class="aeHint"></p></div>' +
    '<aside class="aeSide"><div class="aeTabs"><button type="button" data-tab="size">Kích thước</button><button type="button" data-tab="rig">Rig</button><button type="button" data-tab="pose">Tạo dáng</button><button type="button" data-tab="anim">Animation</button><button type="button" data-tab="soft">Đàn hồi</button></div><div class="aePanel"></div></aside></div>' +
    '<div class="aeFoot"><span class="aeDirty"></span><span class="spacer"></span><button type="button" class="outline aeSaveNew">Lưu thành asset mới</button><button type="button" class="accent aeSave">Lưu vào asset này</button></div>';
  document.body.append(dlg);
  const $ = (sel) => dlg.querySelector(sel);
  $("h2").textContent = asset.name;
  const panel = $(".aePanel");
  const status = (text) => ($(".aeStatus").textContent = text || "");
  const hint = (text) => ($(".aeHint").textContent = text || "");
  const markDirty = () => {
    dirty = true;
    $(".aeDirty").textContent = "Có thay đổi chưa lưu";
  };

  // --- 3D ----------------------------------------------------------------
  const view = $(".aeView");
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.setClearColor(0x1b2126);
  view.prepend(renderer.domElement);
  const scene = new T.Scene();
  scene.add(new T.HemisphereLight(0xfff3e0, 0x6d7d8c, 2.2));
  const sun = new T.DirectionalLight(0xffffff, 2.2);
  sun.position.set(2, 5, 4);
  scene.add(sun);
  const grid = new T.GridHelper(8, 32, 0x6b7a85, 0x38434c);
  scene.add(grid);
  const facing = new T.ArrowHelper(new T.Vector3(0, 0, 1), new T.Vector3(0, 0.005, 0.25), 0.45, 0xe8a25c, 0.12, 0.08);
  scene.add(facing);
  const ruler = new T.Group();
  scene.add(ruler);
  scene.add(wrapper);
  const refGroup = new T.Group();
  scene.add(refGroup);
  const markers = new T.Group();
  scene.add(markers);
  const cam = new T.PerspectiveCamera(35, 1, 0.01, 200);
  const orbit = new OrbitControls(cam, renderer.domElement);
  orbit.enableDamping = true;
  const gizmo = new TransformControls(cam, renderer.domElement);
  gizmo.setSize(gizmoSize(0.7));
  scene.add(gizmo.getHelper());
  gizmo.addEventListener("dragging-changed", (e) => (orbit.enabled = !e.value));
  const resize = () => {
    const w = view.clientWidth,
      h = view.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(view);

  const bounds = () => {
    const box = modelBounds(wrapper, { visibleOnly: true });
    return box.isEmpty() ? new T.Box3(new T.Vector3(-0.3, 0, -0.3), new T.Vector3(0.3, 1.7, 0.3)) : box;
  };
  const size = () => bounds().getSize(new T.Vector3());

  function drawRuler() {
    ruler.clear();
    const top = Math.max(2, Math.ceil(Math.max(size().y, refHeight()) * 4) / 4 + 0.25);
    const pts = [];
    const x0 = -1.6,
      z = -0.6;
    for (let y = 0; y <= top + 1e-6; y += 0.25) {
      pts.push(x0, y, z, x0 + (y % 0.5 < 1e-6 ? 0.22 : 0.12), y, z);
      if (y % 0.5 < 1e-6) {
        const s = textSprite(fmt(y, 1) + " m");
        s.position.set(x0 - 0.2, y, z);
        ruler.add(s);
      }
    }
    pts.push(x0, 0, z, x0, top, z);
    const h = size().y,
      b = bounds();
    pts.push(b.min.x - 0.1, b.max.y, b.max.z, b.max.x + 0.1, b.max.y, b.max.z);
    const lines = new T.LineSegments(
      new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(pts, 3)),
      new T.LineBasicMaterial({ color: 0x9aa7b1 }),
    );
    ruler.add(lines);
    const mark = textSprite(fmt(h) + " m");
    mark.position.set(b.max.x + 0.32, b.max.y, b.max.z);
    ruler.add(mark);
  }

  // --- reference figure ------------------------------------------------
  let reference = null,
    refKind = "mannequin",
    refMannequinHeight = 1.7;
  // Characters make the useful references: animated or rigged GLB assets.
  const refAssets = project.assets.filter(
    (a) => a.kind === "glb" && a.id !== asset.id && !a.interiorModel && !a.animationLibrary && (a.clips?.length || a.rigMap),
  );
  const refHeight = () => {
    if (!reference) return 0;
    refGroup.updateMatrixWorld(true);
    return modelBounds(reference).getSize(new T.Vector3()).y;
  };
  let refMixer = null;
  // Parsed GLBs of other assets (references, animation sources), read once.
  const sourceCache = new Map();
  async function setReference(kind) {
    refMixer?.stopAllAction();
    refMixer = null;
    refKind = kind;
    refGroup.clear();
    reference = null;
    if (kind === "mannequin") reference = createMannequin(refMannequinHeight);
    else {
      const a = project.assets.find((v) => v.id === kind && v.kind === "glb");
      if (a) {
        if (!sourceCache.has(a.id)) sourceCache.set(a.id, await readGlb(a.data));
        // A later pick won while this one was parsing.
        if (refKind !== kind) return;
        reference = cloneRig(sourceCache.get(a.id).scene);
        reference.traverse((n) => {
          if (n.isMesh) {
            n.material = (Array.isArray(n.material) ? n.material : [n.material]).map((m) => {
              const c = m.clone();
              c.transparent = true;
              c.opacity = 0.5;
              c.depthWrite = false;
              return c;
            });
            if (n.material.length === 1) n.material = n.material[0];
          }
        });
      }
    }
    if (reference) refGroup.add(reference);
    placeReference();
    if (kind !== "mannequin" && $(".aeRefPlace").value === "side") aim("free");
    drawRuler();
  }
  function placeReference() {
    if (!reference) return;
    refGroup.visible = $(".aeRefOn").checked;
    const b = bounds();
    const rb = modelBounds(reference);
    const overlay = $(".aeRefPlace").value === "overlay";
    refGroup.position.set(
      overlay ? (b.min.x + b.max.x) / 2 - (rb.min.x + rb.max.x) / 2 + refGroup.position.x : b.max.x + 0.35 - rb.min.x + refGroup.position.x,
      -rb.min.y + refGroup.position.y,
      overlay ? (b.min.z + b.max.z) / 2 - (rb.min.z + rb.max.z) / 2 + refGroup.position.z : 0,
    );
  }

  function aim(kind = "free") {
    const b = bounds();
    // The free view frames the reference too, so a side-by-side copy is seen.
    if (kind === "free" && reference && refGroup.visible) b.union(modelBounds(reference));
    const c = b.getCenter(new T.Vector3());
    const h = Math.max(0.5, b.getSize(new T.Vector3()).y, refHeight());
    const d = h * 2.1;
    if (kind === "front") cam.position.set(c.x + 0.4, c.y, c.z + d);
    else if (kind === "side") cam.position.set(c.x + d, c.y, c.z);
    else cam.position.set(c.x + d * 0.55, c.y + h * 0.35, c.z + d * 0.85);
    orbit.target.copy(c);
    cam.lookAt(c);
    orbit.update();
  }

  // --- markers (joints / bones) ------------------------------------------
  const markerMat = new T.MeshBasicMaterial({ color: 0x67d5c6, depthTest: false, transparent: true });
  const markerOn = new T.MeshBasicMaterial({ color: 0xf0a85b, depthTest: false, transparent: true });
  const lineMat = new T.LineBasicMaterial({ color: 0x67d5c6, depthTest: false, transparent: true, opacity: 0.8 });
  let markerSize = 0.025;
  let activeMarker = null;
  function boneFor(key) {
    if (!rigMap?.[key]) return null;
    let found = null;
    work.traverse((n) => n.isBone && n.name === rigMap[key] && (found ||= n));
    return found;
  }
  function markerWorld(key) {
    if (rigState === "draft") return work.localToWorld(new T.Vector3().fromArray(joints[key]));
    const b = rigState === "bound" ? boundBones?.[key] : boneFor(key);
    return b ? b.getWorldPosition(new T.Vector3()) : null;
  }
  function buildMarkers() {
    gizmo.detach();
    markers.clear();
    activeMarker = null;
    const show = rigState === "draft" || ((rigState === "rigged" || rigState === "bound") && (tab === "rig" || tab === "pose"));
    if (!show) return;
    wrapper.updateMatrixWorld(true);
    markerSize = Math.max(0.012, size().y * 0.016);
    const keys = rigState === "draft" ? JOINT_KEYS : SLOTS.map(([s]) => s);
    const geo = new T.SphereGeometry(1, 12, 8);
    for (const key of keys) {
      const p = markerWorld(key);
      if (!p) continue;
      const m = new T.Mesh(geo, markerMat);
      m.scale.setScalar(markerSize);
      m.position.copy(p);
      m.renderOrder = 20;
      m.userData.key = key;
      markers.add(m);
    }
    const lines = new T.LineSegments(new T.BufferGeometry(), lineMat);
    lines.renderOrder = 19;
    lines.userData.lines = true;
    markers.add(lines);
    updateLines();
  }
  function updateLines() {
    const lines = markers.children.find((c) => c.userData.lines);
    if (!lines) return;
    const pos = new Map(markers.children.filter((m) => m.userData.key).map((m) => [m.userData.key, m.position]));
    const pts = [];
    for (const [key, p] of pos) {
      const parent = JOINT_PARENT[key];
      if (parent && pos.has(parent)) pts.push(...pos.get(parent).toArray(), ...p.toArray());
    }
    lines.geometry.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  }
  function refreshMarkers() {
    for (const m of markers.children) {
      if (!m.userData.key) continue;
      const p = markerWorld(m.userData.key);
      if (p && m !== gizmo.object) m.position.copy(p);
    }
    updateLines();
  }
  function pickMarker(e) {
    const r = renderer.domElement.getBoundingClientRect();
    const ndc = new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    let best = null,
      bestD = pickRadius(e, 14) ** 2;
    for (const m of markers.children) {
      if (!m.userData.key) continue;
      const p = m.position.clone().project(cam);
      const dx = ((p.x - ndc.x) * r.width) / 2,
        dy = ((p.y - ndc.y) * r.height) / 2;
      if (dx * dx + dy * dy < bestD) {
        bestD = dx * dx + dy * dy;
        best = m;
      }
    }
    return best;
  }
  const brush = weightBrush({work, cam, canvas: renderer.domElement, markDirty, hint, stopPreview});
  let downAt = null;
  renderer.domElement.addEventListener("pointerdown", (e) => (downAt = [e.clientX, e.clientY]));
  renderer.domElement.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4 || gizmo.dragging) return;
    if (tab === "rig" && brush.stamp(e)) return;
    const editable = rigState === "draft" || jointEdit;
    const m = pickMarker(e);
    if (!m) return;
    if (tab === "pose") return selectPoseSlot(m.userData.key);
    for (const other of markers.children) if (other.userData.key) other.material = markerMat;
    m.material = markerOn;
    activeMarker = m;
    hint(JOINT_LABEL[m.userData.key] + (editable ? " · kéo mũi tên để dời khớp" : " · bật “Sửa vị trí khớp” để dời"));
    if (editable) gizmo.attach(m);
    else gizmo.detach();
    if (tab === "rig") drawPanel();
  });
  gizmo.addEventListener("objectChange", () => {
    if (tab === "pose" && gizmo.object === poseProxy) return poseDrag();
    const m = gizmo.object;
    if (!m?.userData.key) return;
    const key = m.userData.key;
    if (rigState === "draft") {
      const local = work.worldToLocal(m.position.clone());
      joints[key] = local.toArray();
      const twin = mirrorKey(key);
      if (mirror && twin && joints[twin]) {
        const cx = joints.Hips[0];
        joints[twin] = [2 * cx - local.x, local.y, local.z];
      }
      refreshMarkers();
    } else if (jointEdit) moveBoneTo(key, m.position.clone());
    markDirty();
  });

  // Move a bone's rest position without moving its children or the mesh.
  function moveBoneTo(key, worldPos) {
    const bone = rigState === "bound" ? boundBones[key] : boneFor(key);
    if (!bone) return;
    const kids = bone.children.filter((c) => c.isBone).map((c) => [c, c.getWorldPosition(new T.Vector3())]);
    bone.position.copy(bone.parent.worldToLocal(worldPos.clone()));
    bone.updateMatrixWorld(true);
    for (const [c, w] of kids) {
      c.position.copy(bone.worldToLocal(w));
      c.updateMatrixWorld(true);
    }
    for (const b of [bone, ...kids.map(([c]) => c)]) {
      restLocals.get(b)?.p.copy(b.position);
      boundRest.get(b)?.p.copy(b.position);
    }
    recalcInverses();
    refreshMarkers();
  }
  function recalcInverses() {
    const saved = [wrapper.position.clone(), wrapper.quaternion.clone(), wrapper.scale.clone()];
    wrapper.position.set(0, 0, 0);
    wrapper.quaternion.identity();
    wrapper.scale.set(1, 1, 1);
    wrapper.updateMatrixWorld(true);
    const skeletons = new Set();
    work.traverse((n) => n.isSkinnedMesh && skeletons.add(n.skeleton));
    for (const s of skeletons) s.calculateInverses();
    wrapper.position.copy(saved[0]);
    wrapper.quaternion.copy(saved[1]);
    wrapper.scale.copy(saved[2]);
    wrapper.updateMatrixWorld(true);
  }
  // Position tracks carry rest offsets; shift them by each bone's edit.
  function effectiveClip(clip, direction = 1) {
    const deltas = new Map();
    for (const [b, o] of originalLocals) {
      const now = restLocals.get(b)?.p;
      if (now && now.distanceToSquared(o.p) > 1e-14) deltas.set(b.name, now.clone().sub(o.p));
    }
    if (!deltas.size) return clip;
    const c = clip.clone();
    for (const track of c.tracks) {
      const [node, prop] = [track.name.slice(0, track.name.lastIndexOf(".")), track.name.slice(track.name.lastIndexOf(".") + 1)];
      const d = deltas.get(node);
      if (prop !== "position" || !d) continue;
      for (let i = 0; i < track.values.length; i += 3) {
        track.values[i] += d.x;
        track.values[i + 1] += d.y;
        track.values[i + 2] += d.z;
      }
    }
    return c;
  }

  // --- preview playback ----------------------------------------------------
  let mixer = null,
    playing = true,
    previewName = "";
  function stopPreview() {
    if (mixer) status("");
    mixer?.stopAllAction();
    mixer = null;
    refMixer?.stopAllAction();
    refMixer = null;
    restoreRest();
    if (rigRoot) restoreBound();
    previewName = "";
  }
  function play(clip, label, loop = true) {
    stopPreview();
    if (!clip || jointEdit) return;
    mixer = new T.AnimationMixer(work);
    const action = mixer.clipAction(clip);
    if (!loop) {
      action.setLoop(T.LoopOnce);
      action.clampWhenFinished = true;
    }
    action.play();
    previewName = label || clip.name;
    playing = true;
    $(".aePlay").textContent = "⏸ Dừng";
    status("Đang phát: " + previewName);
  }
  const boundRest = new Map();
  function restoreBound() {
    for (const [b, r] of boundRest) {
      b.position.copy(r.p);
      b.quaternion.copy(r.q);
    }
  }
  $(".aePlay").onclick = () => {
    playing = !playing;
    $(".aePlay").textContent = playing ? "⏸ Dừng" : "▶ Phát";
  };

  // --- rig actions -------------------------------------------------------
  function startAutoRig() {
    stopPreview();
    if (!staticParts) staticParts = bakeStaticMeshes(work);
    if (!staticParts.length) return tell("Không tìm thấy mesh tĩnh để rig.");
    const est = estimateJoints(staticParts);
    joints = est.joints;
    if (rigRoot) {
      work.remove(rigRoot);
      rigRoot = null;
    }
    for (const c of work.children) c.visible = true;
    rigState = "draft";
    rigMap = null;
    buildMarkers();
    aim("front");
    hint("Kiểm tra vị trí các khớp. Bấm vào một khớp rồi kéo mũi tên để chỉnh, sau đó bấm “Gắn xương”.");
    markDirty();
    drawPanel();
  }
  // --- copy rig ---------------------------------------------------------------
  const rigSources = () =>
    project.assets.filter((a) => a.kind === "glb" && a.id !== asset.id && a.rigMap && !a.interiorModel && !a.animationLibrary);
  async function copyRig(assetId, withClips) {
    const a = project.assets.find((v) => v.id === assetId);
    if (!a) return;
    stopPreview();
    gizmo.detach();
    status("Đang chép rig từ “" + a.name + "”…");
    await new Promise((r) => setTimeout(r, 30));
    try {
      if (!sourceCache.has(a.id)) sourceCache.set(a.id, await readGlb(a.data));
      const g = sourceCache.get(a.id);
      dropGraft();
      if (rigRoot) work.remove(rigRoot);
      for (const c of work.children) c.visible = true;
      if (!staticParts) staticParts = bakeStaticMeshes(work);
      if (!staticParts.length) throw Error("Không tìm thấy mesh tĩnh để gắn rig.");
      const rig = transferRig(staticParts, { root: cloneRig(g.scene), map: a.rigMap });
      setLinearSkinning(rig, linearSkin);
      for (const c of work.children) c.visible = false;
      work.add(rig);
      rigRoot = rig;
      snapshotRest(rig);
      rig.traverse((b) => b.isBone && originalLocals.set(b, { p: b.position.clone() }));
      rigMap = { ...rig.userData.rigMap };
      resetPoseLibrary();
      rigState = "rigged";
      copiedFrom = a.name;
      joints = null;
      clips.length = 0;
      removed.clear();
      if (withClips) for (const clip of copyableClips(g.animations, rig)) clips.push({ clip, name: clip.name, orig: null });
      const st = rig.userData.stats;
      buildMarkers();
      markDirty();
      tab = "rig";
      drawPanel();
      status("");
      if (clips.length) play(clips[0].clip, clips[0].name);
      hint(
        "Đã chép " + st.bones + " xương từ “" + a.name + "”" + (clips.length ? " kèm " + clips.length + " clip" : "") +
          ". Trọng số da lấy từ: " + st.sourceMeshes.join(", ") + (st.skipped.length ? " (bỏ qua " + st.skipped.join(", ") + ")" : "") + "." +
          (st.farShare > 0.05 ? " Lưu ý: " + Math.round(st.farShare * 100) + "% bề mặt nằm xa mô hình nguồn — hai mô hình có thể khác dáng hoặc tư thế gốc." : "") +
          (Math.abs(st.scale - 1) > 0.15 ? " Mô hình nguồn được co giãn ×" + fmt(st.scale) + " cho khớp chiều cao." : ""),
      );
    } catch (e) {
      status("");
      tell(e.message || String(e));
    }
  }
  function removeCopiedRig() {
    dropGraft();
    stopPreview();
    gizmo.detach();
    if (rigRoot) work.remove(rigRoot);
    rigRoot = null;
    for (const c of work.children) c.visible = true;
    rigState = "static";
    rigMap = null;
    copiedFrom = null;
    resetPoseLibrary();
    clips.length = 0;
    removed.clear();
    buildMarkers();
    markDirty();
    drawPanel();
  }
  // --- head graft -------------------------------------------------------------
  let graft = null,
    graftClips = [];
  const graftOpt = { donor: "", cut: -0.035, overlap: 0.008, scale: 1, lift: 0, forward: 0, clips: true, bodyFace: false };
  const graftDonors = () => project.assets.filter((a) => a.kind === "glb" && a.id !== asset.id && a.rigMap && !a.interiorModel);
  function dropGraft() {
    if (!graft) return;
    stopPreview();
    undoGraft(graft);
    for (const c of graftClips) {
      const i = clips.indexOf(c);
      if (i >= 0) clips.splice(i, 1);
    }
    graftClips = [];
    graft = null;
  }
  async function applyGraft() {
    const a = project.assets.find((v) => v.id === graftOpt.donor);
    if (!a) return;
    status("Đang ghép đầu…");
    await new Promise((r) => setTimeout(r, 30));
    try {
      if (!sourceCache.has(a.id)) sourceCache.set(a.id, await readGlb(a.data));
      const g = sourceCache.get(a.id);
      dropGraft();
      stopPreview();
      // Bind with the editor's placement undone, as every rig here is.
      const saved = [wrapper.position.clone(), wrapper.quaternion.clone(), wrapper.scale.clone()];
      wrapper.position.set(0, 0, 0);
      wrapper.quaternion.identity();
      wrapper.scale.set(1, 1, 1);
      wrapper.updateMatrixWorld(true);
      try {
        graft = graftHead({ root: work, map: rigMap }, { root: cloneRig(g.scene), map: a.rigMap }, graftOpt);
      } finally {
        wrapper.position.copy(saved[0]);
        wrapper.quaternion.copy(saved[1]);
        wrapper.scale.copy(saved[2]);
        wrapper.updateMatrixWorld(true);
      }
      graft.donorName = a.name;
      snapshotRest(graft.adapter);
      graft.adapter.traverse((b) => b.isBone && originalLocals.set(b, { p: b.position.clone() }));
      setLinearSkinning(work, linearSkin);
      if (graftOpt.clips) {
        const used = new Set(clips.map((c) => c.name));
        for (const clip of faceClipsFor(g.animations, graft)) {
          if (!graftOpt.bodyFace && clip.name.endsWith(" · mặt")) continue;
          let name = clip.name;
          for (let k = 2; used.has(name); k++) name = clip.name + " " + k;
          used.add(name);
          clip.name = name;
          const entry = { clip, name, orig: null };
          clips.push(entry);
          graftClips.push(entry);
        }
      }
      markDirty();
      status("");
      drawPanel();
      const face = graftClips.find((c) => !c.name.endsWith(" · mặt")) || graftClips[0];
      if (face) play(face.clip, face.name);
      hint(
        "Đã ghép đầu của “" + a.name + "” (tỉ lệ ×" + fmt(graft.scale) + ")" +
          (graftClips.length ? ", thêm " + graftClips.length + " clip khuôn mặt" : "") +
          ". Chỉnh vị trí cắt, tỉ lệ hoặc dời đầu nếu cổ bị hở hay lệch.",
      );
    } catch (e) {
      status("");
      graft = null;
      tell(e.message || String(e));
    }
  }
  const graftSection = () => {
    if (!rigMap?.Head) return "";
    const list = graftDonors();
    if (!list.length) return "";
    if (!list.some((a) => a.id === graftOpt.donor)) graftOpt.donor = (list.find((a) => a.faceClips?.length) || list[0]).id;
    const slider = (id, label, min, max, step, value, unit = "") =>
      '<label class="vnField">' + label + ' <output>' + (+value).toFixed(3) + unit + '</output><input type="range" data-graft="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + value + '"></label>';
    return (
      '<section class="aeSec"><h3>Ghép đầu</h3><p class="meta">Lấy phần đầu (khuôn mặt có blend shape, mắt, tóc) của một nhân vật có rig, đặt vào cổ nhân vật này và chép kèm animation khuôn mặt. Vết cắt tính theo chiều cao cơ thể, quanh xương Đầu.</p>' +
      '<label class="vnField">Lấy đầu từ<select id="aeGraftFrom">' +
      list.map((a) => '<option value="' + esc(a.id) + '"' + (a.id === graftOpt.donor ? " selected" : "") + ">" + esc(a.name) + (a.faceClips?.length ? " · " + a.faceClips.length + " clip mặt" : "") + "</option>").join("") +
      "</select></label>" +
      slider("cut", "Vị trí cắt cổ", -0.09, 0.02, 0.002, graftOpt.cut) +
      slider("overlap", "Phần cổ chồng vào", 0, 0.04, 0.002, graftOpt.overlap) +
      slider("scale", "Tỉ lệ đầu", 0.8, 1.25, 0.01, graftOpt.scale, "×") +
      slider("lift", "Dời lên / xuống", -0.03, 0.03, 0.001, graftOpt.lift) +
      slider("forward", "Dời trước / sau", -0.03, 0.03, 0.001, graftOpt.forward) +
      '<label class="aeCheck"><input type="checkbox" id="aeGraftClips"' + (graftOpt.clips ? " checked" : "") + '> Chép clip khuôn mặt</label>' +
      '<label class="aeCheck"><input type="checkbox" id="aeGraftBody"' + (graftOpt.bodyFace ? " checked" : "") + '> Trích cả phần mặt / tóc trong clip thân (tên “… · mặt”)</label>' +
      '<div class="aeRow"><button type="button" class="outline" id="aeGraft">' + (graft ? "Ghép lại" : "Ghép đầu") + "</button>" +
      (graft ? '<button type="button" class="outline" id="aeUngraft">Bỏ ghép đầu</button>' : "") +
      "</div></section>"
    );
  };
  const copySection = () => {
    const list = rigSources();
    if (!list.length) return "";
    return (
      '<section class="aeSec"><h3>Chép rig từ asset khác</h3><p class="meta">Dùng khi mô hình này cùng dáng và cùng tư thế gốc với một nhân vật đã có rig (ví dụ cùng nhân vật, xuất ra không kèm xương). Chép nguyên bộ xương, trọng số da do người rig vẽ, và animation chạy y như bản gốc.</p>' +
      '<label class="vnField">Asset có rig<select id="aeCopyFrom">' +
      list.map((a) => '<option value="' + esc(a.id) + '"' + (a.id === refKind ? " selected" : "") + ">" + esc(a.name) + (a.clips?.length ? " · " + a.clips.length + " clip" : "") + "</option>").join("") +
      '</select></label><label class="aeCheck"><input type="checkbox" id="aeCopyClips" checked> Chép kèm animation</label><button type="button" class="outline" id="aeCopyRig">Chép rig</button></section>'
    );
  };

  function bind() {
    stopPreview();
    rigRoot = bindAutoRig(staticParts, joints, { sharpness, smoothing });
    setLinearSkinning(rigRoot, linearSkin);
    const byName = {};
    rigRoot.traverse((n) => n.isBone && (byName[n.name] = n));
    boundBones = byName;
    for (const c of work.children) c.visible = false;
    work.add(rigRoot);
    boundRest.clear();
    for (const b of Object.values(byName)) boundRest.set(b, { p: b.position.clone(), q: b.quaternion.clone() });
    rigMap = rigRoot.userData.rigMap;
    rigState = "bound";
    resetPoseLibrary();
    clips.length = 0; // a static mesh had no skeletal clips
    gizmo.detach();
    buildMarkers();
    const wave = BUILTIN_CLIPS.find((c) => c.id === "wave");
    previewBuiltin(wave);
    hint("Đã gắn xương. Đang thử động tác “Vẫy tay” để kiểm tra; chỉnh “Độ mềm khớp” nếu da bị kéo giãn.");
    markDirty();
    drawPanel();
  }

  // --- animation library ---------------------------------------------------
  async function sourceFor(id) {
    if (id.startsWith("builtin:")) {
      const def = BUILTIN_CLIPS.find((c) => "builtin:" + c.id === id);
      const root = createMannequin(1.7);
      return { root, map: root.userData.rigMap, clip: bakeBuiltinClip(def), name: def.name };
    }
    const [, assetId, clipName] = id.split("|");
    const a = project.assets.find((v) => v.id === assetId);
    if (!sourceCache.has(assetId)) sourceCache.set(assetId, await readGlb(a.data));
    const g = sourceCache.get(assetId);
    const root = cloneRig(g.scene);
    const map = { ...autoMapBones(rigBones(root)), ...(a.rigMap || {}) };
    return { root, map, clip: g.animations.find((c) => c.name === clipName), name: clipName };
  }
  function targetRest() {
    stopPreview();
    const root = cloneRig(work);
    root.position.set(0, 0, 0);
    root.quaternion.identity();
    root.scale.set(1, 1, 1);
    return root;
  }
  let pendingClip = null,
    pendingId = "";
  async function preview(id) {
    if (missingCore(rigMap).length) return tell("Rig còn thiếu xương: " + missingCore(rigMap).map((s) => SLOT_LABEL[s]).join(", "));
    status("Đang chuyển động tác…");
    const src = await sourceFor(id);
    if (!src.clip) return tell("Không tìm thấy clip.");
    const clip = retargetClip(src, { root: targetRest(), map: rigMap }, { name: src.name, ik: keepContacts });
    pendingClip = clip;
    pendingId = id;
    play(clip, "Xem thử · " + src.name);
    await showSource(id, src);
    return clip;
  }
  // Play the original motion on the reference figure next to the target, so
  // the author can compare source and result frame by frame.
  async function showSource(id, src) {
    const kind = id.startsWith("builtin:") ? "mannequin" : id.split("|")[1];
    if (refKind !== kind) {
      await setReference(kind);
      if (tab === "size") drawSize();
    }
    if (!reference) return;
    let clip = src.clip;
    if (kind !== "mannequin") {
      if (!sourceCache.has(kind)) sourceCache.set(kind, await readGlb(project.assets.find((a) => a.id === kind).data));
      clip = sourceCache.get(kind).animations.find((c) => c.name === src.name) || clip;
    }
    refMixer = new T.AnimationMixer(reference);
    refMixer.clipAction(clip).play();
    if (mixer) refMixer.setTime(mixer.time);
    $(".aeRefOn").checked = true;
    placeReference();
  }
  function previewBuiltin(def) {
    preview("builtin:" + def.id).catch((e) => tell(e.message));
  }

  // --- panels ----------------------------------------------------------------
  function drawPanel() {
    brush.leave();
    dlg.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
    if (tab === "size") drawSize();
    else if (tab === "rig") drawRig();
    else if (tab === "pose") drawPose();
    else if (tab === "soft") softPanel.enter();
    else drawAnim();
  }
  function drawSize() {
    const s = size();
    const h = s.y;
    let advice = "";
    if (h > 4) advice = "Mô hình cao " + fmt(h) + " m — có thể đang dùng đơn vị cm hoặc mm. Bấm “Khớp với tham chiếu”.";
    else if (h < 0.25) advice = "Mô hình rất nhỏ (" + fmt(h) + " m). Bấm “Khớp với tham chiếu” để phóng to.";
    else if (s.x > h * 1.6 && rigState === "static") advice = "Mô hình rộng hơn cao nhiều: có thể đang nằm. Thử xoay hoặc kiểm tra hướng.";
    panel.innerHTML =
      '<section class="aeSec"><h3>Kích thước hiện tại</h3><p class="aeBig">' + fmt(h) + ' m <small>cao</small> · ' + fmt(s.x) + ' <small>rộng</small> · ' + fmt(s.z) + ' <small>sâu</small></p>' +
      (advice ? '<p class="aeWarn">' + esc(advice) + "</p>" : "") +
      '</section><section class="aeSec"><h3>Asset tham chiếu</h3><label class="vnField">Đặt cạnh để so<select id="aeRef"><option value="mannequin">Người mẫu chuẩn</option>' +
      [...refAssets, ...project.assets.filter((a) => a.id === refKind && !refAssets.includes(a))]
        .map((a) => '<option value="' + esc(a.id) + '">' + esc(a.name) + "</option>")
        .join("") +
      '</select></label><label class="vnField" id="aeRefHWrap">Chiều cao người mẫu (m)<input id="aeRefH" type="number" min="0.3" max="3" step="0.01" value="' + refMannequinHeight + '"></label><p class="meta">Tham chiếu cao ' + fmt(refHeight()) + ' m. Mũi tên cam trên sàn là hướng mặt chuẩn (+Z).</p></section>' +
      '<section class="aeSec"><h3>Căn chỉnh</h3><label class="vnField">Chiều cao mong muốn (m)<input id="aeTargetH" type="number" min="0.05" max="50" step="0.01" value="' + fmt(refHeight() || 1.7).replace(",", ".") + '"></label><div class="aeRow"><button type="button" class="accent" id="aeFitRef">Khớp với tham chiếu</button><button type="button" class="outline" id="aeFitH">Áp chiều cao</button></div>' +
      '<label class="vnField">Tỉ lệ đồng đều<input id="aeScale" type="number" min="0.0001" step="any" value="' + +wrapper.scale.x.toPrecision(4) + '"></label>' +
      '<div class="aeRow"><button type="button" class="outline" id="aeGround">Đặt chân xuống sàn</button><button type="button" class="outline" id="aeCenter">Căn giữa</button></div>' +
      '<div class="aeRow"><button type="button" class="outline" id="aeTurnL">Xoay −90°</button><button type="button" class="outline" id="aeTurnR">Xoay +90°</button><button type="button" class="outline" id="aeFlip">Quay mặt 180°</button></div>' +
      '<p class="meta">Rig và animation cần nhân vật đứng thẳng, quay mặt theo mũi tên cam.</p></section>';
    panel.querySelector("#aeRef").value = refKind;
    panel.querySelector("#aeRefHWrap").hidden = refKind !== "mannequin";
    panel.querySelector("#aeRef").onchange = async (e) => {
      await setReference(e.target.value);
      drawSize();
    };
    panel.querySelector("#aeRefH").onchange = async (e) => {
      refMannequinHeight = Math.max(0.3, Math.min(3, +e.target.value || 1.7));
      await setReference("mannequin");
      drawSize();
    };
    const fitHeight = (target) => {
      const h = size().y;
      if (!(target > 0) || !(h > 0)) return;
      wrapper.scale.multiplyScalar(target / h);
      ground();
      center();
      changed();
    };
    panel.querySelector("#aeFitRef").onclick = () => fitHeight(refHeight() || 1.7);
    panel.querySelector("#aeFitH").onclick = () => fitHeight(+panel.querySelector("#aeTargetH").value);
    panel.querySelector("#aeScale").onchange = (e) => {
      const v = +e.target.value;
      if (v > 0) {
        wrapper.scale.setScalar(v);
        ground();
        changed();
      }
    };
    panel.querySelector("#aeGround").onclick = () => (ground(), changed());
    panel.querySelector("#aeCenter").onclick = () => (center(), changed());
    panel.querySelector("#aeTurnL").onclick = () => turn(-90);
    panel.querySelector("#aeTurnR").onclick = () => turn(90);
    panel.querySelector("#aeFlip").onclick = () => turn(180);
  }
  function ground() {
    wrapper.position.y -= bounds().min.y;
  }
  function center() {
    const c = bounds().getCenter(new T.Vector3());
    wrapper.position.x -= c.x;
    wrapper.position.z -= c.z;
  }
  function turn(deg) {
    wrapper.rotation.y += (deg * Math.PI) / 180;
    wrapper.updateMatrixWorld(true);
    center();
    ground();
    changed();
  }
  function changed() {
    wrapper.updateMatrixWorld(true);
    placeReference();
    drawRuler();
    buildMarkers();
    markDirty();
    drawPanel();
  }

  function drawRig() {
    const missing = rigMap ? missingCore(rigMap) : CORE_SLOTS;
    let html = "";
    if (rigState === "static")
      html =
        '<section class="aeSec"><h3>Mô hình chưa có xương</h3><p class="meta">Tự động rig dành cho nhân vật hình người đứng thẳng (tư thế T hoặc A), quay mặt theo mũi tên cam. Hãy căn kích thước và hướng ở tab Kích thước trước.</p><button type="button" class="accent" id="aeAuto">Tự động rig hình người</button></section>' + copySection();
    else if (rigState === "draft")
      html =
        '<section class="aeSec"><h3>Bước 1 · Chỉnh vị trí khớp</h3><p class="meta">Bấm vào khớp (chấm xanh) trong khung 3D rồi kéo mũi tên. Dùng nút Trước/Bên để nhìn thẳng. Bật đối xứng để chỉnh một bên là đủ.</p><label class="aeCheck"><input type="checkbox" id="aeMirror" ' + (mirror ? "checked" : "") + '> Đối xứng trái / phải</label>' +
        (activeMarker ? '<p class="aeSel">Đang chọn: <strong>' + esc(JOINT_LABEL[activeMarker.userData.key]) + "</strong></p>" : "") +
        '<div class="aeRow"><button type="button" class="outline" id="aeAuto">Ước lượng lại</button></div></section>' +
        '<section class="aeSec"><h3>Bước 2 · Gắn xương</h3><label class="vnField">Độ mềm khớp <output id="aeSharpOut">' + sharpness + '</output><input type="range" id="aeSharp" min="2" max="8" step="0.5" value="' + sharpness + '"></label><p class="meta">Thấp: da chuyển mềm giữa các xương. Cao: mỗi phần bám chặt một xương.</p><label class="vnField">Độ mượt da <output id="aeSmoothOut">' + smoothing + '</output><input type="range" id="aeSmooth" min="0" max="12" step="1" value="' + smoothing + '"></label><p class="meta">Làm mượt trọng số dọc bề mặt để khớp gập theo một dải da, không gãy thành đường.</p><button type="button" class="accent" id="aeBind">Gắn xương &amp; thử động tác</button></section>';
    else {
      html =
        '<section class="aeSec"><h3>' + (rigState === "bound" ? "Rig tự động · đã gắn" : copiedFrom ? "Rig chép từ “" + esc(copiedFrom) + "”" : "Rig có sẵn") + "</h3>" +
        (missing.length
          ? '<p class="aeWarn">Thiếu xương lõi: ' + missing.map((s) => esc(SLOT_LABEL[s])).join(", ") + ". Chọn xương tương ứng bên dưới để dùng thư viện animation.</p>"
          : '<p class="aeOk">✓ Đủ xương lõi · dùng được thư viện animation và kéo tay chân trong scene.</p>') +
        '<label class="aeCheck"><input type="checkbox" id="aeJointEdit" ' + (jointEdit ? "checked" : "") + "> Sửa vị trí khớp (giữ nguyên da)</label>" +
        (rigState === "bound"
          ? '<div class="aeRow"><button type="button" class="outline" id="aeRedo">Chỉnh lại khớp &amp; gắn lại</button></div><label class="vnField">Độ mềm khớp <output id="aeSharpOut">' + sharpness + '</output><input type="range" id="aeSharp" min="2" max="8" step="0.5" value="' + sharpness + '"></label><label class="vnField">Độ mượt da <output id="aeSmoothOut">' + smoothing + '</output><input type="range" id="aeSmooth" min="0" max="12" step="1" value="' + smoothing + '"></label>'
          : "") +
        '<label class="vnField">Cách biến dạng da<select id="aeSkin"><option value="dq"' + (!linearSkin ? " selected" : "") + '>Giữ khối khớp (khuyên dùng)</option><option value="linear"' + (linearSkin ? " selected" : "") + '>Tuyến tính (như đa số phần mềm)</option></select></label><p class="meta">“Giữ khối” tránh khuỷu tay, đầu gối bị bóp méo và cổ tay xoắn như giấy kẹo khi gập mạnh. Chỉ áp dụng trong Studio; GLB mở ở phần mềm khác vẫn dùng kiểu tuyến tính.</p>' +
        (copiedFrom ? '<div class="aeRow"><button type="button" class="outline" id="aeUncopy">Bỏ rig đã chép</button></div>' : "") +
        "</section>" +
        (rigState === "bound" ? copySection() : "") +
        graftSection();
      if (rigState === "rigged") {
        const names = rigBones(work).map((b) => b.name);
        html +=
          '<section class="aeSec"><h3>Ánh xạ xương</h3><p class="meta">Ghép xương của mô hình với khung chuẩn để chuyển animation giữa các nhân vật.</p><button type="button" class="outline" id="aeAutoMap">Tự nhận diện lại</button><div class="aeMap">' +
          SLOTS.map(
            ([slot, label]) =>
              '<label><span>' + esc(label) + (CORE_SLOTS.includes(slot) ? " *" : "") + '</span><select data-slot="' + slot + '"><option value="">—</option>' +
              names.map((n) => '<option' + (rigMap?.[slot] === n ? " selected" : "") + ' value="' + esc(n) + '">' + esc(n) + "</option>").join("") +
              "</select></label>",
          ).join("") +
          "</div></section>";
      }
    }
    panel.innerHTML = html;
    const on = (id, ev, fn) => panel.querySelector(id) && (panel.querySelector(id)[ev] = fn);
    if (rigState === "bound" || rigState === "rigged") {
      brush.mount(panel.querySelector(".aeSec"), rigBones(rigRoot || work).map(b => b.name),
        rigMap?.[activeMarker?.userData.key] || rigMap?.LeftForeArm);
    }
    on("#aeAuto", "onclick", startAutoRig);
    on("#aeCopyRig", "onclick", () => copyRig(panel.querySelector("#aeCopyFrom").value, panel.querySelector("#aeCopyClips").checked));
    on("#aeUncopy", "onclick", removeCopiedRig);
    on("#aeGraft", "onclick", applyGraft);
    on("#aeUngraft", "onclick", () => {
      dropGraft();
      markDirty();
      drawPanel();
    });
    on("#aeGraftFrom", "onchange", (e) => (graftOpt.donor = e.target.value));
    on("#aeGraftClips", "onchange", (e) => (graftOpt.clips = e.target.checked));
    on("#aeGraftBody", "onchange", (e) => (graftOpt.bodyFace = e.target.checked));
    panel.querySelectorAll("[data-graft]").forEach((r) => {
      r.oninput = () => (r.previousElementSibling.textContent = (+r.value).toFixed(3) + (r.dataset.graft === "scale" ? "×" : ""));
      r.onchange = () => {
        graftOpt[r.dataset.graft] = +r.value;
        if (graft) applyGraft();
      };
    });
    on("#aeBind", "onclick", bind);
    on("#aeMirror", "onchange", (e) => (mirror = e.target.checked));
    on("#aeSharp", "oninput", (e) => (panel.querySelector("#aeSharpOut").textContent = e.target.value));
    on("#aeSmooth", "oninput", (e) => (panel.querySelector("#aeSmoothOut").textContent = e.target.value));
    on("#aeSmooth", "onchange", (e) => {
      smoothing = +e.target.value;
      if (rigState === "bound") {
        work.remove(rigRoot);
        bind();
      }
    });
    on("#aeSkin", "onchange", (e) => {
      linearSkin = e.target.value === "linear";
      setLinearSkinning(work, linearSkin);
      markDirty();
    });
    on("#aeSharp", "onchange", (e) => {
      sharpness = +e.target.value;
      if (rigState === "bound") {
        work.remove(rigRoot);
        bind();
      }
    });
    on("#aeRedo", "onclick", () => {
      dropGraft();
      work.remove(rigRoot);
      rigRoot = null;
      for (const c of work.children) c.visible = true;
      rigState = "draft";
      stopPreview();
      buildMarkers();
      drawPanel();
    });
    on("#aeJointEdit", "onchange", (e) => {
      jointEdit = e.target.checked;
      stopPreview();
      if (!jointEdit) gizmo.detach();
      else if (activeMarker) gizmo.attach(activeMarker);
      hint(jointEdit ? "Bấm vào khớp rồi kéo mũi tên. Da giữ nguyên, khớp xoay quanh điểm mới." : "");
    });
    on("#aeAutoMap", "onclick", () => {
      rigMap = autoMapBones(rigBones(work));
      markDirty();
      buildMarkers();
      drawPanel();
    });
    panel.querySelectorAll("[data-slot]").forEach(
      (sel) =>
        (sel.onchange = () => {
          if (sel.value) rigMap[sel.dataset.slot] = sel.value;
          else delete rigMap[sel.dataset.slot];
          markDirty();
          buildMarkers();
          drawPanel();
        }),
    );
  }

  function drawAnim() {
    const ready = (rigState === "rigged" || rigState === "bound") && rigMap;
    const missing = ready ? missingCore(rigMap) : [];
    const kept = clips.filter((c) => !removed.has(c));
    const sources = project.assets.filter(
      (a) => a.kind === "glb" && a.id !== asset.id && !a.interiorModel && a.clips?.length && (a.rigMap || a.animationLibrary),
    );
    // Older assets were saved before face-only clips were flagged: read them
    // once and redraw, so those clips show up greyed out.
    const unknown = sources.filter((a) => !a.faceClips);
    if (unknown.length)
      Promise.all(
        unknown.map(async (a) => {
          if (!sourceCache.has(a.id)) sourceCache.set(a.id, await readGlb(a.data));
          a.faceClips = faceOnlyClips(sourceCache.get(a.id).animations, sourceCache.get(a.id).scene);
        }),
      )
        .then(() => {
          if (tab !== "anim" || !dlg.open) return;
          const pick = panel.querySelector("#aeLib")?.value;
          drawAnim();
          const lib = panel.querySelector("#aeLib");
          if (pick && [...lib.options].some((o) => o.value === pick && !o.disabled)) lib.value = pick;
        })
        .catch(() => {});
    const libraryOptions =
      '<optgroup label="Có sẵn">' +
      BUILTIN_CLIPS.map((c) => '<option value="builtin:' + c.id + '">' + esc(c.name) + "</option>").join("") +
      "</optgroup>" +
      sources
        .map(
          (a) =>
            '<optgroup label="' + esc((a.animationLibrary ? "Đã nhập · " : "") + a.name) + '">' +
            a.clips
              .map((c) =>
                a.faceClips?.includes(c)
                  ? '<option disabled title="Clip chỉ đổi biểu cảm khuôn mặt, không có chuyển động xương">' + esc(c) + " · chỉ khuôn mặt</option>"
                  : '<option value="asset|' + esc(a.id) + "|" + esc(c) + '">' + esc(c) + "</option>",
              )
              .join("") +
            "</optgroup>",
        )
        .join("");
    panel.innerHTML =
      '<section class="aeSec"><h3>Clip trong asset (' + kept.length + ")</h3>" +
      (kept.length
        ? '<div class="aeClips">' +
          kept
            .map(
              (c, i) =>
                '<div class="aeClip"><button type="button" class="ic" data-play="' + clips.indexOf(c) + '" title="Xem thử">▶</button><input data-rename="' + clips.indexOf(c) + '" value="' + esc(c.name) + '" aria-label="Tên clip"><button type="button" class="ic" data-trim="' + clips.indexOf(c) + '" title="Cắt một đoạn thành clip mới" aria-label="Cắt clip">✂</button><button type="button" class="ic" data-remove="' + clips.indexOf(c) + '" title="Xoá clip" aria-label="Xoá clip">✕</button></div>' +
                (trimming === c
                  ? '<div class="aeRow aeTrim"><label>Từ <input type="number" id="aeTrimA" min="0" step="0.05" value="0"> s</label><label>đến <input type="number" id="aeTrimB" min="0" step="0.05" value="' + c.clip.duration.toFixed(2) + '"> s</label><button type="button" class="outline" id="aeTrimGo">Cắt</button></div>'
                  : ""),
            )
            .join("") +
          "</div>"
        : '<p class="meta">Chưa có clip nào.</p>') +
      "</section>" +
      '<section class="aeSec"><h3>Thư viện animation</h3>' +
      (!ready
        ? '<p class="aeWarn">Asset cần có xương. Vào tab Rig để tự động rig trước.</p>'
        : missing.length
          ? '<p class="aeWarn">Rig thiếu: ' + missing.map((s) => esc(SLOT_LABEL[s])).join(", ") + ". Hoàn tất ánh xạ ở tab Rig.</p>"
          : "") +
      '<label class="vnField">Động tác<select id="aeLib">' + libraryOptions + '</select></label><label class="aeCheck"><input type="checkbox" id="aeIk"' + (keepContacts ? " checked" : "") + '> Giữ điểm chạm (chân bám sàn, tay chạm nhau / chạm người)</label><div class="aeRow"><button type="button" class="outline" id="aePreview"' + (!ready ? " disabled" : "") + '>Xem thử trên asset</button></div><label class="vnField">Tên clip khi thêm<input id="aeNewName" maxlength="60"></label><button type="button" class="accent" id="aeAdd"' + (!ready ? " disabled" : "") + ">＋ Thêm vào asset</button>" +
      '<p class="meta">Động tác được chuyển sang khung xương của asset này, tự co giãn theo chiều dài chân tay. Có thể nhập thêm GLB chứa animation (ví dụ tải từ Mixamo) để bổ sung thư viện.</p><button type="button" class="outline" id="aeImport">Nhập GLB animation…</button><input type="file" id="aeImportFile" accept=".glb" hidden></section>' +
      mocapSection(ready && !missing.length);
    const lib = panel.querySelector("#aeLib");
    const nameField = panel.querySelector("#aeNewName");
    const syncName = () => (nameField.value = lib.selectedOptions[0]?.textContent || "");
    lib.onchange = () => {
      syncName();
      pendingClip = null;
    };
    syncName();
    panel.querySelector("#aeIk").onchange = (e) => {
      keepContacts = e.target.checked;
      pendingClip = null;
    };
    panel.querySelector("#aePreview").onclick = () => preview(lib.value).catch((e) => tell(e.message));
    panel.querySelector("#aeAdd").onclick = async (e) => {
      // Read the choice before any await: the source GLB may take seconds to
      // parse, and the author can pick another motion meanwhile.
      const id = lib.value;
      const typed = nameField.value.trim();
      const button = e.currentTarget;
      button.disabled = true;
      try {
        const clip = pendingClip && pendingId === id ? pendingClip : await preview(id);
        if (!clip) return;
        const base = typed || clip.name;
        let name = base;
        const used = new Set(clips.filter((c) => !removed.has(c)).map((c) => c.name));
        for (let n = 2; used.has(name); n++) name = base + " " + n;
        clip.name = name;
        clips.push({ clip, name, orig: null });
        pendingClip = null;
        markDirty();
        tell("Đã thêm clip “" + name + "”. Bấm Lưu để ghi vào asset.");
        if (tab === "anim") drawAnim();
      } catch (err) {
        tell(err.message);
      } finally {
        button.disabled = false;
      }
    };
    panel.querySelectorAll("[data-play]").forEach((b) => (b.onclick = () => play(effectiveClip(clips[+b.dataset.play].clip), clips[+b.dataset.play].name)));
    panel.querySelectorAll("[data-rename]").forEach(
      (inp) =>
        (inp.onchange = () => {
          const c = clips[+inp.dataset.rename];
          const v = inp.value.trim();
          if (!v || clips.some((o) => o !== c && !removed.has(o) && o.name === v)) {
            inp.value = c.name;
            return tell("Tên clip trống hoặc bị trùng.");
          }
          c.name = v;
          markDirty();
        }),
    );
    panel.querySelectorAll("[data-trim]").forEach(
      (b) =>
        (b.onclick = () => {
          const c = clips[+b.dataset.trim];
          trimming = trimming === c ? null : c;
          drawAnim();
        }),
    );
    panel.querySelector("#aeTrimGo")?.addEventListener("click", () => {
      const c = trimming;
      const a = +panel.querySelector("#aeTrimA").value,
        b = +panel.querySelector("#aeTrimB").value;
      if (!(b - a > 0.02)) return tell("Đoạn cắt phải dài hơn 0,02 giây.");
      const clip = trimClip(effectiveClip(c.clip), a, b);
      const used = new Set(clips.map((x) => x.name));
      let name = c.name + " (cắt)";
      for (let k = 2; used.has(name); k++) name = c.name + " (cắt " + k + ")";
      clip.name = name;
      clips.push({ clip, name, orig: null });
      trimming = null;
      markDirty();
      drawAnim();
      play(clip, name);
    });
    panel.querySelectorAll("[data-remove]").forEach(
      (b) =>
        (b.onclick = () => {
          removed.add(clips[+b.dataset.remove]);
          stopPreview();
          markDirty();
          drawAnim();
        }),
    );
    bindMocap();
    panel.querySelector("#aeImport").onclick = () => panel.querySelector("#aeImportFile").click();
    panel.querySelector("#aeImportFile").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        status("Đang nhập " + f.name + "…");
        const a = await onImportLibrary(f);
        status("");
        tell("Đã thêm " + a.clips.length + " động tác từ " + a.name + " vào thư viện.");
        drawAnim();
      } catch (err) {
        status("");
        tell(err.message);
      }
    };
  }

  // --- posing & pose-to-pose animation -------------------------------------
  // Pull mode: drag a hand, foot, the hips or the head and the body follows
  // (pose prior learnt from this asset's clips + IK). Rotate mode: turn one
  // joint. Keyed poses become an in-place clip.
  const poseProxy = new T.Object3D();
  scene.add(poseProxy);
  const pinMat = new T.MeshBasicMaterial({ color: 0xe0605a, depthTest: false, transparent: true });
  let poseNow = null,
    poseSel = null,
    poseMode = "pull",
    natural = 0.25,
    poseBase = null,
    dragPins = null,
    prior = null,
    priorKey = "",
    poseSource = null,
    poseSourceTime = 0;
  const pins = new Set(["LeftFoot", "RightFoot"]);
  const poseHistory = [];
  const poseLibrary = structuredClone(asset.poseLibrary?.poses || []);
  const poseSequence = structuredClone(asset.poseLibrary?.sequence || []).filter((key) => poseLibrary.some((p) => p.id === key.id));
  const poseOpt = { name: "", interpolation: "smooth", loop: true, inPlace: true, ...asset.poseLibrary?.options };
  let poseId = poseLibrary.reduce((max, p) => Math.max(max, p.id), 0);
  let activePose = poseLibrary[0]?.id;
  function resetPoseLibrary() {
    poseLibrary.length = poseSequence.length = poseHistory.length = 0;
    activePose = poseNow = poseSel = prior = poseSource = null;
    poseSourceTime = 0;
  }
  const PIN_LABEL = { LeftHand: "Tay trái", RightHand: "Tay phải", LeftFoot: "Chân trái", RightFoot: "Chân phải" };
  const poseReady = () => (rigState === "rigged" || rigState === "bound") && rigMap && !missingCore(rigMap).length;
  const slotBone = (key) => (rigState === "bound" ? boundBones?.[key] : boneFor(key)) || null;
  const slotBones = () => Object.fromEntries(SLOTS.map(([k]) => [k, slotBone(k)]).filter(([, b]) => b));
  function poseBones() {
    const list = [],
      seen = new Set();
    (rigRoot || work).traverse((n) => {
      if (n.isBone && !seen.has(n.name)) {
        seen.add(n.name);
        list.push(n);
      }
    });
    return list;
  }
  const hipsBone = () => slotBone("Hips");
  const restAll = () => {
    restoreRest();
    if (rigRoot) restoreBound();
    work.updateMatrixWorld(true);
  };
  function enterPose() {
    stopPreview();
    if (poseNow && poseReady()) applyPose(poseNow, poseBones(), hipsBone());
  }
  function leavePose() {
    gizmo.detach();
    gizmo.setMode("translate");
    gizmo.setSpace("world");
    if (poseReady() && !mixer) poseNow = capturePose(poseBones(), hipsBone());
    poseSel = null;
    stopPreview();
  }
  // Prior from the asset's own body clips, rebuilt when the clip list changes.
  function getPrior() {
    const kept = clips.filter((c) => !removed.has(c));
    const key = kept.map((c) => c.name).join("|") + "#" + rigState;
    if (prior && priorKey === key) return prior;
    const bones = poseBones(),
      hips = hipsBone();
    const keep = capturePose(bones, hips);
    const face = new Set(faceOnlyClips(kept.map((c) => c.clip), work));
    prior = new PosePrior(slotBones(), work, 1);
    for (const c of kept) {
      if (face.has(c.clip.name)) continue;
      restAll();
      prior.addClip(effectiveClip(c.clip), bones, hips);
    }
    priorKey = key;
    applyPose(keep, bones, hips);
    return prior;
  }
  function paintPoseMarkers() {
    for (const m of markers.children) {
      const k = m.userData.key;
      if (!k) continue;
      m.material = k === poseSel ? markerOn : pins.has(k) ? pinMat : markerMat;
      m.scale.setScalar(markerSize * (EFFECTORS.includes(k) ? 1.35 : 1));
    }
  }
  function selectPoseSlot(key) {
    if (!poseReady()) return;
    if (mixer) {
      stopPreview();
      if (poseNow) applyPose(poseNow, poseBones(), hipsBone());
    }
    const b = slotBone(key);
    if (!b) return;
    poseSel = key;
    const joint = panel.querySelector("#aePoseJoint");
    if (joint) joint.value = key;
    work.updateMatrixWorld(true);
    poseProxy.position.copy(b.getWorldPosition(new T.Vector3()));
    poseProxy.quaternion.copy(b.getWorldQuaternion(new T.Quaternion()));
    const pull = poseMode === "pull" && EFFECTORS.includes(key);
    gizmo.setMode(pull ? "translate" : "rotate");
    gizmo.setSpace(pull ? "world" : "local");
    gizmo.attach(poseProxy);
    paintPoseMarkers();
    hint(
      SLOT_LABEL[key] +
        (pull
          ? " · kéo mũi tên để dời, cơ thể tự theo" + (pins.size ? " (đang ghim: " + [...pins].map((p) => PIN_LABEL[p]).join(", ") + ")" : "")
          : " · kéo vòng tròn để xoay khớp"),
    );
  }
  gizmo.addEventListener("dragging-changed", (e) => {
    if (tab !== "pose" || gizmo.object !== poseProxy) return;
    const bones = poseBones(),
      hips = hipsBone();
    if (e.value) {
      poseBase = capturePose(bones, hips);
      work.updateMatrixWorld(true);
      dragPins = {};
      for (const k of pins) if (k !== poseSel && slotBone(k)) dragPins[k] = slotBone(k).getWorldPosition(new T.Vector3());
    } else {
      poseNow = capturePose(bones, hips);
      if (poseBase && poseChanged(poseBase, poseNow)) rememberPose(poseBase);
      poseBase = dragPins = null;
      // The gizmo stays on the joint, which IK may have moved.
      const b = slotBone(poseSel);
      if (b) {
        poseProxy.position.copy(b.getWorldPosition(new T.Vector3()));
        poseProxy.quaternion.copy(b.getWorldQuaternion(new T.Quaternion()));
      }
    }
  });
  function poseDrag() {
    const b = slotBone(poseSel);
    if (!b || !poseBase) return;
    const bones = poseBones(),
      hips = hipsBone(),
      slots = slotBones();
    if (gizmo.mode === "rotate") {
      applyPose(poseBase, bones, hips);
      const parent = b.parent.getWorldQuaternion(new T.Quaternion());
      b.quaternion.copy(parent.invert().multiply(poseProxy.quaternion));
      b.updateMatrixWorld(true);
      // Pinned hands and feet stay put unless their own chain is turned.
      for (const [k, goal] of Object.entries(dragPins)) {
        const chain = LIMBS[k];
        if (!chain || chain.includes(poseSel)) continue;
        const [x, y, z] = chain.map((s) => slots[s]);
        if (x && y && z) {
          const pole = new T.Vector3(0, k.endsWith("Hand") ? -0.35 : 0, k.endsWith("Hand") ? -1 : 1);
          reachPoseLimb(x, y, z, goal, pole.applyQuaternion(work.getWorldQuaternion(new T.Quaternion())));
        }
      }
    } else {
      const usePrior = natural > 0 ? getPrior() : null;
      solvePose({
        slots,
        bones,
        hips,
        base: poseBase,
        targets: { ...dragPins, [poseSel]: poseProxy.position.clone() },
        active: poseSel,
        prior: usePrior?.size ? usePrior : null,
        natural,
        space: work,
      });
    }
    refreshMarkers();
  }
  function poseChanged(a, b) {
    return a.hips?.some((v, i) => Math.abs(v - b.hips[i]) > 1e-6) ||
      Object.entries(a.q).some(([name, values]) => {
        const q = b.q[name];
        if (!q) return true;
        const sign = values.reduce((dot, v, i) => dot + v * q[i], 0) < 0 ? -1 : 1;
        return values.some((v, i) => Math.abs(v - sign * q[i]) > 1e-5);
      });
  }
  function rememberPose(pose) {
    poseHistory.push(pose);
    if (poseHistory.length > 30) poseHistory.shift();
    const undo = panel.querySelector("#aePoseUndo");
    if (undo) undo.disabled = false;
  }
  function currentPose() {
    if (mixer && poseNow) return poseNow;
    return capturePose(poseBones(), hipsBone());
  }
  function editPose(apply, record = true) {
    const previous = currentPose();
    stopPreview();
    restAll();
    apply();
    poseNow = capturePose(poseBones(), hipsBone());
    if (record && poseChanged(previous, poseNow)) rememberPose(previous);
    if (poseSel) selectPoseSlot(poseSel);
    refreshMarkers();
  }
  function addLibraryPose(pose, name = "") {
    const base = name.slice(0, 60) || "Dáng " + (poseId + 1);
    const used = new Set(poseLibrary.map((p) => p.name));
    let unique = base;
    for (let n = 2; used.has(unique); n++) unique = base.slice(0, 54) + " " + n;
    const entry = { id: ++poseId, name: unique, pose };
    poseLibrary.push(entry);
    activePose = entry.id;
    markDirty();
  }
  function poseClip() {
    if (poseSequence.length < 2) throw Error("Cần ít nhất 2 dáng trong chuỗi.");
    const bones = poseBones();
    const hips = hipsBone();
    const saved = capturePose(bones, hips);
    restAll();
    const rest = capturePose(bones, hips);
    hips.parent.updateMatrixWorld(true);
    const hipsParent = hips.parent.matrixWorld.clone();
    applyPose(saved, bones, hips);
    let time = 0;
    const keys = poseSequence.map((key, i) => ({
      pose: poseLibrary.find((p) => p.id === key.id).pose,
      time: i === 0 ? 0 : (time += key.gap),
    }));
    return posesToClip(keys, {
      name: poseOpt.name.trim() || "Pose " + (clips.length + 1),
      hips: hips.name,
      hipsParent,
      rest,
      inPlace: poseOpt.inPlace,
      loop: poseOpt.loop,
      interpolation: poseOpt.interpolation,
    });
  }
  function drawPose() {
    if (!poseReady()) {
      panel.innerHTML =
        '<section class="aeSec"><h3>Tạo dáng</h3><p class="aeWarn">Asset cần có rig đủ xương. Vào tab Rig để tự động rig hoặc chép rig trước.</p></section>';
      return;
    }
    const kept = clips.filter((c) => !removed.has(c));
    const face = new Set(faceOnlyClips(kept.map((c) => c.clip), work));
    const body = kept.filter((c) => !face.has(c.clip.name));
    const learned = prior && priorKey ? prior.size : 0;
    const selected = poseLibrary.find((p) => p.id === activePose);
    const availableSlots = Object.keys(slotBones());
    if (!kept.includes(poseSource)) poseSource = kept[0];
    panel.innerHTML =
      '<section class="aeSec"><h3>Chỉnh dáng</h3>' +
      '<div class="aeSeg" role="group" aria-label="Cách chỉnh"><button type="button" data-pmode="pull"' + (poseMode === "pull" ? ' class="on"' : "") + '>Kéo điểm</button><button type="button" data-pmode="rotate"' + (poseMode === "rotate" ? ' class="on"' : "") + ">Xoay khớp</button></div>" +
      '<p class="meta">' +
      (poseMode === "pull"
        ? "Bấm chấm lớn (tay, chân, hông, đầu) rồi kéo: cả người tự xoay theo cho tự nhiên. Chấm đỏ là điểm đang ghim, đứng yên khi kéo chỗ khác."
        : "Bấm một chấm khớp rồi kéo vòng tròn để xoay riêng khớp đó.") +
      "</p>" +
      '<label class="vnField">Khớp<select id="aePoseJoint"><option value="">Chọn khớp</option>' + availableSlots.map((k) => '<option value="' + k + '"' + (k === poseSel ? " selected" : "") + '>' + esc(SLOT_LABEL[k]) + '</option>').join("") + '</select></label>' +
      '<label class="vnField">Độ tự nhiên · ' + Math.round(natural * 100) + '%<input type="range" id="aeNatural" min="0" max="1" step="0.05" value="' + natural + '"' + (body.length ? "" : " disabled") + "></label>" +
      '<p class="meta">' +
      (body.length
        ? "Học dáng từ " + body.length + " clip của asset" + (learned ? " (" + learned + " khung hình)" : "") + ". 0% = chỉ IK."
        : "Asset chưa có clip chuyển động để học: chỉ dùng IK.") +
      "</p>" +
      '<div class="aeRow aePins">Ghim: ' +
      Object.entries(PIN_LABEL)
        .map(([k, l]) => '<label class="aeCheck"><input type="checkbox" data-pin="' + k + '"' + (pins.has(k) ? " checked" : "") + "> " + l + "</label>")
        .join("") +
      "</div>" +
      '<div class="aeRow"><button type="button" class="outline" id="aePoseRest">Về dáng gốc</button><button type="button" class="outline" id="aePoseUndo"' + (poseHistory.length ? "" : " disabled") + '>Hoàn tác dáng</button></div>' +
      (kept.length
        ? '<div class="aeRow"><select id="aePoseClip" aria-label="Lấy dáng từ clip">' + kept.map((c) => '<option value="' + clips.indexOf(c) + '"' + (c === poseSource ? " selected" : "") + ">" + esc(c.name) + "</option>").join("") + '</select><input type="number" id="aePoseAt" min="0" step="0.1" value="' + poseSourceTime + '" aria-label="Giây"><button type="button" class="outline" id="aePoseTake">Lấy dáng</button></div>'
        : "") +
      "</section>" +
      '<section class="aeSec"><h3>Thư viện dáng</h3>' +
      (!selected ? '<p class="meta">Lưu các dáng trước, rồi dùng chúng để ghép animation.</p>' :
        '<label class="vnField">Dáng đã lưu<select id="aePoseLibrary">' + poseLibrary.map((p) => '<option value="' + p.id + '"' + (p.id === activePose ? " selected" : "") + '>' + esc(p.name) + '</option>').join("") + '</select></label>' +
        '<label class="vnField">Tên dáng<input type="text" id="aePoseLabel" maxlength="60" value="' + esc(selected.name) + '"></label>' +
        '<div class="aeRow"><button type="button" class="outline" id="aePoseLoad">Đặt dáng</button><button type="button" class="outline" id="aePoseUpdate">Ghi lại</button><button type="button" class="outline" id="aePoseDuplicate">Nhân bản</button><button type="button" class="outline" id="aePoseDelete">Xoá</button></div>') +
      '<div class="aeRow"><button type="button" class="accent" id="aePoseCapture">＋ Lưu dáng hiện tại</button><button type="button" class="outline" id="aePoseMirror">Lưu dáng đối xứng</button></div></section>' +
      '<section class="aeSec"><h3>Chuỗi animation</h3>' +
      (poseSequence.length ? '<div class="aeClips">' + poseSequence.map((key, i) => {
        const label = poseLibrary.find((p) => p.id === key.id).name;
        return '<div class="aeClip" style="grid-template-columns:30px minmax(0,1fr) 62px 30px 30px 30px">' +
          '<button type="button" class="ic" data-key-show="' + i + '" aria-label="Đặt dáng ' + esc(label) + '" title="Đặt dáng">●</button>' +
          '<span class="aePoseName">' + esc(label) + '</span>' +
          (i === 0 ? '<span class="meta">Bắt đầu</span>' : '<input type="number" data-key-gap="' + i + '" min="0.05" max="30" step="0.05" value="' + key.gap + '" title="Số giây từ dáng trước" aria-label="Số giây từ dáng trước">') +
          '<button type="button" class="ic" data-key-up="' + i + '" aria-label="Đưa lên" title="Đưa lên"' + (i === 0 ? ' disabled' : '') + '>↑</button>' +
          '<button type="button" class="ic" data-key-down="' + i + '" aria-label="Đưa xuống" title="Đưa xuống"' + (i === poseSequence.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '<button type="button" class="ic" data-key-remove="' + i + '" aria-label="Bỏ khỏi chuỗi" title="Bỏ khỏi chuỗi">✕</button></div>';
      }).join("") + '</div>' : '<p class="meta">Chọn một dáng trong thư viện rồi thêm vào chuỗi.</p>') +
      '<button type="button" class="outline" id="aePoseAppend"' + (!selected ? ' disabled' : '') + '>＋ Thêm dáng đã chọn vào chuỗi</button>' +
      '</section><section class="aeSec"><h3>Tạo clip</h3>' +
      '<label class="vnField">Tên clip<input id="aePoseName" maxlength="60" placeholder="Pose ' + (clips.length + 1) + '" value="' + esc(poseOpt.name) + '"></label>' +
      '<label class="vnField">Chuyển giữa các pose<select id="aePoseInterp"><option value="smooth">Êm (chậm lại ở mỗi pose)</option><option value="spline">Liền mạch (đường cong)</option><option value="linear">Đều</option></select></label>' +
      '<label class="aeCheck"><input type="checkbox" id="aePoseLoop"' + (poseOpt.loop ? " checked" : "") + "> Lặp lại (quay về pose 1)</label>" +
      '<label class="aeCheck"><input type="checkbox" id="aePoseInPlace"' + (poseOpt.inPlace ? " checked" : "") + "> Tại chỗ (hông không trôi ngang)</label>" +
      '<div class="aeRow"><button type="button" class="outline" id="aePosePlay"' + (poseSequence.length < 2 ? " disabled" : "") + '>▶ Xem thử</button><button type="button" class="accent" id="aePoseMake"' + (poseSequence.length < 2 ? " disabled" : "") + ">＋ Tạo clip</button></div></section>";
    paintPoseMarkers();
    const q = (sel) => panel.querySelector(sel);
    panel.querySelectorAll("[data-pmode]").forEach(
      (b) =>
        (b.onclick = () => {
          poseMode = b.dataset.pmode;
          if (poseSel) selectPoseSlot(poseSel);
          drawPose();
        }),
    );
    q("#aeNatural").oninput = (e) => {
      natural = +e.target.value;
      e.target.previousSibling.textContent = "Độ tự nhiên · " + Math.round(natural * 100) + "%";
    };
    panel.querySelectorAll("[data-pin]").forEach(
      (c) =>
        (c.onchange = () => {
          c.checked ? pins.add(c.dataset.pin) : pins.delete(c.dataset.pin);
          paintPoseMarkers();
        }),
    );
    const update = () => {
      markDirty();
      drawPose();
    };
    const show = (p) => editPose(() => applyPose(p, poseBones(), hipsBone()));
    q("#aePoseJoint").onchange = (e) => {
      if (e.target.value) selectPoseSlot(e.target.value);
      else {
        poseSel = null;
        gizmo.detach();
        paintPoseMarkers();
        hint("");
      }
    };
    q("#aePoseRest").onclick = () => editPose(() => {});
    q("#aePoseUndo").onclick = () => {
      const previous = poseHistory.pop();
      if (!previous) return;
      editPose(() => applyPose(previous, poseBones(), hipsBone()), false);
      q("#aePoseUndo").disabled = !poseHistory.length;
    };
    if (poseSource) {
      q("#aePoseClip").onchange = (e) => (poseSource = clips[+e.target.value]);
      q("#aePoseAt").oninput = (e) => (poseSourceTime = Math.max(0, +e.target.value || 0));
      q("#aePoseTake").onclick = () => editPose(() => {
        poseFromClip(effectiveClip(poseSource.clip), poseSourceTime, poseBones(), hipsBone());
      });
    }
    q("#aePoseCapture").onclick = () => {
      addLibraryPose(currentPose());
      drawPose();
    };
    q("#aePoseMirror").onclick = () => {
      const current = currentPose();
      const bones = poseBones();
      const hips = hipsBone();
      stopPreview();
      restAll();
      const rest = capturePose(bones, hips);
      const result = mirrorPose(current, rest, { slots: slotBones(), bones, hips, space: work });
      applyPose(current, bones, hips);
      addLibraryPose(result, (selected?.name || "Dáng " + (poseId + 1)) + " · đối xứng");
      show(result);
      drawPose();
    };
    if (selected) {
      q("#aePoseLibrary").onchange = (e) => {
        activePose = +e.target.value;
        show(poseLibrary.find((p) => p.id === activePose).pose);
        drawPose();
      };
      q("#aePoseLabel").onchange = (e) => {
        const name = e.target.value.trim();
        if (!name || poseLibrary.some((p) => p !== selected && p.name === name)) {
          e.target.value = selected.name;
          return tell("Tên dáng trống hoặc bị trùng.");
        }
        if (name !== selected.name) {
          selected.name = name;
          q("#aePoseLibrary").selectedOptions[0].textContent = name;
          poseSequence.forEach((key, i) => {
            if (key.id !== selected.id) return;
            const button = q('[data-key-show="' + i + '"]');
            button.setAttribute("aria-label", "Đặt dáng " + name);
            button.nextElementSibling.textContent = name;
          });
          markDirty();
        }
      };
      q("#aePoseLoad").onclick = () => show(selected.pose);
      q("#aePoseUpdate").onclick = () => {
        selected.pose = currentPose();
        markDirty();
        tell("Đã ghi lại dáng “" + selected.name + "”.");
      };
      q("#aePoseDuplicate").onclick = () => {
        addLibraryPose(selected.pose, selected.name + " · bản sao");
        show(selected.pose);
        drawPose();
      };
      q("#aePoseDelete").onclick = () => {
        if (poseSequence.some((key) => key.id === selected.id)) return tell("Bỏ dáng này khỏi chuỗi trước khi xoá.");
        poseLibrary.splice(poseLibrary.indexOf(selected), 1);
        activePose = poseLibrary[0]?.id;
        update();
      };
      q("#aePoseAppend").onclick = () => {
        poseSequence.push({ id: selected.id, gap: poseSequence.length ? 0.8 : 0 });
        update();
      };
    }
    panel.querySelectorAll("[data-key-show]").forEach((b) => (b.onclick = () => {
      activePose = poseSequence[+b.dataset.keyShow].id;
      show(poseLibrary.find((p) => p.id === activePose).pose);
      drawPose();
    }));
    panel.querySelectorAll("[data-key-gap]").forEach((inp) => (inp.onchange = () => {
      const key = poseSequence[+inp.dataset.keyGap];
      key.gap = Math.min(30, Math.max(0.05, +inp.value || 0.8));
      inp.value = key.gap;
      markDirty();
    }));
    const moveKey = (from, to) => {
      const here = poseSequence[from];
      const there = poseSequence[to];
      if (!there) return;
      [here.id, there.id] = [there.id, here.id];
      update();
    };
    panel.querySelectorAll("[data-key-up]").forEach((b) => (b.onclick = () => moveKey(+b.dataset.keyUp, +b.dataset.keyUp - 1)));
    panel.querySelectorAll("[data-key-down]").forEach((b) => (b.onclick = () => moveKey(+b.dataset.keyDown, +b.dataset.keyDown + 1)));
    panel.querySelectorAll("[data-key-remove]").forEach((b) => (b.onclick = () => {
      poseSequence.splice(+b.dataset.keyRemove, 1);
      update();
    }));
    q("#aePoseInterp").value = poseOpt.interpolation;
    q("#aePoseName").oninput = (e) => {
      poseOpt.name = e.target.value;
      markDirty();
    };
    for (const [selector, key] of [["#aePoseInterp", "interpolation"], ["#aePoseLoop", "loop"], ["#aePoseInPlace", "inPlace"]]) {
      q(selector).onchange = (e) => {
        poseOpt[key] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
        markDirty();
      };
    }
    q("#aePosePlay").onclick = () => {
      try {
        if (!mixer) poseNow = capturePose(poseBones(), hipsBone());
        gizmo.detach();
        const clip = poseClip();
        play(clip, "Xem thử · " + clip.name, poseOpt.loop);
        hint("Bấm một chấm khớp để quay lại chỉnh dáng.");
      } catch (e) {
        tell(e.message);
      }
    };
    q("#aePoseMake").onclick = () => {
      try {
        if (!mixer) poseNow = capturePose(poseBones(), hipsBone());
        const clip = poseClip();
        const used = new Set(clips.filter((c) => !removed.has(c)).map((c) => c.name));
        let name = clip.name;
        for (let n = 2; used.has(name); n++) name = clip.name + " " + n;
        clip.name = name;
        clips.push({ clip: effectiveClip(clip, -1), name, orig: null });
        markDirty();
        gizmo.detach();
        play(clip, name, poseOpt.loop);
        tell("Đã tạo clip “" + name + "” (" + clip.duration.toFixed(2) + " s). Bấm Lưu để ghi vào asset.");
        drawPose();
      } catch (e) {
        tell(e.message);
      }
    };
  }

  // --- video to motion & BVH ---------------------------------------------------
  const mocapOpt = { quality: "full", fps: 30, smooth: 2, inPlace: true, start: 0, end: 0 };
  let mocapFile = null,
    mocapTrack = null, // landmarks of the last analysed video
    mocapAbort = null;
  function mocapSection(ok) {
    const busy = !!mocapAbort;
    return (
      '<section class="aeSec"><h3>Video → chuyển động</h3>' +
      (!ok ? '<p class="aeWarn">Cần rig đủ xương (tab Rig) để chuyển chuyển động lên asset.</p>' : "") +
      '<p class="meta">Quay một người cả thân, đứng yên máy, đủ sáng. Phân tích chạy ngay trong trình duyệt (MediaPipe Pose); lần đầu cần mạng để tải mô hình, video không gửi đi đâu.</p>' +
      '<div class="aeRow"><button type="button" class="outline" id="aeMocapPick"' + (busy ? " disabled" : "") + ">Chọn video…</button><span class=\"meta\" id=\"aeMocapName\">" + esc(mocapFile?.name || "Chưa chọn video") + '</span></div><input type="file" id="aeMocapFile" accept="video/*" hidden>' +
      '<div class="aeRow"><label class="vnField">Chính xác<select id="aeMocapQ"><option value="lite">Nhanh</option><option value="full">Vừa</option><option value="heavy">Cao (chậm)</option></select></label><label class="vnField">Khung/giây<select id="aeMocapFps"><option>15</option><option>24</option><option>30</option></select></label></div>' +
      '<div class="aeRow"><label class="vnField">Từ giây<input type="number" id="aeMocapA" min="0" step="0.1" value="' + mocapOpt.start + '"></label><label class="vnField">đến giây (0 = hết)<input type="number" id="aeMocapB" min="0" step="0.1" value="' + mocapOpt.end + '"></label></div>' +
      '<label class="vnField">Làm mượt · ' + mocapOpt.smooth + '<input type="range" id="aeMocapSmooth" min="0" max="6" step="0.5" value="' + mocapOpt.smooth + '"></label>' +
      '<label class="aeCheck"><input type="checkbox" id="aeMocapInPlace"' + (mocapOpt.inPlace ? " checked" : "") + "> Tại chỗ (bỏ di chuyển ngang)</label>" +
      '<canvas id="aeMocapView" width="320" height="180" class="aeMocapView"' + (busy ? "" : " hidden") + "></canvas>" +
      '<p class="meta" id="aeMocapStatus" role="status"></p>' +
      '<div class="aeRow"><button type="button" class="accent" id="aeMocapGo"' + (!ok || !mocapFile || busy ? " disabled" : "") + ">Phân tích & tạo clip</button>" +
      (busy ? '<button type="button" class="outline" id="aeMocapStop">Huỷ</button>' : "") +
      (mocapTrack && !busy ? '<button type="button" class="outline" id="aeMocapRedo"' + (!ok ? " disabled" : "") + ">Tạo lại (đổi làm mượt / tại chỗ)</button>" : "") +
      "</div>" +
      '<h3>Nhập BVH</h3><p class="meta">Dùng cho kết quả motion capture chạy ngoài (FlowHMR, GVHMR, WHAM… xuất sang BVH), hoặc BVH từ Mixamo/CMU. Tên khớp kiểu SMPL được nhận tự động.</p>' +
      '<button type="button" class="outline" id="aeBvh"' + (!ok ? " disabled" : "") + '>Nhập file BVH…</button><input type="file" id="aeBvhFile" accept=".bvh" hidden></section>'
    );
  }
  function addMotionClip(clip, base) {
    const used = new Set(clips.filter((c) => !removed.has(c)).map((c) => c.name));
    let name = base;
    for (let n = 2; used.has(name); n++) name = base + " " + n;
    clip.name = name;
    clips.push({ clip, name, orig: null });
    markDirty();
    if (tab === "anim") drawAnim();
    play(clip, name);
    return name;
  }
  function mocapClip() {
    const sm = smoothTrack(mocapTrack, mocapOpt.smooth);
    const base = "Video · " + (mocapFile?.name || "clip").replace(/\.[^.]+$/, "");
    return { clip: landmarksToClip(sm, { root: targetRest(), map: rigMap }, { name: base, inPlace: mocapOpt.inPlace }), base };
  }
  function drawLandmarks(canvas, video, frame) {
    const g = canvas.getContext("2d");
    const W = canvas.width,
      H = Math.round((W * video.videoHeight) / Math.max(1, video.videoWidth));
    if (canvas.height !== H) canvas.height = H;
    g.drawImage(video, 0, 0, W, H);
    if (!frame.image) return;
    g.strokeStyle = "#67d5c6";
    g.lineWidth = 2;
    g.beginPath();
    for (const [a, b] of POSE_LINKS) {
      g.moveTo(frame.image[a][0] * W, frame.image[a][1] * H);
      g.lineTo(frame.image[b][0] * W, frame.image[b][1] * H);
    }
    g.stroke();
  }
  function bindMocap() {
    const q = (sel) => panel.querySelector(sel);
    if (!q("#aeMocapPick")) return;
    q("#aeMocapQ").value = mocapOpt.quality;
    q("#aeMocapFps").value = String(mocapOpt.fps);
    q("#aeMocapQ").onchange = (e) => (mocapOpt.quality = e.target.value);
    q("#aeMocapFps").onchange = (e) => (mocapOpt.fps = +e.target.value);
    q("#aeMocapA").onchange = (e) => (mocapOpt.start = Math.max(0, +e.target.value || 0));
    q("#aeMocapB").onchange = (e) => (mocapOpt.end = Math.max(0, +e.target.value || 0));
    q("#aeMocapSmooth").oninput = (e) => {
      mocapOpt.smooth = +e.target.value;
      e.target.previousSibling.textContent = "Làm mượt · " + mocapOpt.smooth;
    };
    q("#aeMocapInPlace").onchange = (e) => (mocapOpt.inPlace = e.target.checked);
    q("#aeMocapPick").onclick = () => q("#aeMocapFile").click();
    q("#aeMocapFile").onchange = (e) => {
      mocapFile = e.target.files[0] || null;
      mocapTrack = null;
      drawAnim();
    };
    if (q("#aeMocapStop")) q("#aeMocapStop").onclick = () => mocapAbort?.abort();
    if (q("#aeMocapRedo"))
      q("#aeMocapRedo").onclick = () => {
        try {
          const { clip, base } = mocapClip();
          const name = addMotionClip(clip, base);
          tell("Đã tạo lại clip “" + name + "”.");
        } catch (e) {
          tell(e.message);
        }
      };
    q("#aeMocapGo").onclick = async () => {
      if (!mocapFile) return;
      mocapAbort = new AbortController();
      const signal = mocapAbort.signal;
      drawAnim();
      try {
        const track = await trackVideo(mocapFile, {
          quality: mocapOpt.quality,
          fps: mocapOpt.fps,
          start: mocapOpt.start,
          end: mocapOpt.end > mocapOpt.start ? mocapOpt.end : Infinity,
          signal,
          onProgress: (u, text) => {
            const el = panel.querySelector("#aeMocapStatus");
            if (el) el.textContent = text + " · " + Math.round(u * 100) + "%";
          },
          onFrame: (video, frame) => {
            const c = panel.querySelector("#aeMocapView");
            if (c) drawLandmarks(c, video, frame);
          },
        });
        const found = track.frames.filter((f) => f.world).length;
        if (!found) throw Error("Không nhận ra người nào trong video.");
        mocapTrack = track;
        mocapAbort = null;
        const { clip, base } = mocapClip();
        const name = addMotionClip(clip, base);
        tell("Đã tạo clip “" + name + "” từ " + track.frames.length + " khung (" + Math.round((found / track.frames.length) * 100) + "% khung nhận ra người). Bấm Lưu để ghi vào asset.");
      } catch (e) {
        mocapAbort = null;
        if (tab === "anim") drawAnim();
        tell(e.message || String(e));
      }
    };
    q("#aeBvh").onclick = () => q("#aeBvhFile").click();
    q("#aeBvhFile").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const clip = bvhToClip(await f.text(), { root: targetRest(), map: rigMap }, { name: f.name, ik: keepContacts });
        const name = addMotionClip(clip, "BVH · " + f.name.replace(/\.bvh$/i, ""));
        tell("Đã nhập “" + name + "” (" + clip.duration.toFixed(2) + " s). Bấm Lưu để ghi vào asset.");
      } catch (err) {
        tell("Không đọc được BVH: " + (err.message || err));
      }
    };
  }

  // --- save --------------------------------------------------------------
  async function save(asNew) {
    try {
      brush.leave();
      status("Đang đóng gói GLB…");
      $(".aeSave").disabled = $(".aeSaveNew").disabled = true;
      stopPreview();
      gizmo.detach();
      if (rigState === "draft") throw Error("Hãy bấm “Gắn xương” để hoàn tất rig, hoặc chuyển sang tab khác trước khi lưu.");
      wrapper.updateMatrixWorld(true);
      const bake = new T.Matrix4().multiplyMatrices(wrapper.matrix, work.matrix);
      const softRegions = softPanel.exportRegions(bake);
      // Full-Head and many Blender exports put the armature and each
      // skinned mesh in sibling roots. Clone their graph in one pass so
      // SkeletonUtils can resolve every joint against the same clone.
      const graph = cloneRig(rigState === "bound" ? rigRoot : work);
      const objects = rigState === "bound" ? [graph] : graph.children.filter(c => c.visible);
      for (const root of objects) {
        delete root.userData.bones;
        root.applyMatrix4(bake);
      }
      const included = new Set();
      for (const root of objects) root.traverse(n => included.add(n));
      for (const node of included)
        if (node.isSkinnedMesh && node.skeleton.bones.some(b => !included.has(b)))
          throw Error("Thiếu xương liên kết với " + node.name + ". Hãy kiểm tra lại rig trước khi lưu.");
      const kept = clips.filter((c) => !removed.has(c));
      const animations = kept.map((c) => {
        const clip = effectiveClip(c.clip).clone();
        clip.name = c.name;
        return clip;
      });
      const data = await exportGlbDataUrl(objects, animations);
      const renames = {};
      for (const c of clips) if (c.orig) renames[c.orig] = removed.has(c) ? null : c.name;
      await onSave({
        data,
        clips: animations.map((c) => c.name),
        rigMap: rigMap && !missingCore(rigMap).length ? rigMap : rigMap || undefined,
        renames,
        asNew,
        linearSkin,
        softBody: softRegions.length ? { regions: softRegions } : undefined,
        poseLibrary: poseLibrary.length ? { poses: poseLibrary, sequence: poseSequence, options: poseOpt } : undefined,
      });
      dirty = false;
      close();
    } catch (e) {
      status("");
      $(".aeSave").disabled = $(".aeSaveNew").disabled = false;
      softPanel.resume();
      tell(e.message || String(e));
    }
  }

  // --- soft bodies (skin, cloth, hair) --------------------------------------
  const softPanel = createSoftPanel({
    asset,
    work,
    scene,
    cam,
    renderer,
    orbit,
    panel,
    hint,
    markDirty,
    clipNames: () => clips.filter((c) => !removed.has(c)).map((c) => c.name),
    playClip: (name) => {
      const entry = clips.find((c) => c.name === name && !removed.has(c));
      if (entry) play(effectiveClip(entry.clip), entry.name);
      else stopPreview();
    },
  });

  // --- lifecycle ---------------------------------------------------------
  let raf = 0,
    last = performance.now();
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (mixer && playing) mixer.update(dt);
    if (refMixer && playing) refMixer.update(dt);
    softPanel.step(dt);
    if (mixer || jointEdit || tab === "pose") refreshMarkers();
    orbit.update();
    renderer.render(scene, cam);
  }
  function close() {
    if (dirty && !confirm("Đóng Asset editor và bỏ các thay đổi chưa lưu?")) return;
    cancelAnimationFrame(raf);
    brush.leave();
    softPanel.dispose();
    ro.disconnect();
    gizmo.dispose();
    orbit.dispose();
    renderer.dispose();
    renderer.forceContextLoss?.();
    dlg.close();
    dlg.remove();
  }
  dlg.addEventListener("cancel", (e) => {
    e.preventDefault();
    if (gizmo.dragging) return;
    close();
  });
  $(".aeClose").onclick = close;
  $(".aeSave").onclick = () => save(false);
  $(".aeSaveNew").onclick = () => save(true);
  $(".aeRefOn").onchange = placeReference;
  $(".aeRefPlace").onchange = placeReference;
  dlg.querySelectorAll("[data-cam]").forEach((b) => (b.onclick = () => aim(b.dataset.cam)));
  dlg.querySelectorAll("[data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        brush.leave();
        if (rigState === "draft" && b.dataset.tab !== "rig") {
          tell("Hoàn tất bước Gắn xương trước khi rời tab Rig.");
          return;
        }
        if (tab !== b.dataset.tab) hint("");
        if (tab === "pose" && b.dataset.tab !== "pose") leavePose();
        if (tab === "soft" && b.dataset.tab !== "soft") softPanel.leave();
        tab = b.dataset.tab;
        if (tab === "pose") enterPose();
        if (tab !== "rig") {
          jointEdit = false;
          gizmo.detach();
        }
        buildMarkers();
        drawPanel();
      }),
  );
  dlg.showModal();
  resize();
  await setReference(refAssets.find((a) => a.clips?.length)?.id || "mannequin");
  ground();
  wrapper.updateMatrixWorld(true);
  placeReference();
  drawRuler();
  aim("free");
  drawPanel();
  if (rigState === "static") hint("Mô hình tĩnh. Căn kích thước theo tham chiếu, rồi sang tab Rig để tự động rig.");
  else if (missingCore(rigMap).length) hint("Rig có sẵn nhưng chưa nhận đủ xương. Kiểm tra tab Rig → Ánh xạ xương.");
  else if (clips[0]) play(clips[0].clip);
  raf = requestAnimationFrame(frame);
}
