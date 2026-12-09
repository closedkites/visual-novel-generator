// Video to motion: track a person in a video with MediaPipe Pose Landmarker
// (runs in the browser; the video never leaves the computer, only the model
// is downloaded), smooth the 3D landmarks, and turn them into a clip on a
// humanoid rig. BVH files (for example the output of FlowHMR or GVHMR run
// offline, converted from SMPL) are retargeted the same way as GLB clips.
import { AnimationClip, Group, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from "three";
import { BVHLoader } from "three/addons/loaders/BVHLoader.js";
import { SLOT_CHILD, autoMapBones, rigBones } from "./humanoid.js";
import { reachTwoBone, retargetClip, swingBone } from "./retarget.js";

const MP_VERSION = "1.3.0";
const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@" + MP_VERSION;
export const POSE_MODELS = {
  lite: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
  full: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
  heavy: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task",
};

// MediaPipe pose landmark indices.
const L = {
  nose: 0, lEar: 7, rEar: 8, lShoulder: 11, rShoulder: 12, lElbow: 13, rElbow: 14, lWrist: 15, rWrist: 16,
  lPinky: 17, rPinky: 18, lIndex: 19, rIndex: 20, lHip: 23, rHip: 24, lKnee: 25, rKnee: 26,
  lAnkle: 27, rAnkle: 28, lHeel: 29, rHeel: 30, lFoot: 31, rFoot: 32,
};
export const POSE_LINKS = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32], [7, 8],
];

const landmarkers = new Map();
async function poseLandmarker(quality) {
  if (landmarkers.has(quality)) return landmarkers.get(quality);
  const make = (async () => {
    const url = CDN + "/vision_bundle.mjs";
    const mp = await import(/* @vite-ignore */ url);
    const files = await mp.FilesetResolver.forVisionTasks(CDN + "/wasm");
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: POSE_MODELS[quality] || POSE_MODELS.full, delegate },
      runningMode: "VIDEO",
      numPoses: 1,
    });
    try {
      return await mp.PoseLandmarker.createFromOptions(files, options("GPU"));
    } catch {
      return await mp.PoseLandmarker.createFromOptions(files, options("CPU"));
    }
  })();
  landmarkers.set(quality, make);
  make.catch(() => landmarkers.delete(quality));
  return make;
}

const seek = (video, t) =>
  new Promise((ok, fail) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      video.removeEventListener("error", fail);
      ok();
    };
    video.addEventListener("seeked", done);
    video.addEventListener("error", fail);
    video.currentTime = t;
  });

// Recordings straight from MediaRecorder (phone screen recorders, browser
// captures) are WebM files without a duration in the header: the browser
// reports Infinity until it has scanned to the end. Seek far past the end so
// it finds the real length, then come back.
export async function videoDuration(video) {
  if (Number.isFinite(video.duration) && video.duration > 0) return video.duration;
  await new Promise((ok) => {
    const done = () => {
      if (!Number.isFinite(video.duration)) return;
      video.removeEventListener("durationchange", done);
      video.removeEventListener("timeupdate", done);
      clearTimeout(timer);
      ok();
    };
    const timer = setTimeout(() => {
      video.removeEventListener("durationchange", done);
      video.removeEventListener("timeupdate", done);
      ok();
    }, 15000);
    video.addEventListener("durationchange", done);
    video.addEventListener("timeupdate", done);
    video.currentTime = 1e7;
  });
  const d = video.duration;
  if (!Number.isFinite(d) || !(d > 0)) throw Error("Không đọc được độ dài video. Hãy chuyển video sang MP4 (H.264) rồi thử lại.");
  await seek(video, 0);
  return d;
}

/**
 * Track the person in a video file, frame by frame.
 * Returns {fps, frames: [{t, world: [[x,y,z,visibility]×33] | null, image: [[x,y]×33] | null}], width, height}.
 * World landmarks are in metres, y up, the person facing +z.
 */
export async function trackVideo(file, { quality = "full", fps = 30, start = 0, end = Infinity, onProgress, onFrame, signal } = {}) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const url = URL.createObjectURL(file);
  video.src = url;
  try {
    await new Promise((ok, fail) => {
      video.onloadeddata = ok;
      video.onerror = () => fail(Error("Trình duyệt không đọc được video này (thử MP4 H.264 hoặc WebM)."));
    });
    onProgress?.(0, "Đang tải mô hình nhận dạng tư thế…");
    let lm;
    try {
      lm = await poseLandmarker(quality);
    } catch (e) {
      throw Error("Không tải được MediaPipe Pose (cần kết nối mạng lần đầu): " + (e.message || e));
    }
    const duration = await videoDuration(video);
    const from = Math.max(0, start),
      to = Math.min(duration, end > 0 ? end : Infinity);
    if (!(to - from > 0.1)) throw Error("Đoạn video quá ngắn.");
    const count = Math.floor((to - from) * fps) + 1;
    const frames = [];
    let stamp = 0;
    for (let i = 0; i < count; i++) {
      if (signal?.aborted) throw Error("Đã huỷ.");
      const t = from + i / fps;
      await seek(video, Math.min(t, to - 0.001));
      stamp = Math.max(stamp + 1, Math.round(t * 1000));
      const r = lm.detectForVideo(video, stamp);
      const w = r.worldLandmarks?.[0],
        im = r.landmarks?.[0];
      frames.push({
        t: i / fps,
        // MediaPipe: x to the image right, y down, z away from the camera.
        world: w ? w.map((p) => [p.x, -p.y, -p.z, p.visibility ?? 1]) : null,
        image: im ? im.map((p) => [p.x, p.y]) : null,
      });
      onFrame?.(video, frames[frames.length - 1]);
      onProgress?.((i + 1) / count, "Đang phân tích khung " + (i + 1) + "/" + count);
    }
    return { fps, frames, width: video.videoWidth, height: video.videoHeight };
  } finally {
    URL.revokeObjectURL(url);
    video.removeAttribute("src");
    video.load();
  }
}

/**
 * Fill frames without a detection and smooth every landmark over time with a
 * Gaussian weighted by visibility (offline, so there is no lag).
 * @param sigma  smoothing in frames (0 = none)
 */
export function smoothTrack(track, sigma = 2) {
  const frames = track.frames;
  const n = frames.length;
  const have = frames.map((f, i) => (f.world ? i : -1)).filter((i) => i >= 0);
  if (!have.length) throw Error("Không nhận ra người nào trong video.");
  const P = Array.from({ length: n }, () => new Float32Array(33 * 4));
  for (let i = 0; i < n; i++) {
    // Nearest detections on both sides.
    let a = -1,
      b = -1;
    for (const k of have) {
      if (k <= i) a = k;
      if (k >= i) {
        b = k;
        break;
      }
    }
    const fa = frames[a >= 0 ? a : b].world,
      fb = frames[b >= 0 ? b : a].world;
    const u = a >= 0 && b >= 0 && b > a ? (i - a) / (b - a) : 0;
    for (let j = 0; j < 33; j++)
      for (let c = 0; c < 4; c++) P[i][j * 4 + c] = fa[j][c] + (fb[j][c] - fa[j][c]) * u;
    if (!frames[i].world) for (let j = 0; j < 33; j++) P[i][j * 4 + 3] *= 0.3;
  }
  const meta = { fps: track.fps, width: track.width, height: track.height, image: frames.map((f) => f.image) };
  if (!(sigma > 0)) return { ...meta, P };
  const radius = Math.ceil(sigma * 2.5);
  const kernel = Array.from({ length: radius * 2 + 1 }, (_, k) => Math.exp(-((k - radius) ** 2) / (2 * sigma * sigma)));
  const out = Array.from({ length: n }, () => new Float32Array(33 * 4));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 33; j++) {
      let x = 0,
        y = 0,
        z = 0,
        wsum = 0;
      for (let k = -radius; k <= radius; k++) {
        const s = Math.min(n - 1, Math.max(0, i + k));
        const w = kernel[k + radius] * Math.max(0.05, P[s][j * 4 + 3]);
        x += P[s][j * 4] * w;
        y += P[s][j * 4 + 1] * w;
        z += P[s][j * 4 + 2] * w;
        wsum += w;
      }
      out[i][j * 4] = x / wsum;
      out[i][j * 4 + 1] = y / wsum;
      out[i][j * 4 + 2] = z / wsum;
      out[i][j * 4 + 3] = P[i][j * 4 + 3];
    }
  return { ...meta, P: out };
}

// --- landmarks to a clip -----------------------------------------------------

const v3 = (P, j) => new Vector3(P[j * 4], P[j * 4 + 1], P[j * 4 + 2]);
const mid = (a, b) => a.clone().add(b).multiplyScalar(0.5);
function basis(side, up) {
  const x = side.clone().normalize();
  const y = up.clone().addScaledVector(x, -up.dot(x)).normalize();
  const z = new Vector3().crossVectors(x, y);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}
const median = (list) => {
  const s = list.filter(Number.isFinite).sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};

/**
 * @param smooth  result of smoothTrack
 * @param target  {root, map}: a rest pose clone with identity transform
 * @param options.inPlace  no horizontal travel; otherwise travel sideways is
 *                         estimated from the image (depth is not)
 */
export function landmarksToClip(smooth, target, { name = "Video", inPlace = true } = {}) {
  const root = target.root;
  root.updateMatrixWorld(true);
  const bones = {};
  root.traverse((n) => {
    if (!n.isBone) return;
    for (const [slot, bone] of Object.entries(target.map)) if (bone === n.name && !bones[slot]) bones[slot] = n;
  });
  for (const s of ["Hips", "LeftUpLeg", "RightUpLeg", "LeftArm", "RightArm", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot"])
    if (!bones[s]) throw Error("Rig thiếu xương cần cho motion capture: " + s);
  const all = [];
  root.traverse((n) => n.isBone && all.push(n));
  const rest = new Map(all.map((b) => [b, { q: b.quaternion.clone(), p: b.position.clone() }]));
  const wpos = (b) => b.getWorldPosition(new Vector3());
  const wq = (b) => b.getWorldQuaternion(new Quaternion());
  const restWorldQ = new Map(Object.entries(bones).map(([s, b]) => [s, wq(b)]));
  // Rest frames of the torso and head (character faces +z, left is +x).
  const restHips = basis(wpos(bones.LeftUpLeg).sub(wpos(bones.RightUpLeg)), new Vector3(0, 1, 0));
  const restChest = basis(wpos(bones.LeftArm).sub(wpos(bones.RightArm)), new Vector3(0, 1, 0));
  const footBones = ["LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase"].map((s) => bones[s]).filter(Boolean);
  const ground = Math.min(...footBones.map((b) => wpos(b).y));
  const restFootLift = new Map(footBones.map((b) => [b, wpos(b).y - ground]));
  const charLeg = wpos(bones.LeftUpLeg).distanceTo(wpos(bones.LeftLeg)) + wpos(bones.LeftLeg).distanceTo(wpos(bones.LeftFoot));
  const H = (bones.Head ? wpos(bones.Head).y : wpos(bones.Hips).y * 1.8) - ground;
  const P = smooth.P;
  const personLeg = median(P.map((f) => v3(f, L.lHip).distanceTo(v3(f, L.lKnee)) + v3(f, L.lKnee).distanceTo(v3(f, L.lAnkle))));
  const scale = personLeg > 0.1 ? charLeg / personLeg : 1;
  const restHipsPos = wpos(bones.Hips);
  // Standing frames: the legs most stretched. Their mean torso direction is
  // taken as upright (cancels camera tilt and the landmarks' own lean), and
  // their hip height in the image is the reference for crouches and jumps
  // (world landmarks are centred on the hips, so they cannot show a jump).
  const ext = P.map((f) => mid(v3(f, L.lHip), v3(f, L.rHip)).y - Math.min(...[L.lAnkle, L.rAnkle, L.lHeel, L.rHeel, L.lFoot, L.rFoot].map((j) => f[j * 4 + 1])));
  const top = Math.max(...ext);
  const standing = ext.map((e, i) => (e >= top * 0.95 ? i : -1)).filter((i) => i >= 0);
  const upright = new Vector3();
  for (const i of standing) upright.add(mid(v3(P[i], L.lShoulder), v3(P[i], L.rShoulder)).sub(mid(v3(P[i], L.lHip), v3(P[i], L.rHip))).normalize());
  // Only when someone really stands in the clip, and for a small tilt.
  upright.normalize();
  const stands = top > 0.85 * personLeg && upright.angleTo(new Vector3(0, 1, 0)) < 0.35;
  const level = stands ? new Quaternion().setFromUnitVectors(upright, new Vector3(0, 1, 0)) : new Quaternion();
  const hipImgY = (i) => (smooth.image[i] ? (smooth.image[i][23][1] + smooth.image[i][24][1]) / 2 : NaN);
  const standImgY = median(standing.map(hipImgY));
  // Sideways travel from the image: hip centre in pixels -> metres via torso length.
  // Image coordinates are normalised to width and height: measure in pixels.
  const aspect = smooth.height && smooth.width ? smooth.height / smooth.width : 1;
  const imgTorso = median(smooth.image.map((im) => (im ? Math.hypot(im[11][0] + im[12][0] - im[23][0] - im[24][0], (im[11][1] + im[12][1] - im[23][1] - im[24][1]) * aspect) / 2 : NaN)));
  const worldTorso = median(P.map((f) => mid(v3(f, L.lShoulder), v3(f, L.rShoulder)).distanceTo(mid(v3(f, L.lHip), v3(f, L.rHip)))));
  const firstImg = smooth.image.find(Boolean);
  const hipX0 = firstImg ? (firstImg[23][0] + firstImg[24][0]) / 2 : 0;

  const slotsInOrder = ["Hips", "Spine", "Chest", "Neck", "Head", "LeftUpLeg", "LeftLeg", "LeftFoot", "RightUpLeg", "RightLeg", "RightFoot", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand"];
  const keyed = slotsInOrder.filter((s) => bones[s]);
  const n = P.length;
  const fps = smooth.fps;
  const times = Float32Array.from({ length: n }, (_, i) => i / fps);
  const values = new Map(keyed.map((s) => [s, new Float32Array(n * 4)]));
  const hipsValues = new Float32Array(n * 3);
  const setWorld = (b, q) => {
    const parent = b.parent.getWorldQuaternion(new Quaternion());
    b.quaternion.copy(parent.invert().multiply(q));
    b.updateMatrixWorld(true);
  };
  const aim = (slot, dir) => {
    const b = bones[slot],
      c = bones[SLOT_CHILD[slot]] || b.children.find((k) => k.isBone);
    if (!b || !c || dir.lengthSq() < 1e-10) return;
    const p = wpos(b);
    swingBone(b, p, wpos(c), p.clone().add(dir.normalize()));
  };

  for (let i = 0; i < n; i++) {
    const f = Float32Array.from(P[i]);
    for (let j = 0; j < 33; j++) {
      const v = v3(f, j).applyQuaternion(level);
      f[j * 4] = v.x;
      f[j * 4 + 1] = v.y;
      f[j * 4 + 2] = v.z;
    }
    for (const [b, r] of rest) {
      b.quaternion.copy(r.q);
      b.position.copy(r.p);
    }
    root.updateMatrixWorld(true);
    const lh = v3(f, L.lHip), rh = v3(f, L.rHip), ls = v3(f, L.lShoulder), rs = v3(f, L.rShoulder);
    const hipC = mid(lh, rh), shC = mid(ls, rs);
    const torsoUp = shC.clone().sub(hipC);
    // Torso: whole frames, so twist is kept.
    const dHips = basis(lh.clone().sub(rh), torsoUp).multiply(restHips.clone().invert());
    const dChest = basis(ls.clone().sub(rs), torsoUp).multiply(restChest.clone().invert());
    setWorld(bones.Hips, dHips.clone().multiply(restWorldQ.get("Hips")));
    if (bones.Spine) setWorld(bones.Spine, dHips.clone().slerp(dChest, 0.5).multiply(restWorldQ.get("Spine")));
    if (bones.Chest) setWorld(bones.Chest, dChest.clone().multiply(restWorldQ.get("Chest")));
    if (bones.Head) {
      const ears = v3(f, L.lEar).sub(v3(f, L.rEar));
      const headUp = mid(v3(f, L.lEar), v3(f, L.rEar)).sub(shC);
      const dHead = basis(ears, headUp).multiply(restChest.clone().invert());
      if (bones.Neck) setWorld(bones.Neck, dChest.clone().slerp(dHead, 0.5).multiply(restWorldQ.get("Neck")));
      setWorld(bones.Head, dHead.multiply(restWorldQ.get("Head")));
    }
    // Limbs: aim each bone at its landmark direction, root to tip.
    const dir = (a, b) => v3(f, b).sub(v3(f, a));
    aim("LeftUpLeg", dir(L.lHip, L.lKnee));
    aim("LeftLeg", dir(L.lKnee, L.lAnkle));
    if (bones.LeftToeBase) aim("LeftFoot", dir(L.lAnkle, L.lFoot));
    aim("RightUpLeg", dir(L.rHip, L.rKnee));
    aim("RightLeg", dir(L.rKnee, L.rAnkle));
    if (bones.RightToeBase) aim("RightFoot", dir(L.rAnkle, L.rFoot));
    aim("LeftArm", dir(L.lShoulder, L.lElbow));
    aim("LeftForeArm", dir(L.lElbow, L.lWrist));
    aim("LeftHand", mid(v3(f, L.lIndex), v3(f, L.lPinky)).sub(v3(f, L.lWrist)));
    aim("RightArm", dir(L.rShoulder, L.rElbow));
    aim("RightForeArm", dir(L.rElbow, L.rWrist));
    aim("RightHand", mid(v3(f, L.rIndex), v3(f, L.rPinky)).sub(v3(f, L.rWrist)));
    // Hips height: from the image when there is one (static camera), else
    // from the person's hip height over the lowest foot point.
    const low = Math.min(...[L.lAnkle, L.rAnkle, L.lHeel, L.rHeel, L.lFoot, L.rFoot].map((j) => f[j * 4 + 1]));
    const hips = bones.Hips;
    const want = restHipsPos.clone();
    const metre = imgTorso > 0 ? worldTorso / imgTorso : 0;
    if (metre && Number.isFinite(hipImgY(i)) && Number.isFinite(standImgY)) want.y = restHipsPos.y - (hipImgY(i) - standImgY) * aspect * metre * scale;
    else want.y = ground + (hipC.y - low) * scale;
    if (!inPlace && smooth.image[i] && metre) want.x += ((smooth.image[i][23][0] + smooth.image[i][24][0]) / 2 - hipX0) * metre * scale;
    hips.position.copy(hips.parent.worldToLocal(want.clone()));
    hips.updateMatrixWorld(true);
    // Feet: a foot under the floor bends its leg (IK) back onto it; one just
    // above it is put down, so standing feet keep contact.
    for (const [foot, chain] of [["LeftFoot", ["LeftUpLeg", "LeftLeg", "LeftFoot"]], ["RightFoot", ["RightUpLeg", "RightLeg", "RightFoot"]]]) {
      const b = bones[foot];
      const toe = bones[foot === "LeftFoot" ? "LeftToeBase" : "RightToeBase"];
      const lift = Math.min(wpos(b).y - restFootLift.get(b), toe ? wpos(toe).y - restFootLift.get(toe) : Infinity) - ground;
      if (lift < 0.04 * H) {
        const goal = wpos(b);
        goal.y -= lift;
        reachTwoBone(...chain.map((s) => bones[s]), goal);
      }
    }
    for (const s of keyed) bones[s].quaternion.toArray(values.get(s), i * 4);
    hips.position.toArray(hipsValues, i * 3);
  }
  for (const [b, r] of rest) {
    b.quaternion.copy(r.q);
    b.position.copy(r.p);
  }
  const tracks = keyed.map((s) => {
    const v = values.get(s);
    for (let i = 4; i < v.length; i += 4)
      if (v[i] * v[i - 4] + v[i + 1] * v[i - 3] + v[i + 2] * v[i - 2] + v[i + 3] * v[i - 1] < 0)
        for (let c = 0; c < 4; c++) v[i + c] = -v[i + c];
    return new QuaternionKeyframeTrack(bones[s].name + ".quaternion", times, v);
  });
  tracks.push(new VectorKeyframeTrack(bones.Hips.name + ".position", times, hipsValues));
  return new AnimationClip(name, (n - 1) / fps, tracks);
}

// --- BVH ---------------------------------------------------------------------

// SMPL / SMPL-X joint names, as written by FlowHMR, GVHMR, WHAM and similar
// tools once converted to BVH.
const SMPL = {
  Hips: ["pelvis"], Spine: ["spine1", "spine2"], Chest: ["spine3", "spine2"], Neck: ["neck"], Head: ["head"],
  LeftShoulder: ["lcollar", "leftcollar"], LeftArm: ["lshoulder", "leftshoulder"], LeftForeArm: ["lelbow", "leftelbow"], LeftHand: ["lwrist", "leftwrist"],
  RightShoulder: ["rcollar", "rightcollar"], RightArm: ["rshoulder", "rightshoulder"], RightForeArm: ["relbow", "rightelbow"], RightHand: ["rwrist", "rightwrist"],
  LeftUpLeg: ["lhip", "lefthip"], LeftLeg: ["lknee", "leftknee"], LeftFoot: ["lankle", "leftankle"], LeftToeBase: ["lfoot", "leftfoot"],
  RightUpLeg: ["rhip", "righthip"], RightLeg: ["rknee", "rightknee"], RightFoot: ["rankle", "rightankle"], RightToeBase: ["rfoot", "rightfoot"],
};
export function smplMap(names) {
  const key = (s) => s.toLowerCase().replace(/^.*[:|]/, "").replace(/[^a-z0-9]/g, "");
  const byKey = new Map(names.map((n) => [key(n), n]));
  if (!byKey.has("pelvis") || !(byKey.has("lhip") || byKey.has("lefthip"))) return null;
  const map = {};
  const used = new Set();
  for (const [slot, keys] of Object.entries(SMPL))
    for (const k of keys)
      if (byKey.has(k) && !used.has(byKey.get(k))) {
        map[slot] = byKey.get(k);
        used.add(map[slot]);
        break;
      }
  return map;
}

export function parseBvh(text) {
  const { skeleton, clip } = new BVHLoader().parse(text);
  const root = new Group();
  const top = skeleton.bones[0];
  root.add(top);
  // Root positions in a BVH are absolute while its OFFSET is often zero: the
  // rest skeleton stands where the motion starts (whatever height the floor
  // has), so the retargeter reads the motion's height changes correctly.
  const move = clip.tracks.find((t) => t.name === top.name + ".position");
  if (move) top.position.fromArray(move.values, 0);
  root.updateMatrixWorld(true);
  const names = skeleton.bones.map((b) => b.name);
  const map = smplMap(names) || autoMapBones(rigBones(root));
  return { root, map, clip };
}

export function bvhToClip(text, target, { name = "BVH", ik = true } = {}) {
  const src = parseBvh(text);
  if (!src.map.Hips || !src.map.LeftUpLeg) throw Error("Không nhận ra khung xương người trong file BVH.");
  return retargetClip(src, target, { name, ik });
}
