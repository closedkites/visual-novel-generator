// Automatic humanoid rigging for static meshes: estimate joints from the
// mesh silhouette, then bind with distance based skin weights. The joint
// estimate is only a starting point; the asset editor lets authors drag
// every joint before binding.
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Matrix4,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
} from "three";
import {
  LEAF_OF,
  SLOTS,
  SLOT_CHILD,
  buildSkeletonBones,
  templateJoints,
} from "./humanoid.js";

export function isSkinned(root) {
  let found = false;
  root.traverse((n) => (found ||= !!n.isSkinnedMesh));
  return found;
}

// Copy every attribute into plain float arrays (undoes interleaving and
// quantization) and move the geometry into the root's space.
function plainGeometry(mesh, toRoot) {
  const src = mesh.geometry;
  const out = new BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) {
    if (name === "skinIndex" || name === "skinWeight") continue;
    const size = attr.itemSize,
      data = new Float32Array(attr.count * size);
    for (let i = 0; i < attr.count; i++)
      for (let k = 0; k < size; k++) data[i * size + k] = attr.getComponent(i, k);
    out.setAttribute(name, new Float32BufferAttribute(data, size));
  }
  if (src.index) out.setIndex(new BufferAttribute(Uint32Array.from(src.index.array), 1));
  for (const g of src.groups) out.addGroup(g.start, g.count, g.materialIndex);
  out.applyMatrix4(toRoot);
  return out;
}

export function bakeStaticMeshes(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const parts = [];
  root.traverse((n) => {
    if (!n.isMesh || n.isSkinnedMesh || !n.geometry?.attributes.position) return;
    const m = new Matrix4().multiplyMatrices(inverse, n.matrixWorld);
    parts.push({ name: n.name, geometry: plainGeometry(n, m), material: n.material });
  });
  return parts;
}

function sample(parts, limit = 60000) {
  const total = parts.reduce((s, p) => s + p.geometry.attributes.position.count, 0);
  const step = Math.max(1, Math.floor(total / limit));
  const pts = [];
  for (const p of parts) {
    const a = p.geometry.attributes.position;
    for (let i = 0; i < a.count; i += step) pts.push(new Vector3(a.getX(i), a.getY(i), a.getZ(i)));
  }
  return pts;
}
const mean = (arr) => (arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : NaN);
function quantile(arr, q) {
  if (!arr.length) return NaN;
  const s = arr.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
}

// Cross-sections along the line from the shoulder guess to the fingertip.
function fitArm(points, S0, tip, H) {
  const dir = tip.clone().sub(S0);
  const L = dir.length();
  dir.normalize();
  const steps = 24,
    half = Math.max(0.006 * H, L / steps / 2),
    reach = 0.09 * H;
  const rows = [];
  const q = new Vector3();
  const buckets = Array.from({ length: steps + 1 }, () => []);
  for (const p of points) {
    q.copy(p).sub(S0);
    const s = q.dot(dir);
    const k = Math.round((s / L) * steps);
    if (k < 0 || k > steps || Math.abs(s - (k / steps) * L) > half) continue;
    q.addScaledVector(dir, -s);
    if (q.length() < reach) buckets[k].push(q.clone());
  }
  for (let k = 0; k <= steps; k++) {
    const b = buckets[k];
    if (b.length < 6) {
      rows.push(null);
      continue;
    }
    const mid = new Vector3(
      (quantile(b.map((v) => v.x), 0.03) + quantile(b.map((v) => v.x), 0.97)) / 2,
      (quantile(b.map((v) => v.y), 0.03) + quantile(b.map((v) => v.y), 0.97)) / 2,
      (quantile(b.map((v) => v.z), 0.03) + quantile(b.map((v) => v.z), 0.97)) / 2,
    );
    const radius = quantile(b.map((v) => v.distanceTo(mid)), 0.9);
    rows.push({ t: (k / steps) * L, mid, radius });
  }
  const valid = rows.filter(Boolean);
  const fallback = () => {
    const wrist = S0.clone().addScaledVector(dir, Math.max(L - 0.1 * H, L * 0.72));
    return { shoulder: S0.clone(), elbow: S0.clone().lerp(wrist, 0.56), wrist };
  };
  if (valid.length < 8) return fallback();
  // Typical arm thickness from the outer half (forearm and hand).
  const outer = valid.filter((r) => r.t > L * 0.45 && r.t < L * 0.9).map((r) => r.radius);
  const typical = outer.length ? quantile(outer, 0.5) : quantile(valid.map((r) => r.radius), 0.3);
  // Armpit: walking inward, the first section much thicker than the arm.
  let armpit = 0;
  for (let k = steps; k >= 0; k--) {
    const r = rows[k];
    if (r && r.t < L * 0.6 && r.radius > typical * 1.8) {
      armpit = r.t;
      break;
    }
  }
  const armRows = valid.filter((r) => r.t > armpit && r.t < L * 0.95);
  if (armRows.length < 4) return fallback();
  // Least-squares line through the section centres.
  const n = armRows.length;
  const mt = armRows.reduce((s, r) => s + r.t, 0) / n;
  const mc = armRows.reduce((s, r) => s.add(r.mid), new Vector3()).multiplyScalar(1 / n);
  let den = 0;
  const slope = new Vector3();
  for (const r of armRows) {
    den += (r.t - mt) ** 2;
    slope.addScaledVector(r.mid.clone().sub(mc), r.t - mt);
  }
  slope.multiplyScalar(1 / Math.max(1e-9, den));
  const on = (t) => S0.clone().addScaledVector(dir, t).add(mc.clone().addScaledVector(slope, t - mt));
  // Wrist: thinnest section in the outer arm, before the hand widens.
  let wristT = Math.max(L - 0.1 * H, L * 0.72),
    thin = Infinity;
  for (const r of armRows)
    if (r.t > L * 0.55 && r.t < L * 0.92 && r.radius < thin * 0.98) {
      thin = r.radius;
      wristT = r.t;
    }
  const shoulderT = Math.max(0, armpit - typical * 0.8);
  const elbowT = shoulderT + (wristT - shoulderT) * 0.56;
  return { shoulder: on(shoulderT), elbow: on(elbowT), wrist: on(wristT) };
}

// Joints in the root's space for a character standing on +Y, facing +Z.
export function estimateJoints(parts) {
  const pts = sample(parts);
  const box = new Box3().setFromPoints(pts);
  const H = Math.max(1e-4, box.max.y - box.min.y);
  const y0 = box.min.y;
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  const at = (fy) => y0 + fy * H;
  // Points sorted by height so each horizontal band is a binary search.
  pts.sort((a, b) => a.y - b.y);
  const lower = (y) => {
    let l = 0,
      h = pts.length;
    while (l < h) {
      const m = (l + h) >> 1;
      if (pts[m].y < y) l = m + 1;
      else h = m;
    }
    return l;
  };
  const band = (lo, hi, filter) => {
    const out = [];
    for (let i = lower(at(lo)), end = lower(at(hi)); i < end; i++) if (!filter || filter(pts[i])) out.push(pts[i]);
    return out;
  };
  const torso = (p) => Math.abs(p.x - cx) < 0.2 * H;
  // Depth of the body's core at a height: between the back and front
  // surfaces (not the mean, which detailed fronts such as faces, buttons or
  // a chest would pull forward). `back` < 0.5 keeps the spine behind centre.
  const zAt = (fy, back = 0.45) => {
    const zs = band(fy - 0.02, fy + 0.02, (p) => Math.abs(p.x - cx) < 0.06 * H).map((p) => p.z);
    if (zs.length < 4) return cz;
    const lo = quantile(zs, 0.03),
      hi = quantile(zs, 0.97);
    return lo + (hi - lo) * back;
  };
  const midOf = (values, fallback) => {
    if (values.length < 4) return fallback;
    return (quantile(values, 0.03) + quantile(values, 0.97)) / 2;
  };
  // Width profile of the torso column, used to find the neck.
  const width = (fy) =>
    quantile(band(fy - 0.012, fy + 0.012, torso).map((p) => Math.abs(p.x - cx)), 0.9);
  let neckF = 0.835,
    best = Infinity;
  for (let f = 0.68; f <= 0.94; f += 0.01) {
    const w = width(f);
    if (Number.isFinite(w) && w < best * 0.97) {
      best = w;
      neckF = f;
    }
  }
  // Crotch: lowest height where the centre column is filled again.
  let crotchF = 0.47;
  const centre = (f) => band(f - 0.01, f + 0.01, (p) => Math.abs(p.x - cx) < 0.018 * H).length;
  const gapBelow = centre(0.2) === 0 || centre(0.3) === 0;
  if (gapBelow)
    for (let f = 0.22; f < 0.62; f += 0.01)
      if (centre(f) > 0) {
        crotchF = f;
        break;
      }
  const t = templateJoints(H);
  const j = {};
  const place = (k, x, fy, z) => (j[k] = [x, at(fy), z]);
  const hipF = Math.min(neckF - 0.2, crotchF + 0.055);
  place("Hips", cx, hipF, zAt(hipF));
  const spineF = hipF + (neckF - hipF) * 0.25,
    chestF = hipF + (neckF - hipF) * 0.65;
  place("Spine", cx, spineF, zAt(spineF, 0.4));
  // A chest (or bust) pushes the front surface out; the spine stays back.
  place("Chest", cx, chestF, zAt(chestF, 0.35));
  place("Neck", cx, neckF - 0.01, zAt(neckF, 0.45));
  place("Head", cx, neckF + 0.03, zAt(neckF + 0.04, 0.5));
  place("HeadTop", cx, 1, zAt(Math.min(0.98, neckF + 0.1)));
  const armF = neckF - 0.03;
  const shoulderHalf = Math.max(0.06 * H, (width(chestF) || 0.1 * H) * 0.82);
  const upper = band(0.3, 0.97);
  for (const [s, sign] of [["Left", 1], ["Right", -1]]) {
    const side = (p) => (p.x - cx) * sign;
    // Legs: hip joint from the thigh's cross-section just under the crotch
    // (or a standard hip width under a skirt), knee on the hip-ankle line.
    const feet = band(0, 0.22, (p) => side(p) > 0.005 * H);
    const legX = feet.length ? midOf(feet.map((p) => p.x), cx + sign * 0.1 * H) : cx + sign * t[s + "Leg"][0];
    const ankleBand = band(0.05, 0.09, (p) => side(p) > 0.005 * H);
    const ankleX = midOf(ankleBand.map((p) => p.x), legX);
    const ankleZ = midOf(ankleBand.map((p) => p.z), cz);
    const sole = band(0, 0.07, (p) => side(p) > 0.005 * H).map((p) => p.z);
    const toeZ = sole.length ? quantile(sole, 0.97) : ankleZ + 0.12 * H;
    const thigh = gapBelow ? band(crotchF - 0.04, crotchF - 0.02, (p) => side(p) > 0.005 * H) : [];
    let hipX = thigh.length > 8 ? midOf(thigh.map((p) => p.x), NaN) : NaN;
    if (!Number.isFinite(hipX) || Math.abs(hipX - cx) > Math.abs(ankleX - cx) + 0.02 * H) hipX = cx + sign * 0.055 * H;
    hipX = cx + sign * Math.min(Math.max(Math.abs(hipX - cx), 0.035 * H), 0.12 * H);
    const upLegF = Math.min(hipF - 0.005, crotchF + 0.04);
    const kneeF = 0.05 + (upLegF - 0.05) * 0.5;
    const kneeX = hipX + (ankleX - hipX) * ((upLegF - kneeF) / Math.max(0.01, upLegF - 0.05));
    const knee = band(kneeF - 0.012, kneeF + 0.012, (p) => side(p) > 0.005 * H && Math.abs(p.x - kneeX) < 0.06 * H);
    place(s + "UpLeg", hipX, upLegF, zAt(upLegF, 0.5));
    place(s + "Leg", kneeX, kneeF, midOf(knee.map((p) => p.z), ankleZ));
    place(s + "Foot", ankleX, 0.05, ankleZ);
    place(s + "ToeBase", ankleX, 0.015, ankleZ + (toeZ - ankleZ) * 0.6);
    place(s + "ToeEnd", ankleX, 0.015, toeZ);

    // Arms: the fingertip is the most lateral point above the knees. Walk
    // cross-sections from the chest toward it: the shoulder is where the
    // arm leaves the torso, the wrist the thinnest section before the hand,
    // and every joint sits on the line through the section centres.
    const shoulderX = cx + sign * shoulderHalf;
    const S0 = new Vector3(shoulderX, at(armF), zAt(chestF));
    let tip = null,
      reach = -Infinity;
    for (const p of upper) {
      const r = side(p);
      if (r > reach) {
        reach = r;
        tip = p;
      }
    }
    if (!tip || reach < shoulderHalf * 1.35) tip = new Vector3(shoulderX + sign * 0.05 * H, at(0.42), S0.z);
    const arm = fitArm(upper.filter((p) => side(p) > shoulderHalf * 0.3), S0, tip, H);
    j[s + "Shoulder"] = [cx + sign * 0.03 * H, arm.shoulder.y, arm.shoulder.z];
    j[s + "Arm"] = arm.shoulder.toArray();
    j[s + "ForeArm"] = arm.elbow.toArray();
    j[s + "Hand"] = arm.wrist.toArray();
    j[s + "HandEnd"] = tip.toArray();
  }
  return { joints: j, height: H, center: [cx, y0, cz] };
}

// Build skinned meshes and a fresh skeleton from the joint positions.
// sharpness: higher keeps each bone's influence tighter (stiffer joints).
// smoothing: passes of weight averaging over the surface; softens creases.
//
// Vertices that share a position (UV or normal seams) are welded first so
// both sides of a seam get the same weights and never crack apart. Welded
// vertices are grouped into connected pieces (a sleeve, an apron, a shoe).
function weld(geometry, eps) {
  const pos = geometry.attributes.position.array;
  const n = pos.length / 3;
  const id = new Int32Array(n);
  const keys = new Map();
  const xyz = [];
  for (let v = 0; v < n; v++) {
    const x = pos[v * 3],
      y = pos[v * 3 + 1],
      z = pos[v * 3 + 2];
    const key = Math.round(x / eps) + "," + Math.round(y / eps) + "," + Math.round(z / eps);
    let k = keys.get(key);
    if (k === undefined) {
      k = keys.size;
      keys.set(key, k);
      xyz.push(x, y, z);
    }
    id[v] = k;
  }
  return { id, count: keys.size, xyz: Float64Array.from(xyz) };
}
function triangles(geometry) {
  const index = geometry.index?.array;
  const count = index ? index.length : geometry.attributes.position.count;
  return { index, count };
}
// Union-find over welded triangles.
function pieces(geometry, w) {
  const parent = new Int32Array(w.count).map((_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const { index, count } = triangles(geometry);
  for (let t = 0; t + 2 < count; t += 3) {
    const a = find(w.id[index ? index[t] : t]),
      b = find(w.id[index ? index[t + 1] : t + 1]),
      c = find(w.id[index ? index[t + 2] : t + 2]);
    if (a !== b) parent[a] = b;
    const b2 = find(b);
    if (c !== b2) parent[c] = b2;
  }
  const out = new Int32Array(w.count);
  for (let i = 0; i < w.count; i++) out[i] = find(i);
  return out;
}
// Neighbour lists (CSR) over welded vertices.
function neighbours(geometry, w) {
  const { index, count } = triangles(geometry);
  const deg = new Int32Array(w.count + 1);
  const edge = (a, b) => {
    if (a !== b) {
      deg[a + 1]++;
      deg[b + 1]++;
    }
  };
  const tri = (t) => [w.id[index ? index[t] : t], w.id[index ? index[t + 1] : t + 1], w.id[index ? index[t + 2] : t + 2]];
  for (let t = 0; t + 2 < count; t += 3) {
    const [a, b, c] = tri(t);
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  for (let i = 0; i < w.count; i++) deg[i + 1] += deg[i];
  const list = new Int32Array(deg[w.count]);
  const fill = deg.slice(0, w.count);
  const put = (a, b) => {
    if (a === b) return;
    list[fill[a]++] = b;
    list[fill[b]++] = a;
  };
  for (let t = 0; t + 2 < count; t += 3) {
    const [a, b, c] = tri(t);
    put(a, b);
    put(b, c);
    put(c, a);
  }
  return { start: deg, list };
}

export function bindAutoRig(parts, joints, { sharpness = 4, smoothing = 4 } = {}) {
  const bones = buildSkeletonBones(joints);
  const root = new Group();
  root.name = "AutoRig";
  root.add(bones.Hips);
  root.updateMatrixWorld(true);
  const list = Object.values(bones);
  const skeleton = new Skeleton(list);
  const index = new Map(list.map((b, i) => [b, i]));
  const groupOf = (slot) =>
    /Arm|Hand|Shoulder/.test(slot)
      ? (slot.startsWith("Left") ? "armL" : "armR")
      : /Leg|Foot|Toe/.test(slot)
        ? (slot.startsWith("Left") ? "legL" : "legR")
        : "torso";
  const segs = SLOTS.map(([slot]) => {
    const end = SLOT_CHILD[slot] || LEAF_OF[slot];
    const a = new Vector3().fromArray(joints[slot]);
    const b = end ? new Vector3().fromArray(joints[end]) : a.clone();
    const side = slot.startsWith("Left") ? 1 : slot.startsWith("Right") ? -1 : 0;
    return {
      slot,
      a,
      b,
      side,
      i: index.get(bones[slot]),
      leg: /UpLeg|Leg$|Foot|Toe/.test(slot),
      group: groupOf(slot),
      // Shoulders only blend around the collar.
      gain: slot.endsWith("Shoulder") ? 0.35 : 1,
    };
  });
  const K = segs.length;
  // Flat segment data for the hot loop.
  const SA = new Float64Array(K * 3),
    SD = new Float64Array(K * 3),
    SL = new Float64Array(K);
  segs.forEach((s, k) => {
    SA.set([s.a.x, s.a.y, s.a.z], k * 3);
    SD.set([s.b.x - s.a.x, s.b.y - s.a.y, s.b.z - s.a.z], k * 3);
    SL[k] = 1 / Math.max(1e-12, s.b.distanceToSquared(s.a));
  });
  const segDist = (k, x, y, z) => {
    const ax = SA[k * 3],
      ay = SA[k * 3 + 1],
      az = SA[k * 3 + 2],
      dx = SD[k * 3],
      dy = SD[k * 3 + 1],
      dz = SD[k * 3 + 2];
    let t = ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) * SL[k];
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = x - ax - dx * t,
      ey = y - ay - dy * t,
      ez = z - az - dz * t;
    return Math.sqrt(ex * ex + ey * ey + ez * ez);
  };
  const cx = joints.Hips[0],
    hipY = joints.Hips[1],
    H = joints.HeadTop[1] - Math.min(joints.LeftToeEnd[1], joints.RightToeEnd[1]);
  const p = new Vector3();
  for (const part of parts) {
    const geometry = part.geometry;
    const pos = geometry.attributes.position;
    const w = weld(geometry, Math.max(1e-7, H * 2e-5));
    const M = w.count;
    // Each piece only follows the body groups it mostly sits on, so a
    // hanging arm cannot drag the apron. A bone group may move a piece only
    // if one of its bones runs through the piece; tiny loose pieces follow
    // the nearest group instead.
    const piece = pieces(geometry, w);
    const boxes = new Map();
    for (let v = 0; v < M; v++) {
      const c = piece[v];
      if (!boxes.has(c)) boxes.set(c, new Box3());
      boxes.get(c).expandByPoint(p.set(w.xyz[v * 3], w.xyz[v * 3 + 1], w.xyz[v * 3 + 2]));
    }
    const allowed = new Map();
    for (const [c, box] of boxes) {
      const grown = box.clone().expandByScalar(0.012 * H);
      const ok = new Set();
      for (const s of segs) {
        let inside = 0;
        for (let k = 0; k < 5; k++)
          if (grown.containsPoint(p.copy(s.a).lerp(s.b, (k + 0.5) / 5))) inside++;
        if (inside >= 3) ok.add(s.group);
      }
      if (!ok.size) {
        const centre = box.getCenter(new Vector3());
        let best = 0;
        for (let k = 1; k < K; k++)
          if (segDist(k, centre.x, centre.y, centre.z) < segDist(best, centre.x, centre.y, centre.z)) best = k;
        ok.add(segs[best].group);
      }
      // Limb-only pieces may still blend into the chest or hips they attach to.
      const onlyLimb = !ok.has("torso");
      allowed.set(
        c,
        Uint8Array.from(segs, (s) => ok.has(s.group) || (onlyLimb && (s.slot === "Chest" || s.slot === "Hips")) ? 1 : 0),
      );
    }
    // Raw weights per welded vertex, normalised.
    let W = new Float32Array(M * K);
    for (let v = 0; v < M; v++) {
      const x = w.xyz[v * 3],
        y = w.xyz[v * 3 + 1],
        z = w.xyz[v * 3 + 2];
      const ok = allowed.get(piece[v]);
      const lateral = (x - cx) / H;
      let total = 0;
      for (let k = 0; k < K; k++) {
        const s = segs[k];
        if (!ok[k] || (s.side && lateral * s.side < -0.015) || (s.leg && y > hipY + 0.04 * H)) continue;
        const d = segDist(k, x, y, z) / H + 0.004;
        const value = s.gain / Math.pow(d, sharpness);
        W[v * K + k] = value;
        total += value;
      }
      if (total > 0) for (let k = 0; k < K; k++) W[v * K + k] /= total;
    }
    // Average over the surface a few times: joints bend over a band of
    // skin instead of along a hard line.
    if (smoothing > 0) {
      const nb = neighbours(geometry, w);
      let next = new Float32Array(M * K);
      for (let it = 0; it < smoothing; it++) {
        for (let v = 0; v < M; v++) {
          const s0 = nb.start[v],
            s1 = nb.start[v + 1];
          const o = v * K;
          if (s1 === s0) {
            for (let k = 0; k < K; k++) next[o + k] = W[o + k];
            continue;
          }
          const f = 0.5 / (s1 - s0);
          for (let k = 0; k < K; k++) next[o + k] = W[o + k] * 0.5;
          for (let e = s0; e < s1; e++) {
            const u = nb.list[e] * K;
            for (let k = 0; k < K; k++) next[o + k] += W[u + k] * f;
          }
        }
        [W, next] = [next, W];
      }
    }
    // Keep the four strongest bones per welded vertex.
    const si = new Uint16Array(pos.count * 4),
      sw = new Float32Array(pos.count * 4);
    const top = new Int32Array(M * 4).fill(-1),
      topW = new Float32Array(M * 4);
    for (let v = 0; v < M; v++) {
      const o = v * K,
        t = v * 4;
      for (let k = 0; k < K; k++) {
        const value = W[o + k];
        if (value <= topW[t + 3]) continue;
        let j = 3;
        while (j > 0 && value > topW[t + j - 1]) {
          topW[t + j] = topW[t + j - 1];
          top[t + j] = top[t + j - 1];
          j--;
        }
        topW[t + j] = value;
        top[t + j] = k;
      }
      const total = topW[t] + topW[t + 1] + topW[t + 2] + topW[t + 3];
      if (!(total > 0)) {
        top[t] = 0;
        topW[t] = 1;
        continue;
      }
      for (let j = 0; j < 4; j++) topW[t + j] /= total;
    }
    for (let v = 0; v < pos.count; v++) {
      const t = w.id[v] * 4;
      for (let j = 0; j < 4; j++) {
        const k = top[t + j];
        si[v * 4 + j] = k >= 0 ? segs[k].i : 0;
        sw[v * 4 + j] = k >= 0 ? topW[t + j] : 0;
      }
    }
    geometry.setAttribute("skinIndex", new Uint16BufferAttribute(si, 4));
    geometry.setAttribute("skinWeight", new Float32BufferAttribute(sw, 4));
    const mesh = new SkinnedMesh(geometry, part.material);
    mesh.name = part.name || "Body";
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    mesh.bind(skeleton, new Matrix4());
  }
  root.userData.rigMap = Object.fromEntries(SLOTS.map(([s]) => [s, s]));
  return root;
}
