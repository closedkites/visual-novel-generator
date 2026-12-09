// Head graft: cut the head off a rigged character and put the head of
// another rigged character in its place, blend shapes, eye/jaw/hair bones
// and facial clips included. The donor head follows the target's Head bone;
// its own head bones hang under an adapter bone so every facial track keeps
// its meaning.
import {
  BufferAttribute,
  BufferGeometry,
  Matrix3,
  Matrix4,
  Bone,
  Skeleton,
  SkinnedMesh,
  Vector3,
  Box3,
} from "three";
import { autoMapBones, rigBones } from "./humanoid.js";

const isMotion = (name) => /\.(quaternion|position|scale)$/.test(name);
const nodeOf = (trackName) => trackName.slice(0, trackName.lastIndexOf("."));

function headBones(root, map) {
  const full = { ...autoMapBones(rigBones(root)), ...(map || {}) };
  let head = null,
    neck = null;
  root.traverse((n) => {
    if (n.isBone && n.name === full.Head) head ||= n;
    if (n.isBone && n.name === full.Neck) neck ||= n;
  });
  if (!head) throw Error("Không tìm thấy xương Đầu trong rig.");
  const tree = new Set();
  head.traverse((n) => n.isBone && tree.add(n));
  return { head, neck, tree, map: full };
}

// Rest pose world positions, normals and head weight of every vertex.
function surface(mesh, sets) {
  const g = mesh.geometry,
    pos = g.attributes.position,
    nor = g.attributes.normal,
    si = g.attributes.skinIndex,
    sw = g.attributes.skinWeight;
  const n = pos.count;
  const P = new Float32Array(n * 3),
    headW = new Float32Array(n),
    extraW = new Float32Array(n),
    ownW = new Float32Array(n);
  const v = new Vector3();
  for (let i = 0; i < n; i++) {
    mesh.getVertexPosition(i, v);
    v.applyMatrix4(mesh.matrixWorld);
    P[i * 3] = v.x;
    P[i * 3 + 1] = v.y;
    P[i * 3 + 2] = v.z;
    if (!si) continue;
    for (let k = 0; k < 4; k++) {
      const b = mesh.skeleton.bones[si.getComponent(i, k)],
        w = sw.getComponent(i, k);
      if (sets.headOrNeck.has(b)) headW[i] += w;
      if (sets.tree.has(b)) ownW[i] += w;
      if (sets.extra.has(b)) extraW[i] += w;
    }
  }
  return { P, headW, extraW, ownW, count: n, hasNormal: !!nor };
}

function triangleList(g) {
  if (g.index) return g.index.array;
  const a = new Uint32Array(g.attributes.position.count);
  for (let i = 0; i < a.length; i++) a[i] = i;
  return a;
}

function analyse(root, map) {
  root.updateMatrixWorld(true);
  const hb = headBones(root, map);
  const headOrNeck = new Set(hb.tree);
  if (hb.neck) headOrNeck.add(hb.neck);
  // Bones below the head (eyes, jaw, hair) carry the head wherever it hangs.
  const extra = new Set([...hb.tree].filter((b) => b !== hb.head));
  const meshes = [];
  root.traverse((n) => n.isSkinnedMesh && n.visible !== false && meshes.push(n));
  const box = new Box3();
  const info = meshes.map((m) => {
    const s = surface(m, { headOrNeck, extra, tree: hb.tree });
    for (let i = 0; i < s.count; i++) box.expandByPoint(new Vector3().fromArray(s.P, i * 3));
    return { mesh: m, ...s };
  });
  const headPos = hb.head.getWorldPosition(new Vector3());
  return { ...hb, meshes: info, box, H: box.max.y - box.min.y, headPos };
}

// A vertex belongs to the head if it hangs on bones below the head (eyes,
// hair, jaw), or lies above the cut either inside the neck (the neck skin
// often hangs on the chest bone, so weights alone would leave a gap) or,
// further out, in a cone over the neck while following the head (jaw, ears,
// hair) - a standing collar follows the chest and stays with the body.
const SECTORS = 16;
const sectorOf = (dx, dz) => (Math.floor(((Math.atan2(dz, dx) / (2 * Math.PI)) + 1) * SECTORS) % SECTORS);
function inHead(s, i, cut) {
  if (s.extraW[i] >= 0.5) return true;
  if (s.cloth?.[i]) return false;
  const y = s.P[i * 3 + 1];
  const dx = s.P[i * 3] - cut.x,
    dz = s.P[i * 3 + 2] - cut.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  const r0 = cut.profile[sectorOf(dx, dz)];
  // Long hair skinned to the head hangs below the cut, outside the neck.
  if (y <= cut.y) return s.headW[i] >= 0.9 && d >= r0 && s.ownW[i] >= 0.9;
  if (d < r0) return true;
  const r = r0 + Math.max(0, y - cut.base) * 1.2;
  return d < r && (s.headW[i] >= 0.5 || s.skin?.[i] === 1);
}

// The neck skin is the innermost surface around the head axis at the cut:
// hair and a collar always lie outside it. Per direction, take the closest
// surface point (plus a margin), so the neck needs not be round or centred.
function neckProfile(a, y, band) {
  const inner = new Float64Array(SECTORS).fill(Infinity);
  for (const s of a.meshes)
    for (let i = 0; i < s.count; i++) {
      if (Math.abs(s.P[i * 3 + 1] - y) > band || s.extraW[i] >= 0.5) continue;
      const dx = s.P[i * 3] - a.headPos.x,
        dz = s.P[i * 3 + 2] - a.headPos.z;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d < 0.015 * a.H || d > 0.1 * a.H) continue;
      const k = sectorOf(dx, dz);
      if (d < inner[k]) inner[k] = d;
    }
  const known = [...inner].filter(Number.isFinite).sort((p, q) => p - q);
  const fallback = known.length ? known[known.length >> 1] : 0.035 * a.H;
  return Float64Array.from(inner, (d) => (Number.isFinite(d) ? d : fallback) + 0.003 * a.H);
}

// Texture colour of every vertex (null without a readable texture).
function vertexColours(mesh) {
  const map = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material)?.map;
  const img = map?.image, uv = mesh.geometry.attributes.uv;
  if (!img || !uv || typeof document === "undefined") return null;
  const W = 256, H = 256;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  try {
    ctx.drawImage(img, 0, 0, W, H);
  } catch {
    return null;
  }
  const px = ctx.getImageData(0, 0, W, H).data;
  const out = new Float32Array(uv.count * 3);
  const fract = (x) => x - Math.floor(x);
  for (let i = 0; i < uv.count; i++) {
    const u = fract(uv.getX(i)), v = fract(uv.getY(i));
    const x = Math.min(W - 1, (u * W) | 0), y = Math.min(H - 1, ((map.flipY ? 1 - v : v) * H) | 0);
    const o = (y * W + x) * 4;
    out[i * 3] = px[o];
    out[i * 3 + 1] = px[o + 1];
    out[i * 3 + 2] = px[o + 2];
  }
  return out;
}

// Clothing on the donor's neck (a collar on the body mesh, skinned to the
// chest like the neck skin) would come along with the neck. The skin colour
// is read where the neck surely is skin - the innermost ring at the cut -
// and neck vertices of a clearly different colour stay behind (the ones that
// follow the head only inside the neck ring, so hair is kept).
function markCloth(a, cut) {
  const cols = a.meshes.map((s) => vertexColours(s.mesh));
  const ref = [[], [], []];
  a.meshes.forEach((s, m) => {
    const col = cols[m];
    if (!col) return;
    for (let i = 0; i < s.count; i++) {
      const y = s.P[i * 3 + 1];
      if (s.extraW[i] >= 0.5 || Math.abs(y - cut.base) > 0.006 * a.H) continue;
      const dx = s.P[i * 3] - cut.x, dz = s.P[i * 3 + 2] - cut.z;
      if (Math.sqrt(dx * dx + dz * dz) >= cut.profile[sectorOf(dx, dz)] - 0.003 * a.H) continue;
      for (let c = 0; c < 3; c++) ref[c].push(col[i * 3 + c]);
    }
  });
  if (ref[0].length < 8) return;
  const med = ref.map((v) => v.sort((p, q) => p - q)[v.length >> 1]);
  a.meshes.forEach((s, m) => {
    const col = cols[m];
    if (!col) return;
    const cloth = new Uint8Array(s.count),
      skin = new Uint8Array(s.count);
    for (let i = 0; i < s.count; i++) {
      if (s.extraW[i] >= 0.5) continue;
      if (s.headW[i] >= 0.5) {
        // Hair follows the head too: only inside the neck ring, under the jaw.
        const dx = s.P[i * 3] - cut.x, dz = s.P[i * 3 + 2] - cut.z;
        if (s.P[i * 3 + 1] > cut.base + 0.03 * a.H || Math.sqrt(dx * dx + dz * dz) >= cut.profile[sectorOf(dx, dz)]) continue;
      }
      const d = Math.hypot(col[i * 3] - med[0], col[i * 3 + 1] - med[1], col[i * 3 + 2] - med[2]);
      if (d > 45) cloth[i] = 1;
      else skin[i] = 1;
    }
    s.cloth = cloth;
    s.skin = skin;
  });
}

// Centre of the neck section at the cut.
function neckCentre(a, cutY, band) {
  const c = new Vector3();
  let n = 0;
  for (const s of a.meshes)
    for (let i = 0; i < s.count; i++) {
      const y = s.P[i * 3 + 1];
      const dx = s.P[i * 3] - a.headPos.x,
        dz = s.P[i * 3 + 2] - a.headPos.z;
      if (Math.abs(y - cutY) < band && s.extraW[i] < 0.5 && dx * dx + dz * dz < (0.08 * a.H) ** 2) {
        c.x += s.P[i * 3];
        c.y += y;
        c.z += s.P[i * 3 + 2];
        n++;
      }
    }
  if (!n) return new Vector3(a.headPos.x, cutY, a.headPos.z);
  return c.divideScalar(n).setY(cutY);
}

// Top of the skull: highest vertex that hangs on the Head bone itself (not
// hair), so a tall hairdo does not shrink the grafted head.
function skullTop(a) {
  let top = -Infinity;
  for (const s of a.meshes) {
    const g = s.mesh.geometry,
      si = g.attributes.skinIndex,
      sw = g.attributes.skinWeight;
    if (!si) continue;
    for (let i = 0; i < s.count; i++)
      for (let k = 0; k < 4; k++)
        if (s.mesh.skeleton.bones[si.getComponent(i, k)] === a.head && sw.getComponent(i, k) >= 0.5) {
          top = Math.max(top, s.P[i * 3 + 1]);
          break;
        }
  }
  return Number.isFinite(top) ? top : a.box.max.y;
}

// Options: cut (offset of the cut from the Head bone, in body heights),
// overlap (how much lower the donor is cut, so its neck slides into the
// target's), scale (multiplier on the automatic fit), lift and forward
// (offsets in body heights).
export function graftHead(target, donor, { cut = -0.035, overlap = 0.008, scale = 1, lift = 0, forward = 0 } = {}) {
  const T = analyse(target.root, target.map);
  const D = analyse(donor.root, donor.map);
  const baseT = T.headPos.y + cut * T.H,
    baseD = D.headPos.y + cut * D.H;
  const cutT = { y: baseT, base: baseT, x: T.headPos.x, z: T.headPos.z, profile: neckProfile(T, baseT, 0.006 * T.H) };
  const cutD = { y: baseD - overlap * D.H, base: baseD, x: D.headPos.x, z: D.headPos.z, profile: neckProfile(D, baseD - overlap * D.H, 0.006 * D.H) };
  markCloth(T, cutT);
  markCloth(D, cutD);

  // Fit: skull height over the cut, then the neck centres meet.
  const fit = (skullTop(T) - cutT.y) / Math.max(1e-6, skullTop(D) - (D.headPos.y + cut * D.H));
  const s = fit * scale;
  const cT = neckCentre(T, cutT.y, 0.01 * T.H);
  const cD = neckCentre(D, D.headPos.y + cut * D.H, 0.01 * D.H);
  // Necks rarely have the same girth: near the seam the donor neck is
  // widened or narrowed, per direction, to the target neck, fading out
  // towards the jaw, so neither a step nor the inside of the target neck
  // shows.
  const ringT = neckProfile(T, baseT, 0.006 * T.H),
    ringD = neckProfile(D, baseD, 0.006 * D.H);
  const blend = 0.04 * T.H;
  let dHead; // the donor head axis once fitted
  const widen = (w) => {
    const t = (cutT.base + blend - w.y) / blend;
    if (t <= 0) return;
    const dx = w.x - dHead.x,
      dz = w.z - dHead.z;
    const k = sectorOf(dx, dz);
    const r = Math.sqrt(dx * dx + dz * dz);
    // Full on the neck surface, none on hair a little further out.
    const ring = ringD[k] * s;
    const near = Math.min(1, Math.max(0, (1.3 * ring - r) / (0.3 * ring)));
    if (near <= 0) return;
    const e = Math.min(1, t) * near;
    const to = ringT[k] / (ringD[k] * s);
    const f = 1 + (to - 1) * e * e * (3 - 2 * e);
    // Slide from the donor axis to the target axis as well.
    const ax = dHead.x + (T.headPos.x - dHead.x) * e,
      az = dHead.z + (T.headPos.z - dHead.z) * e;
    w.x = ax + dx * f;
    w.z = az + dz * f;
  };
  const map = new Matrix4()
    .makeTranslation(cT.x, cT.y + lift * T.H, cT.z + forward * T.H)
    .multiply(new Matrix4().makeScale(s, s, s))
    .multiply(new Matrix4().makeTranslation(-cD.x, -cD.y, -cD.z));
  dHead = D.headPos.clone().applyMatrix4(map);

  // 1. Target: hide the head triangles (the original index is kept for undo).
  const removed = [];
  for (const t of T.meshes) {
    const g = t.mesh.geometry;
    const tri = triangleList(g);
    const keep = [];
    let cut = 0;
    for (let k = 0; k + 2 < tri.length; k += 3) {
      const n = inHead(t, tri[k], cutT) + inHead(t, tri[k + 1], cutT) + inHead(t, tri[k + 2], cutT);
      if (n >= 2) cut++;
      else keep.push(tri[k], tri[k + 1], tri[k + 2]);
    }
    if (!cut) continue;
    removed.push({ mesh: t.mesh, index: g.index, triangles: cut });
    const IndexArray = g.attributes.position.count > 65535 ? Uint32Array : Uint16Array;
    g.setIndex(new BufferAttribute(IndexArray.from(keep), 1));
  }

  // 2. Bones: an adapter bone under the target head stands where the donor
  // head stands after the fit; the donor's head bones hang under it with
  // their own local transforms.
  const adapter = new Bone();
  adapter.name = D.head.name + "_ghep";
  const adapterWorld = map.clone().multiply(D.head.matrixWorld);
  T.head.updateWorldMatrix(true, false);
  new Matrix4().copy(T.head.matrixWorld).invert().multiply(adapterWorld).decompose(adapter.position, adapter.quaternion, adapter.scale);
  T.head.add(adapter);
  const copies = new Map([[D.head, adapter]]);
  const taken = new Set();
  target.root.traverse((n) => n.name && taken.add(n.name));
  const rename = new Map(); // donor node name -> name in the target
  const unique = (name) => {
    let out = name;
    for (let k = 2; taken.has(out); k++) out = name + "_" + k;
    taken.add(out);
    return out;
  };
  const copyChildren = (src) => {
    for (const c of src.children) {
      if (!c.isBone) continue;
      const b = new Bone();
      b.name = unique(c.name);
      rename.set(c.name, b.name);
      b.position.copy(c.position);
      b.quaternion.copy(c.quaternion);
      b.scale.copy(c.scale);
      copies.get(src).add(b);
      copies.set(c, b);
      copyChildren(c);
    }
  };
  copyChildren(D.head);
  target.root.updateMatrixWorld(true);

  // Donor bones that are not part of the head map to the target bone of the
  // same humanoid slot, or of the nearest mapped ancestor.
  const slotOf = new Map(Object.entries(D.map).map(([slot, name]) => [name, slot]));
  const tBone = (slot) => {
    let found = null;
    target.root.traverse((n) => n.isBone && n.name === T.map[slot] && (found ||= n));
    return found;
  };
  const boneFor = (b) => {
    if (copies.has(b)) return copies.get(b);
    for (let p = b; p?.isBone; p = p.parent) {
      const slot = slotOf.get(p.name);
      const t = slot && tBone(slot);
      if (t) return t;
    }
    return T.head;
  };

  // 3. Donor head pieces become skinned meshes of the target.
  const added = [];
  const host = T.meshes[0]?.mesh.parent || target.root;
  host.updateWorldMatrix(true, false);
  const hostInverse = host.matrixWorld.clone().invert();
  const v = new Vector3();
  for (const d of D.meshes) {
    const g = d.mesh.geometry;
    const tri = triangleList(g);
    const pick = [];
    for (let k = 0; k + 2 < tri.length; k += 3) {
      const n = inHead(d, tri[k], cutD) + inHead(d, tri[k + 1], cutD) + inHead(d, tri[k + 2], cutD);
      if (n >= 2) pick.push(tri[k], tri[k + 1], tri[k + 2]);
    }
    if (!pick.length) continue;
    const remap = new Map();
    const order = [];
    for (const i of pick) if (!remap.has(i)) remap.set(i, order.push(i) - 1);
    const out = new BufferGeometry();
    // Positions: donor rest pose -> fitted -> host space.
    const linear = new Matrix3().setFromMatrix4(hostInverse.clone().multiply(map).multiply(d.mesh.matrixWorld));
    const normalM = new Matrix3().getNormalMatrix(hostInverse.clone().multiply(map).multiply(d.mesh.matrixWorld));
    const P = new Float32Array(order.length * 3);
    order.forEach((i, j) => {
      v.fromArray(d.P, i * 3).applyMatrix4(map);
      if (d.extraW[i] < 0.5) widen(v);
      v.applyMatrix4(hostInverse);
      P.set([v.x, v.y, v.z], j * 3);
    });
    out.setAttribute("position", new BufferAttribute(P, 3));
    for (const [name, attr] of Object.entries(g.attributes)) {
      if (name === "position" || name === "skinIndex" || name === "skinWeight") continue;
      const size = attr.itemSize;
      const arr = new Float32Array(order.length * size);
      order.forEach((i, j) => {
        for (let k = 0; k < size; k++) arr[j * size + k] = attr.getComponent(i, k);
      });
      if (name === "normal" || name === "tangent")
        for (let j = 0; j < order.length; j++) {
          v.fromArray(arr, j * size).applyMatrix3(normalM).normalize();
          arr.set([v.x, v.y, v.z], j * size);
        }
      out.setAttribute(name, new BufferAttribute(arr, size, attr.normalized && false));
    }
    out.setIndex(new BufferAttribute((order.length > 65535 ? Uint32Array : Uint16Array).from(pick, (i) => remap.get(i)), 1));
    // Blend shapes: deltas follow the fit's rotation and scale.
    for (const [name, list] of Object.entries(g.morphAttributes || {})) {
      out.morphAttributes[name] = list.map((attr) => {
        const arr = new Float32Array(order.length * 3);
        order.forEach((i, j) => {
          v.fromBufferAttribute(attr, i);
          v.applyMatrix3(name === "normal" ? normalM : linear);
          arr.set([v.x, v.y, v.z], j * 3);
        });
        const a = new BufferAttribute(arr, 3);
        a.name = attr.name;
        return a;
      });
    }
    out.morphTargetsRelative = g.morphTargetsRelative;
    // Skin: donor bones -> target bones.
    const si = g.attributes.skinIndex,
      sw = g.attributes.skinWeight;
    const bones = [];
    const bIndex = new Map();
    const idx = (b) => {
      if (!bIndex.has(b)) bIndex.set(b, bones.push(b) - 1);
      return bIndex.get(b);
    };
    const SI = new Uint16Array(order.length * 4),
      SW = new Float32Array(order.length * 4);
    order.forEach((i, j) => {
      const acc = new Map();
      for (let k = 0; k < 4; k++) {
        const w = sw.getComponent(i, k);
        if (!(w > 0)) continue;
        const b = boneFor(d.mesh.skeleton.bones[si.getComponent(i, k)]);
        acc.set(b, (acc.get(b) || 0) + w);
      }
      let k = 0;
      for (const [b, w] of [...acc].sort((x, y) => y[1] - x[1]).slice(0, 4)) {
        SI[j * 4 + k] = idx(b);
        SW[j * 4 + k++] = w;
      }
      if (!k) {
        SI[j * 4] = idx(T.head);
        SW[j * 4] = 1;
      }
    });
    out.setAttribute("skinIndex", new BufferAttribute(SI, 4));
    out.setAttribute("skinWeight", new BufferAttribute(SW, 4));
    const materials = (Array.isArray(d.mesh.material) ? d.mesh.material : [d.mesh.material]).map((m) => m.clone());
    const mesh = new SkinnedMesh(out, materials.length === 1 || !g.groups.length ? materials[0] : materials);
    if (materials.length > 1 && g.groups.length) {
      // Groups refer to the donor index; rebuild them per triangle.
      out.clearGroups();
      const tri = triangleList(g);
      const groupOf = (k) => g.groups.find((gr) => k >= gr.start && k < gr.start + gr.count)?.materialIndex ?? 0;
      let start = 0,
        current = -1,
        k2 = 0;
      for (let k = 0; k + 2 < tri.length; k += 3) {
        const n = inHead(d, tri[k], cutD) + inHead(d, tri[k + 1], cutD) + inHead(d, tri[k + 2], cutD);
        if (n < 2) continue;
        const m = groupOf(k);
        if (m !== current) {
          if (current >= 0) out.addGroup(start, k2 - start, current);
          start = k2;
          current = m;
        }
        k2 += 3;
      }
      if (current >= 0) out.addGroup(start, k2 - start, current);
    }
    mesh.name = unique(d.mesh.name || "Dau");
    rename.set(d.mesh.name, mesh.name);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.morphTargetDictionary = d.mesh.morphTargetDictionary ? { ...d.mesh.morphTargetDictionary } : undefined;
    host.add(mesh);
    mesh.updateMorphTargets();
    if (d.mesh.morphTargetDictionary) mesh.morphTargetDictionary = { ...d.mesh.morphTargetDictionary };
    mesh.updateMatrixWorld(true);
    mesh.bind(new Skeleton(bones), mesh.matrixWorld);
    added.push(mesh);
  }
  if (!added.length) {
    undoGraft({ removed, added, adapter });
    throw Error("Không tìm thấy phần đầu ở asset nguồn.");
  }
  return {
    removed,
    added,
    adapter,
    rename,
    donorHead: D.head.name,
    donorHeadBones: new Set([...D.tree].filter((b) => b !== D.head).map((b) => b.name)),
    scale: s,
  };
}

export function undoGraft(g) {
  for (const r of g.removed) r.mesh.geometry.setIndex(r.index);
  for (const m of g.added) m.removeFromParent();
  g.adapter?.removeFromParent();
}

// Facial clips for the grafted head: blend shape tracks of the donor head
// meshes and tracks of bones under the donor head (eyes, jaw), renamed to
// their copies. Body motion is left out.
function varies(t) {
  const n = t.getValueSize(),
    v = t.values;
  for (let i = n; i < v.length; i++) if (Math.abs(v[i] - v[i % n]) > 1e-4) return true;
  return false;
}

export function faceClipsFor(animations, g) {
  const out = [];
  for (const clip of animations) {
    const tracks = [];
    let body = false;
    for (const t of clip.tracks) {
      const node = nodeOf(t.name),
        prop = t.name.slice(node.length);
      if (isMotion(t.name)) {
        if (g.donorHeadBones.has(node) && g.rename.has(node)) {
          const c = t.clone();
          c.name = g.rename.get(node) + prop;
          tracks.push(c);
        } else body = true;
      } else if (prop.startsWith(".morphTargetInfluences") && g.rename.has(node)) {
        const c = t.clone();
        c.name = g.rename.get(node) + prop;
        tracks.push(c);
      }
    }
    // From a body clip keep only facial tracks that actually change.
    const kept = body ? tracks.filter(varies) : tracks;
    if (!kept.length || (body && !kept.some((t) => !isMotion(t.name)))) continue;
    const c = clip.clone();
    c.tracks = kept;
    c.name = body ? clip.name + " · mặt" : clip.name;
    c.resetDuration();
    out.push(c);
  }
  return out;
}

// Keep only [start, end] seconds of a clip, shifted to start at 0.
export function trimClip(clip, start, end) {
  const c = clip.clone();
  const a = Math.max(0, Math.min(start, end)),
    b = Math.min(clip.duration, Math.max(start, end));
  c.tracks = c.tracks.map((t) => {
    const s = t.clone();
    // Sample the ends so the cut starts and stops on the right pose.
    const interp = t.createInterpolant();
    const head = interp.evaluate(a).slice(),
      tail = interp.evaluate(b).slice();
    const times = [a],
      values = [...head];
    const size = t.getValueSize();
    for (let i = 0; i < t.times.length; i++)
      if (t.times[i] > a + 1e-6 && t.times[i] < b - 1e-6) {
        times.push(t.times[i]);
        for (let k = 0; k < size; k++) values.push(t.values[i * size + k]);
      }
    times.push(b);
    values.push(...tail);
    s.times = Float32Array.from(times, (x) => x - a);
    s.values = new t.values.constructor(values);
    return s;
  });
  c.duration = b - a;
  return c;
}
