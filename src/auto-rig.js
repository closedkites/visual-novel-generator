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
  Matrix3,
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
  SLOT_PARENT,
  buildSkeletonBones,
  templateJoints,
} from "./humanoid.js";

export function isSkinned(root) {
  let found = false;
  root.traverse((n) => (found ||= !!n.isSkinnedMesh));
  return found;
}

function floatAttribute(attribute) {
  const size = attribute.itemSize;
  const data = new Float32Array(attribute.count * size);
  for (let i = 0; i < attribute.count; i++) {
    for (let k = 0; k < size; k++) data[i * size + k] = attribute.getComponent(i, k);
  }
  const output = new Float32BufferAttribute(data, size);
  output.name = attribute.name;
  return output;
}

// Copy attributes into plain arrays and rebake base and morph geometry in the rig's root space.
function plainGeometry(mesh, toRoot) {
  const src = mesh.geometry;
  const out = new BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) {
    if (name !== "skinIndex" && name !== "skinWeight") out.setAttribute(name, floatAttribute(attr));
  }
  if (src.index) out.setIndex(new BufferAttribute(Uint32Array.from(src.index.array), 1));
  for (const g of src.groups) out.addGroup(g.start, g.count, g.materialIndex);
  out.setDrawRange(src.drawRange.start, src.drawRange.count);
  out.applyMatrix4(toRoot);

  const linear = new Matrix3().setFromMatrix4(toRoot);
  const normal = new Matrix3().getNormalMatrix(toRoot);
  const base = new Vector3(), value = new Vector3();
  out.morphTargetsRelative = src.morphTargetsRelative;
  for (const [name, targets] of Object.entries(src.morphAttributes)) {
    out.morphAttributes[name] = targets.map((target) => {
      const attribute = floatAttribute(target);
      if (name === "position") {
        if (src.morphTargetsRelative) attribute.applyMatrix3(linear);
        else attribute.applyMatrix4(toRoot);
      } else if (name === "normal") {
        if (!src.morphTargetsRelative || !src.attributes.normal) attribute.applyNormalMatrix(normal);
        else {
          for (let i = 0; i < attribute.count; i++) {
            base.fromBufferAttribute(src.attributes.normal, i);
            value.fromBufferAttribute(attribute, i).add(base).applyNormalMatrix(normal);
            value.sub(base.applyNormalMatrix(normal));
            attribute.setXYZ(i, value.x, value.y, value.z);
          }
        }
      }
      return attribute;
    });
  }
  return out;
}

export function bakeStaticMeshes(root) {
  root.updateMatrixWorld(true);
  const inverse = root.matrixWorld.clone().invert();
  const parts = [];
  root.traverse((n) => {
    if (!n.isMesh || n.isSkinnedMesh || !n.geometry?.attributes.position) return;
    const m = new Matrix4().multiplyMatrices(inverse, n.matrixWorld);
    parts.push({
      name: n.name,
      geometry: plainGeometry(n, m),
      material: n.material,
      morphTargetDictionary: n.morphTargetDictionary,
      morphTargetInfluences: n.morphTargetInfluences,
    });
  });
  return parts;
}

function sample(parts, limit = 60000) {
  const total = parts.reduce((s, p) => s + p.geometry.attributes.position.count, 0);
  const step = Math.max(1, Math.ceil(total / limit));
  const pts = [];
  for (const p of parts) {
    const a = p.geometry.attributes.position;
    for (let i = 0; i < a.count; i += step) pts.push(new Vector3(a.getX(i), a.getY(i), a.getZ(i)));
  }
  return pts;
}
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
  const shoulderT = Math.max(0, Math.min(L * 0.17, armpit - typical * 0.65));
  wristT = Math.max(L * 0.73, Math.min(L * 0.88, wristT));
  const elbowT = shoulderT + (wristT - shoulderT) * 0.52;
  // A lowered upper arm overlaps the torso in early slices. Keep the
  // shoulder near the torso landmark and fit the distal arm on its own line.
  const lowered = smoothstep(0.35, 0.75, -dir.y);
  const shoulder = on(shoulderT);
  const shoulderOffset = S0.clone().sub(shoulder);
  shoulder.addScaledVector(shoulderOffset, lowered * 0.8);
  return {
    shoulder,
    elbow: on(elbowT - lowered * 0.01 * H).addScaledVector(shoulderOffset, lowered * 0.55),
    wrist: on(Math.min(L * 0.92, wristT + lowered * 0.018 * H)),
  };
}

// Joints in the root's space for a character standing on +Y, facing +Z.
export function estimateJoints(parts) {
  const pts = sample(parts);
  if (!pts.length) throw Error("Không có đỉnh lưới để ước lượng khớp.");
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
  // Restrict the neck search to the collar region. Waist or hair width
  // alone cannot identify the neck, so compare the central depth as well.
  const width = (fy) =>
    quantile(band(fy - 0.012, fy + 0.012, torso).map((p) => Math.abs(p.x - cx)), 0.9);
  let neckF = 0.84,
    best = Infinity;
  for (let f = 0.82; f <= 0.89; f += 0.005) {
    const section = band(f - 0.009, f + 0.009, (p) => Math.abs(p.x - cx) < 0.075 * H);
    if (section.length < 12) continue;
    const zs = section.map((p) => p.z);
    const side = quantile(section.map((p) => Math.abs(p.x - cx)), 0.9);
    const depth = quantile(zs, 0.95) - quantile(zs, 0.05);
    const score = (side + depth * 0.55) / H + (f - 0.82) * 0.25;
    if (score < best) {
      best = score;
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
  const hipF = Math.max(0.5, Math.min(0.59, crotchF + 0.13));
  place("Hips", cx, hipF, zAt(hipF));
  const spineF = hipF + (neckF - hipF) * 0.30,
    chestF = hipF + (neckF - hipF) * 0.68;
  place("Spine", cx, spineF, zAt(spineF, 0.48));
  // A chest (or bust) pushes the front surface out; the spine stays back.
  place("Chest", cx, chestF, zAt(chestF, 0.35));
  place("Neck", cx, neckF - 0.022, zAt(neckF - 0.018, 0.36));
  place("Head", cx, neckF + 0.012, zAt(neckF + 0.012, 0.4));
  place("HeadTop", cx, 1, zAt(Math.min(0.98, neckF + 0.1)));
  const armF = Math.max(0.80, Math.min(0.825, neckF - 0.028));
  const shoulderHalf = Math.min(0.11 * H, Math.max(0.075 * H, (width(chestF) || 0.1 * H) * 0.94));
  const upper = band(0.3, 0.97);
  for (const [s, sign] of [["Left", 1], ["Right", -1]]) {
    const side = (p) => (p.x - cx) * sign;
    // Legs: hip joint from the thigh's cross-section just under the crotch
    // (or a standard hip width under a skirt), knee on the hip-ankle line.
    const feet = band(0, 0.22, (p) => side(p) > 0.005 * H);
    const legX = feet.length ? midOf(feet.map((p) => p.x), cx + sign * 0.1 * H) : cx + t[s + "Leg"][0];
    let ankleF = 0.065;
    // Tall shoes widen the lower sections for longer before meeting the ankle.
    const soleBand = band(0.032, 0.064, (p) => side(p) > 0.005 * H);
    const soleDepth = quantile(soleBand.map((p) => p.z), 0.95) - quantile(soleBand.map((p) => p.z), 0.05);
    for (let f = 0.07; f <= 0.105; f += 0.005) {
      const section = band(f - 0.008, f + 0.008, (p) => side(p) > 0.005 * H);
      const depth = quantile(section.map((p) => p.z), 0.95) - quantile(section.map((p) => p.z), 0.05);
      ankleF = f;
      if (depth < 0.68 * soleDepth) break;
    }
    const ankleBand = band(ankleF - 0.012, ankleF + 0.012, (p) => side(p) > 0.005 * H);
    const ankleX = midOf(ankleBand.map((p) => p.x), legX);
    const ankleZ = midOf(ankleBand.map((p) => p.z), cz);
    const sole = band(0, 0.07, (p) => side(p) > 0.005 * H).map((p) => p.z);
    const toeZ = sole.length ? quantile(sole, 0.97) : ankleZ + 0.12 * H;
    const thigh = gapBelow ? band(crotchF - 0.04, crotchF - 0.02, (p) => side(p) > 0.005 * H) : [];
    let hipX = thigh.length > 8 ? midOf(thigh.map((p) => p.x), NaN) : NaN;
    if (!Number.isFinite(hipX) || Math.abs(hipX - cx) > Math.abs(ankleX - cx) + 0.02 * H) hipX = cx + sign * 0.055 * H;
    hipX = cx + sign * Math.min(Math.max(Math.abs(hipX - cx), 0.035 * H), 0.12 * H);
    const upLegF = hipF - 0.019;
    const kneeF = ankleF + (upLegF - ankleF) * 0.52;
    const kneeX = hipX + (ankleX - hipX) * ((upLegF - kneeF) / Math.max(0.01, upLegF - ankleF));
    const knee = band(kneeF - 0.012, kneeF + 0.012, (p) => side(p) > 0.005 * H && Math.abs(p.x - kneeX) < 0.06 * H);
    place(s + "UpLeg", hipX, upLegF, zAt(upLegF, 0.46));
    place(s + "Leg", midOf(knee.map((p) => p.x), kneeX), kneeF, midOf(knee.map((p) => p.z), ankleZ));
    place(s + "Foot", ankleX, ankleF, ankleZ);
    place(s + "ToeBase", ankleX, 0.015, ankleZ + (toeZ - ankleZ) * 0.6);
    place(s + "ToeEnd", ankleX, 0.015, toeZ);

    // Arms: the fingertip is the most lateral point above the knees. Walk
    // cross-sections from the chest toward it: the shoulder is where the
    // arm leaves the torso, the wrist the thinnest section before the hand,
    // and every joint sits on the line through the section centres.
    const shoulderX = cx + sign * shoulderHalf;
    const S0 = new Vector3(shoulderX, at(armF), zAt(chestF));
    const outer = upper.filter((p) => side(p) > shoulderHalf * 1.25);
    const reach = quantile(outer.map(side), 0.995);
    // Use the centre of the fingertip envelope. The single farthest vertex
    // can be a thumb, a garment edge, or a point on the back of the hand.
    const tips = outer.filter((p) => side(p) > reach - 0.012 * H);
    const tip = tips.length
      ? new Vector3(cx + sign * reach, midOf(tips.map((p) => p.y), at(0.43)), midOf(tips.map((p) => p.z), S0.z))
      : new Vector3(shoulderX + sign * 0.05 * H, at(0.42), S0.z);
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
function weld(parts, eps) {
  const keys = new Map();
  const xyz = [];
  const ids = [];
  const triangleCount = parts.reduce((count, { geometry }) => count + (geometry.index?.count ?? geometry.attributes.position.count), 0);
  const triangles = new Int32Array(triangleCount);
  let offset = 0;
  for (const { geometry } of parts) {
    const pos = geometry.attributes.position;
    const id = new Int32Array(pos.count);
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v);
      const key = Math.round(x / eps) + "," + Math.round(y / eps) + "," + Math.round(z / eps);
      let k = keys.get(key);
      if (k === undefined) {
        k = keys.size;
        keys.set(key, k);
        xyz.push(x, y, z);
      }
      id[v] = k;
    }
    ids.push(id);
    const count = geometry.index?.count ?? pos.count;
    for (let i = 0; i + 2 < count; i += 3) {
      for (let j = 0; j < 3; j++) triangles[offset++] = id[geometry.index ? geometry.index.getX(i + j) : i + j];
    }
  }
  return { ids, count: keys.size, xyz: Float64Array.from(xyz), triangles: triangles.subarray(0, offset) };
}

function topology({ triangles, count, xyz }, includeNeighbours, height) {
  const parent = new Int32Array(count).map((_, i) => i);
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const start = new Int32Array(count + 1);
  const eachEdge = (visit) => {
    for (let i = 0; i < triangles.length; i += 3) {
      const a = triangles[i], b = triangles[i + 1], c = triangles[i + 2];
      if (a !== b) visit(a, b);
      if (b !== c) visit(b, c);
      if (c !== a) visit(c, a);
    }
  };
  eachEdge((a, b) => {
    parent[find(a)] = find(b);
    if (includeNeighbours) {
      start[a + 1]++;
      start[b + 1]++;
    }
  });
  const piece = parent.map((_, i) => find(i));
  if (!includeNeighbours) return { piece };
  for (let i = 0; i < count; i++) start[i + 1] += start[i];
  const list = new Int32Array(start[count]);
  const fill = start.slice(0, count);
  eachEdge((a, b) => {
    list[fill[a]++] = b;
    list[fill[b]++] = a;
  });
  const weight = new Float32Array(list.length);
  const minimum = height * 0.00035;
  for (let a = 0; a < count; a++) {
    let total = 0;
    for (let edge = start[a]; edge < start[a + 1]; edge++) {
      const b = list[edge];
      const d = Math.hypot(xyz[a * 3] - xyz[b * 3], xyz[a * 3 + 1] - xyz[b * 3 + 1], xyz[a * 3 + 2] - xyz[b * 3 + 2]);
      const w = 1 / (d + minimum) ** 2;
      weight[edge] = w;
      total += w;
    }
    for (let edge = start[a]; edge < start[a + 1]; edge++) weight[edge] *= 0.5 / total;
  }
  return { piece, start, list, weight };
}

function smoothstep(lo, hi, v) {
  const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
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
  const w = weld(parts, Math.max(1e-10, H * 1e-6));
  const M = w.count;
  const nb = topology(w, smoothing > 0, H);
  const { piece } = nb;
  const boxes = new Map();
  for (let v = 0; v < M; v++) {
    const c = piece[v];
    if (!boxes.has(c)) boxes.set(c, new Box3());
    boxes.get(c).expandByPoint(p.set(w.xyz[v * 3], w.xyz[v * 3 + 1], w.xyz[v * 3 + 2]));
  }
  const headY = joints.Head[1];
  const neckY = joints.Neck[1];
  const headIndex = segs.findIndex((s) => s.slot === "Head");
  const headRegion = (box) => box.min.y > neckY - H * 0.028 && box.max.y > headY + H * 0.025
    && box.min.x > cx - H * 0.11 && box.max.x < cx + H * 0.11 && box.max.x - box.min.x < H * 0.18;
  const headVertices = new Uint8Array(M);
  for (let i = 0; i < parts.length; i++) {
    const geometry = parts[i].geometry;
    geometry.computeBoundingBox();
    // Multipart face and hair keep moving with the head even when a lock or
    // an accessory extends below the jaw, close to an arm or shoulder.
    if (headRegion(geometry.boundingBox)) for (const id of w.ids[i]) headVertices[id] = 1;
  }
  const allowed = new Map();
  const rigidHeads = new Set();
  for (const [c, box] of boxes) {
    if (headRegion(box)) {
      rigidHeads.add(c);
      continue;
    }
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
    allowed.set(c, Uint8Array.from(segs, (s) =>
      Number(ok.has(s.group) || (!ok.has("torso") && (s.slot === "Chest" || s.slot === "Hips")))));
  }

  // A nearby bone on an unrelated limb cannot share a vertex's support.
  // Smoothly attenuate those influences as the nearest bone becomes clearer.
  const paths = segs.map(({ slot }) => {
    const path = [];
    for (let name = slot; name; name = SLOT_PARENT[name]) path.push(name);
    return path;
  });
  const affinity = paths.map((path) => paths.map((other) => {
    const common = path.findIndex((slot) => other.includes(slot));
    return common + other.indexOf(path[common]);
  }));
  const scores = new Float64Array(K);
  const shoulderRadius = [joints.RightArm, joints.LeftArm].map((arm) => Math.abs(arm[0] - cx) / H);
  let W = new Float32Array(M * K);
  for (let v = 0; v < M; v++) {
    const x = w.xyz[v * 3], y = w.xyz[v * 3 + 1], z = w.xyz[v * 3 + 2];
    const c = piece[v];
    const o = v * K;
    const lateral = (x - cx) / H;
    if (rigidHeads.has(c)) {
      W[o + headIndex] = 1;
      continue;
    }
    const ok = allowed.get(c);
    const u = Math.abs(lateral);
    const centralHead = smoothstep(neckY - H * 0.006, headY + H * 0.026, y) * (1 - smoothstep(0.065, 0.13, u));
    const head = headVertices[v] ? Math.max(centralHead, smoothstep(0.018, 0.048, u)) : centralHead;
    let scoreSum = 0;
    for (let k = 0; k < K; k++) {
      const s = segs[k];
      let gate = ok[k];
      if (s.side) gate *= smoothstep(-0.025, 0.012, lateral * s.side);
      if (s.leg) gate *= 1 - smoothstep(hipY - H * 0.02, hipY + H * 0.07, y);
      if (s.group.startsWith("arm")) {
        const radius = shoulderRadius[(s.side + 1) / 2];
        if (!s.slot.endsWith("Shoulder")) gate *= smoothstep(radius * 0.35, radius * 0.77, lateral * s.side);
        const central = 1 - smoothstep(radius * 0.5, radius * 1.12, lateral * s.side);
        gate *= 1 - central * smoothstep(neckY - H * 0.02, headY + H * 0.014, y);
      }
      const d = segDist(k, x, y, z) / H + 0.006;
      scores[k] = gate * s.gain / Math.pow(d, sharpness);
      scoreSum += scores[k];
    }
    let total = 0;
    for (let k = 0; k < K; k++) {
      if (!scores[k]) continue;
      let nearby = 0;
      for (let j = 0; j < K; j++) {
        const hops = affinity[k][j];
        nearby += (hops < 2 ? 1 : hops === 2 ? 0.45 : 0.1) * scores[j];
      }
      const value = (nearby / scoreSum) * scores[k];
      W[o + k] = value;
      total += value;
    }
    if (total > 0) {
      for (let k = 0; k < K; k++) W[o + k] *= (1 - head) / total;
      W[o + headIndex] += head;
    } else {
      let closest = 0;
      for (let k = 1; k < K; k++) if (segDist(k, x, y, z) < segDist(closest, x, y, z)) closest = k;
      W[o + closest] = 1 - head;
      W[o + headIndex] += head;
    }
  }
  // Average over the surface. Short edges carry more of the interpolation
  // so a densely tessellated seam stays stable next to larger triangles.
  if (smoothing > 0) {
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
        for (let k = 0; k < K; k++) next[o + k] = W[o + k] * 0.5;
        for (let e = s0; e < s1; e++) {
          const u = nb.list[e] * K;
          const f = nb.weight[e];
          for (let k = 0; k < K; k++) next[o + k] += W[u + k] * f;
        }
      }
      [W, next] = [next, W];
    }
  }
  // Keep the four strongest bones per welded vertex.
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
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const { geometry } = part;
    const pos = geometry.attributes.position;
    const si = new Uint16Array(pos.count * 4), sw = new Float32Array(pos.count * 4);
    for (let v = 0; v < pos.count; v++) {
      const t = w.ids[i][v] * 4;
      for (let j = 0; j < 4; j++) {
        const k = top[t + j];
        si[v * 4 + j] = k >= 0 ? segs[k].i : 0;
        sw[v * 4 + j] = k >= 0 ? topW[t + j] : 0;
      }
    }
    geometry.setAttribute("skinIndex", new Uint16BufferAttribute(si, 4));
    geometry.setAttribute("skinWeight", new Float32BufferAttribute(sw, 4));
    const mesh = new SkinnedMesh(geometry, part.material);
    if (part.morphTargetDictionary) mesh.morphTargetDictionary = { ...part.morphTargetDictionary };
    if (part.morphTargetInfluences) mesh.morphTargetInfluences = part.morphTargetInfluences.slice();
    mesh.name = part.name || "Body";
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    mesh.bind(skeleton, new Matrix4());
  }
  root.userData.rigMap = Object.fromEntries(SLOTS.map(([s]) => [s, s]));
  return root;
}
