// Copy the skeleton and skin weights of a rigged character onto a static
// mesh of similar shape and pose (for example the same character exported
// without a rig). The whole skeleton is kept, helper and finger bones
// included, so every clip of the source plays on the copy unchanged, and the
// weights painted by the rigger replace estimated ones.
import {
  Bone,
  Box3,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Matrix3,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import { autoMapBones, rigBones, SLOTS } from "./humanoid.js";

const depth = (n) => {
  let d = 0;
  for (let p = n.parent; p; p = p.parent) d++;
  return d;
};

// Pose every skinned bone as it was when the meshes were bound. Node
// transforms stored in a GLB are often the first frame of a clip.
export function setBindPose(root) {
  root.updateMatrixWorld(true);
  const world = new Map();
  root.traverse((n) => {
    if (!n.isSkinnedMesh || !n.skeleton) return;
    n.skeleton.bones.forEach((b, i) => {
      if (b && !world.has(b) && n.skeleton.boneInverses[i]) world.set(b, n.skeleton.boneInverses[i].clone().invert());
    });
  });
  const m = new Matrix4();
  for (const b of [...world.keys()].sort((a, c) => depth(a) - depth(c))) {
    b.parent?.updateWorldMatrix(true, false);
    m.copy(world.get(b));
    if (b.parent) m.premultiply(b.parent.matrixWorld.clone().invert());
    m.decompose(b.position, b.quaternion, b.scale);
    b.updateMatrix();
  }
  root.updateMatrixWorld(true);
}

// Share of a mesh's skin weight that sits on the mapped humanoid bones.
// Hair cards or a cape score low: their surface hangs away from the body and
// would hand their own bones to the skin under them.
function bodyScore(mesh, core) {
  const w = mesh.geometry.attributes.skinWeight,
    j = mesh.geometry.attributes.skinIndex;
  if (!w || !j) return 0;
  let on = 0,
    all = 0;
  const step = Math.max(1, Math.floor(w.count / 4000));
  for (let i = 0; i < w.count; i += step)
    for (let k = 0; k < 4; k++) {
      const v = w.getComponent(i, k);
      all += v;
      if (core.has(mesh.skeleton.bones[j.getComponent(i, k)])) on += v;
    }
  return all ? on / all : 0;
}

// Source surface samples in the source root's space, in bind pose.
function sourceSamples(meshes, rootInverse, boneIndices) {
  let n = 0;
  for (const m of meshes) n += m.geometry.attributes.position.count;
  const P = new Float32Array(n * 3),
    N = new Float32Array(n * 3),
    J = new Uint16Array(n * 4),
    W = new Float32Array(n * 4);
  const v = new Vector3(),
    nm = new Matrix3();
  let o = 0;
  for (const mesh of meshes) {
    const g = mesh.geometry;
    const toRoot = rootInverse.clone().multiply(mesh.matrixWorld);
    nm.getNormalMatrix(toRoot);
    const pos = g.attributes.position,
      nor = g.attributes.normal,
      si = g.attributes.skinIndex,
      sw = g.attributes.skinWeight;
    const bones = mesh.skeleton.bones;
    for (let i = 0; i < pos.count; i++, o++) {
      mesh.getVertexPosition(i, v);
      v.applyMatrix4(toRoot);
      P.set([v.x, v.y, v.z], o * 3);
      if (nor) {
        v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
        N.set([v.x, v.y, v.z], o * 3);
      }
      for (let k = 0; k < 4; k++) {
        // Bone ids are global across meshes: bone index lookup happens later.
        J[o * 4 + k] = boneIndices.get(bones[si.getComponent(i, k)]) ?? 0;
        W[o * 4 + k] = sw.getComponent(i, k);
      }
    }
  }
  return { P, N, J, W, count: n, hasNormals: meshes.every((m) => m.geometry.attributes.normal) };
}

function boundsOf(P, count) {
  const b = new Box3();
  const v = new Vector3();
  for (let i = 0; i < count; i++) b.expandByPoint(v.fromArray(P, i * 3));
  return b;
}

// parts: static meshes baked into one space (see bakeStaticMeshes).
// source: { root, map } - a fresh clone of the rigged asset and its rig map.
export function transferRig(parts, source, { neighbours = 6, meshes = null } = {}) {
  const sRoot = source.root;
  setBindPose(sRoot);
  const rootInverse = sRoot.matrixWorld.clone().invert();

  // Bones: every bone that some skinned mesh uses, plus their bone parents.
  const skinned = [];
  sRoot.traverse((n) => n.isSkinnedMesh && n.skeleton && skinned.push(n));
  if (!skinned.length) throw Error("Asset nguồn không có mesh gắn xương.");
  const used = new Set();
  for (const m of skinned) for (const b of m.skeleton.bones) if (b) for (let p = b; p?.isBone; p = p.parent) used.add(p);
  const order = [...used].sort((a, b) => depth(a) - depth(b));
  const boneIndices = new Map(order.map((b, i) => [b, i]));

  const map = { ...autoMapBones(rigBones(sRoot)), ...(source.map || {}) };
  const core = new Set(order.filter((b) => Object.values(map).includes(b.name)));
  const chosen = skinned.filter((m) => (meshes ? meshes.includes(m.name) : bodyScore(m, core) >= 0.5));
  if (!chosen.length) throw Error("Không tìm thấy mesh thân người trong asset nguồn để lấy trọng số da.");
  const S = sourceSamples(chosen, rootInverse, boneIndices);

  // Fit the source into the target's bounding box: same height, same feet
  // and the same centre on the ground.
  const tb = new Box3();
  for (const p of parts) {
    p.geometry.computeBoundingBox();
    tb.union(p.geometry.boundingBox);
  }
  const sb = boundsOf(S.P, S.count);
  const sH = sb.max.y - sb.min.y,
    tH = tb.max.y - tb.min.y;
  if (!(sH > 0 && tH > 0)) throw Error("Kích thước mô hình không hợp lệ.");
  const scale = tH / sH;
  const sc = sb.getCenter(new Vector3()),
    tc = tb.getCenter(new Vector3());
  const align = new Matrix4()
    .makeTranslation(tc.x, tb.min.y, tc.z)
    .multiply(new Matrix4().makeScale(scale, scale, scale))
    .multiply(new Matrix4().makeTranslation(-sc.x, -sb.min.y, -sc.z));
  const v = new Vector3();
  for (let i = 0; i < S.count; i++) {
    v.fromArray(S.P, i * 3).applyMatrix4(align);
    S.P.set([v.x, v.y, v.z], i * 3);
  }

  // Uniform grid over the source samples (counting sort into cells).
  const cell = tH / 90;
  const alignedBounds = boundsOf(S.P, S.count);
  const { min: gmin, max: gmax } = alignedBounds;
  const nx = Math.max(1, Math.ceil((gmax.x - gmin.x) / cell) + 1),
    ny = Math.max(1, Math.ceil((gmax.y - gmin.y) / cell) + 1),
    nz = Math.max(1, Math.ceil((gmax.z - gmin.z) / cell) + 1);
  const cellOf = new Int32Array(S.count);
  const cellStart = new Int32Array(nx * ny * nz + 1);
  for (let i = 0; i < S.count; i++) {
    const ix = Math.min(nx - 1, Math.floor((S.P[i * 3] - gmin.x) / cell)),
      iy = Math.min(ny - 1, Math.floor((S.P[i * 3 + 1] - gmin.y) / cell)),
      iz = Math.min(nz - 1, Math.floor((S.P[i * 3 + 2] - gmin.z) / cell));
    cellOf[i] = ix + nx * (iy + ny * iz);
    cellStart[cellOf[i] + 1]++;
  }
  for (let c = 0; c < nx * ny * nz; c++) cellStart[c + 1] += cellStart[c];
  const cellItems = new Int32Array(S.count);
  const fill = cellStart.slice(0, -1);
  for (let i = 0; i < S.count; i++) cellItems[fill[cellOf[i]]++] = i;

  // Skeleton copy. Root bones keep their source parent transform (an
  // Armature node may rotate or scale them) inside a group, so local bone
  // transforms and every clip track stay exactly as in the source.
  const root = new Group();
  root.name = "CopiedRig";
  const copies = new Map();
  const holders = new Map();
  for (const b of order) {
    const nb = new Bone();
    nb.name = b.name;
    nb.position.copy(b.position);
    nb.quaternion.copy(b.quaternion);
    nb.scale.copy(b.scale);
    copies.set(b, nb);
    if (b.parent?.isBone && copies.has(b.parent)) copies.get(b.parent).add(nb);
    else {
      let holder = holders.get(b.parent);
      if (!holder) {
        holder = new Group();
        holder.name = b.parent?.name && b.parent !== sRoot ? b.parent.name : "Armature";
        const m = align.clone().multiply(rootInverse);
        if (b.parent) m.multiply(b.parent.matrixWorld);
        m.decompose(holder.position, holder.quaternion, holder.scale);
        holders.set(b.parent, holder);
        root.add(holder);
      }
      holder.add(nb);
    }
  }
  root.updateMatrixWorld(true);
  const bones = order.map((b) => copies.get(b));
  const skeleton = new Skeleton(bones);

  // Weights: blend the weights of the nearest source samples that face the
  // same way, so the inside of an arm does not take the torso's weights.
  let far = 0;
  const K = Math.max(1, Math.min(32, Math.round(neighbours) || 6, S.count));
  const bestD = new Float64Array(K);
  const bestI = new Int32Array(K);
  const vertexWeights = (x, y, z, nx_, ny_, nz_, acc) => {
    acc.clear();
    // Clamp to the source grid so even a mesh extremity outside its bounds
    // still searches live cells and can use the nearest available surface.
    const cx = Math.max(0, Math.min(nx - 1, Math.floor((x - gmin.x) / cell)));
    const cy = Math.max(0, Math.min(ny - 1, Math.floor((y - gmin.y) / cell)));
    const cz = Math.max(0, Math.min(nz - 1, Math.floor((z - gmin.z) / cell)));
    let n = 0;
    bestD.fill(Infinity);
    const penalty = cell * cell * 9;
    const consider = (i) => {
      const ex = S.P[i * 3] - x, ey = S.P[i * 3 + 1] - y, ez = S.P[i * 3 + 2] - z;
      let d2 = ex * ex + ey * ey + ez * ez;
      if (S.hasNormals && d2 > cell * cell * 1e-8) {
        const dot = S.N[i * 3] * nx_ + S.N[i * 3 + 1] * ny_ + S.N[i * 3 + 2] * nz_;
        if (dot < 0.2) d2 += penalty * Math.min(1, (0.2 - dot) ** 2);
      }
      if (d2 >= bestD[K - 1]) return;
      let j = K - 1;
      while (j > 0 && bestD[j - 1] > d2) {
        bestD[j] = bestD[j - 1];
        bestI[j] = bestI[j - 1];
        j--;
      }
      bestD[j] = d2;
      bestI[j] = i;
      if (n < K) n++;
    };
    const scanCell = (ix, iy, iz) => {
      if (ix < 0 || ix >= nx || iy < 0 || iy >= ny || iz < 0 || iz >= nz) return;
      const c = ix + nx * (iy + ny * iz);
      for (let e = cellStart[c]; e < cellStart[c + 1]; e++) consider(cellItems[e]);
    };
    scanCell(cx, cy, cz);
    for (let r = 1; r <= 8 && !(n >= K && bestD[K - 1] <= ((r - 1) * cell) ** 2); r++) {
      for (let dz = -r; dz <= r; dz++) {
        for (let dy = -r; dy <= r; dy++) {
          const step = Math.abs(dz) === r || Math.abs(dy) === r ? 1 : 2 * r;
          for (let dx = -r; dx <= r; dx += step) scanCell(cx + dx, cy + dy, cz + dz);
        }
      }
    }
    if (!n) {
      // This is uncommon for silhouettes of similar characters. A distant
      // accessory still attaches to a nearby influence instead of the root.
      for (let i = 0; i < S.count; i++) consider(i);
    }
    if (Math.sqrt(bestD[0]) > tH * 0.05) far++;
    const exact = bestD[0] <= cell * cell * 1e-8;
    for (let q = 0; q < n; q++) {
      if (exact && bestD[q] > cell * cell * 1e-8) break;
      const i = bestI[q];
      const f = exact ? 1 : 1 / (Math.sqrt(bestD[q]) + cell * 0.18) ** 2;
      for (let k = 0; k < 4; k++) {
        const w = S.W[i * 4 + k];
        if (w > 0) acc.set(S.J[i * 4 + k], (acc.get(S.J[i * 4 + k]) || 0) + w * f);
      }
    }
  };

  const acc = new Map();
  const seams = new Map();
  const seamStep = tH * 1e-6;
  let total = 0;
  for (const part of parts) {
    const g = part.geometry;
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position,
      nor = g.attributes.normal;
    const si = new Uint16Array(pos.count * 4),
      sw = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const key = Math.round(x / seamStep) + "," + Math.round(y / seamStep) + "," + Math.round(z / seamStep);
      let record = seams.get(key);
      if (!record) {
        const before = far;
        vertexWeights(x, y, z, nor.getX(i), nor.getY(i), nor.getZ(i), acc);
        const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4);
        const sum = top.reduce((s, [, w]) => s + w, 0);
        record = { top: sum ? top.map(([bone, weight]) => [bone, weight / sum]) : [[0, 1]], far: far > before };
        seams.set(key, record);
      } else if (record.far) {
        far++;
      }
      record.top.forEach(([bone, weight], k) => {
        si[i * 4 + k] = bone;
        sw[i * 4 + k] = weight;
      });
    }
    total += pos.count;
    g.setAttribute("skinIndex", new Uint16BufferAttribute(si, 4));
    g.setAttribute("skinWeight", new Float32BufferAttribute(sw, 4));
    const mesh = new SkinnedMesh(g, part.material);
    if (part.morphTargetDictionary) mesh.morphTargetDictionary = { ...part.morphTargetDictionary };
    if (part.morphTargetInfluences) mesh.morphTargetInfluences = part.morphTargetInfluences.slice();
    mesh.name = part.name || "Body";
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    mesh.bind(skeleton, new Matrix4());
  }

  const rigMap = {};
  for (const [slot] of SLOTS) if (map[slot] && bones.some((b) => b.name === map[slot])) rigMap[slot] = map[slot];
  root.userData.rigMap = { ...autoMapBones(bones), ...rigMap };
  root.userData.stats = {
    bones: bones.length,
    sourceMeshes: chosen.map((m) => m.name),
    skipped: skinned.filter((m) => !chosen.includes(m)).map((m) => m.name),
    farShare: total ? far / total : 0,
    scale,
  };
  return root;
}

// Source clips that move bones of the copied skeleton. Morph target tracks
// belong to the source meshes and are dropped.
export function copyableClips(animations, root) {
  const names = new Set();
  root.traverse((n) => n.isBone && names.add(n.name));
  const out = [];
  for (const clip of animations) {
    const tracks = clip.tracks.filter((t) => names.has(t.name.slice(0, t.name.lastIndexOf("."))) && /\.(quaternion|position|scale)$/.test(t.name));
    if (tracks.length) {
      const c = clip.clone();
      c.tracks = tracks.map((t) => t.clone());
      out.push(c);
    }
  }
  return out;
}
