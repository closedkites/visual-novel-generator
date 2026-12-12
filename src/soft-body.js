// Binds the elastic solver in soft-solver.js to a three.js model.
//
// A few control particles are sampled from the vertices inside each soft
// region. Every frame the particles' anchors are read from the animated
// (skinned) mesh on the CPU, the solver lets the particles lag, bounce and
// hang, and the offsets are sent to the vertex shader, which adds a blend of
// the nearest particles' offsets to each vertex after skinning. Only a
// handful of vertices are skinned on the CPU, so this stays cheap on phones.
import * as T from "three";
import {
  farthestPoints,
  neighbourEdges,
  pinWeights,
  readSoftRegions,
  SoftSolver,
} from "./soft-solver.js";
import { partRegionWeight } from "./part-region-weight.js";
import { paintedWeights, vertexAtHit } from "./soft-body-paint.js";

export const MAX_SOFT_PARTICLES = 48;
const CACHE_KEY = "soft-body-v2";
const CANDIDATE_LIMIT = 3000;
const _v = new T.Vector3();
const _u = new T.Vector3();
const _m = new T.Matrix4();
const _n = new T.Matrix3();

// --- surface colour ----------------------------------------------------
// Skin, dress and hair are often one mesh. A region can keep only vertices
// whose base colour is close to a picked colour (the dress, not the thighs
// inside the same box; the hair, not the face).
const pixelCache = new WeakMap();

function texturePixels(texture) {
  if (pixelCache.has(texture)) return pixelCache.get(texture);
  let result = null;
  const image = texture?.image;
  const width = image?.width || image?.videoWidth;
  const height = image?.height || image?.videoHeight;
  if (width && height && typeof document !== "undefined") {
    try {
      const scale = Math.min(1, 512 / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      result = { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
    } catch {
      result = null;
    }
  }
  pixelCache.set(texture, result);
  return result;
}

const _uv = new T.Vector2();

// Returns (vertexIndex) => [r, g, b] in 0..1 (sRGB), or null when unknown.
export function vertexColorSampler(mesh) {
  const geometry = mesh.geometry;
  const uv = geometry.getAttribute("uv");
  const colors = geometry.getAttribute("color");
  const materials = [mesh.material].flat();
  let materialOf = () => materials[0];
  if (Array.isArray(mesh.material) && geometry.groups.length) {
    const lookup = new Int16Array(geometry.getAttribute("position").count).fill(-1);
    for (const group of geometry.groups)
      for (let k = group.start; k < group.start + group.count; k++) {
        const vertex = geometry.index ? geometry.index.getX(k) : k;
        if (lookup[vertex] < 0) lookup[vertex] = group.materialIndex ?? 0;
      }
    materialOf = (vertex) => materials[Math.max(0, lookup[vertex])];
  }
  return (vertex) => {
    const material = materialOf(vertex);
    if (!material) return null;
    const color = material.color ? material.color.clone().convertLinearToSRGB() : new T.Color(1, 1, 1);
    let rgb = [color.r, color.g, color.b];
    const map = material.map;
    const pixels = map && uv && texturePixels(map);
    if (pixels) {
      map.updateMatrix();
      map.transformUv(_uv.fromBufferAttribute(uv, vertex));
      const x = Math.min(pixels.width - 1, Math.max(0, Math.floor(_uv.x * pixels.width)));
      const y = Math.min(pixels.height - 1, Math.max(0, Math.floor(_uv.y * pixels.height)));
      const k = (y * pixels.width + x) * 4;
      rgb = rgb.map((value, c) => (value * pixels.data[k + c]) / 255);
    } else if (map) return colors ? [colors.getX(vertex), colors.getY(vertex), colors.getZ(vertex)] : null;
    if (colors) rgb = rgb.map((value, c) => value * colors.getComponent(vertex, c));
    return rgb;
  };
}

// Connected pieces of a mesh ("islands"). A dress, a hair card or a shoe
// merged into the body mesh is usually still its own piece once vertices
// split at UV seams are welded back together. Each island gets its average
// colour, which tells cloth from skin far more reliably than single texels.
const islandCache = new WeakMap();

export function meshIslands(mesh, sample = vertexColorSampler(mesh)) {
  const geometry = mesh.geometry;
  const cached = islandCache.get(geometry);
  if (cached?.material === mesh.material) return cached;
  const position = geometry.getAttribute("position");
  const count = position.count;
  const parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const find = (i) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const join = (a, b) => {
    a = find(a);
    b = find(b);
    if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
  };
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const quantum = Math.max(1e-7, geometry.boundingBox.getSize(new T.Vector3()).length() * 1e-6);
  const welded = new Map();
  for (let i = 0; i < count; i++) {
    const key = Math.round(position.getX(i) / quantum) + "," + Math.round(position.getY(i) / quantum) + "," + Math.round(position.getZ(i) / quantum);
    const first = welded.get(key);
    if (first === undefined) welded.set(key, i);
    else join(first, i);
  }
  const index = geometry.index;
  const triangles = index ? index.count : count;
  for (let k = 0; k + 2 < triangles; k += 3) {
    const a = index ? index.getX(k) : k;
    join(a, index ? index.getX(k + 1) : k + 1);
    join(a, index ? index.getX(k + 2) : k + 2);
  }
  const island = new Int32Array(count);
  const sums = new Map();
  for (let i = 0; i < count; i++) {
    const root = (island[i] = find(i));
    let entry = sums.get(root);
    if (!entry) sums.set(root, (entry = [0, 0, 0, 0, 0]));
    entry[3]++;
    if (i % 3 && entry[3] > 8) continue; // sample a third of big islands
    const c = sample(i);
    if (!c) continue;
    entry[0] += c[0];
    entry[1] += c[1];
    entry[2] += c[2];
    entry[4]++;
  }
  const colors = new Map();
  for (const [root, [r, g, b, size, samples]] of sums)
    colors.set(root, { size, color: samples ? [r / samples, g / samples, b / samples] : null });
  const result = { material: mesh.material, island, colors, count };
  islandCache.set(geometry, result);
  return result;
}

// Average colour of the island a vertex belongs to, or the vertex's own
// colour when the whole mesh is one welded shell.
export function surfaceColor(mesh, vertex) {
  const sample = vertexColorSampler(mesh);
  const { island, colors, count } = meshIslands(mesh, sample);
  const piece = colors.get(island[vertex]);
  return piece?.color && piece.size < count * 0.6 ? piece.color : sample(vertex);
}

// Colour of the surface under a raycast hit (nearest corner of the face).
export function hitColor(hit) {
  const vertex = vertexAtHit(hit);
  return vertex === null ? null : surfaceColor(hit.object, vertex);
}

// sRGB (0..1) → CIE Lab. Baked shading changes lightness far more than hue,
// so the distance below counts lightness at a quarter.
export function toLab([r, g, b]) {
  const linear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [R, G, B] = [linear(r), linear(g), linear(b)];
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function colorDistance(a, b) {
  const p = toLab(a), q = toLab(b);
  return Math.hypot((p[0] - q[0]) * 0.25, p[1] - q[1], p[2] - q[2]) / 100;
}

export function colorMatch(rgb, target, tolerance) {
  if (!target || !rgb) return 1;
  const d = colorDistance(rgb, target);
  if (d <= tolerance) return 1;
  return Math.max(0, 1 - (d - tolerance) / (tolerance * 0.3 + 1e-6));
}

function visibleUnder(node, root) {
  for (let item = node; item && item !== root.parent; item = item.parent)
    if (!item.visible) return false;
  return true;
}

// Rest positions of every mesh vertex in the root's local space. Skinned
// geometry is stored in bind pose, so this does not depend on the current
// animation frame.
export function restVertices(root) {
  root.updateMatrixWorld(true);
  const inverse = new T.Matrix4().copy(root.matrixWorld).invert();
  const meshes = [];
  root.traverse((node) => {
    const position = node.isMesh && node.geometry?.getAttribute("position");
    if (!position?.count || !visibleUnder(node, root) || node.userData.softIgnore) return;
    const matrix = new T.Matrix4().multiplyMatrices(inverse, node.matrixWorld);
    const positions = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      _v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      positions[i * 3] = _v.x;
      positions[i * 3 + 1] = _v.y;
      positions[i * 3 + 2] = _v.z;
    }
    meshes.push({ mesh: node, positions, count: position.count });
  });
  return meshes;
}

export function restBounds(rest) {
  const box = new T.Box3();
  for (const { positions } of rest)
    for (let i = 0; i < positions.length; i += 3)
      box.expandByPoint(_v.set(positions[i], positions[i + 1], positions[i + 2]));
  return box;
}

// A region or touch zone can be stored in model metres ("model") or as
// fractions of the model's rest bounds ("bounds") so templates fit any asset.
export function resolveRegionBox(region, bounds) {
  if (region.space !== "bounds") return { center: [...region.center], size: [...region.size] };
  const min = bounds.min.toArray();
  const extent = bounds.getSize(new T.Vector3()).toArray();
  return {
    center: region.center.map((value, axis) => min[axis] + value * extent[axis]),
    size: region.size.map((value, axis) => Math.max(1e-4, value * extent[axis])),
  };
}

// Region weight with the falloff band outside the box, so surface vertices
// lying exactly on the box (common with "bounds" regions) still move fully.
export function softRegionWeight(point, region, resolved) {
  return boxWeight(region, resolved)(point);
}

function boxWeight(region, resolved) {
  const size = resolved.size.map((value) => value * (1 + 2 * region.falloff));
  const box = boxOf({ center: resolved.center, size });
  const falloff = region.falloff / (1 + 2 * region.falloff);
  return (point) => partRegionWeight(point, box, falloff, size);
}

export function boxOf({ center, size }) {
  return new T.Box3().setFromCenterAndSize(new T.Vector3().fromArray(center), new T.Vector3().fromArray(size));
}

function patchMaterial(material, uniform, preview) {
  if (!material || material.isShaderMaterial) return material;
  const patched = material.clone();
  patched.onBeforeCompile = (shader) => {
    shader.uniforms.softOffsets = uniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nattribute vec4 softIndex;\nattribute vec4 softWeight;\nattribute float softMask;\nvarying float vSoftMask;\nuniform vec3 softOffsets[${MAX_SOFT_PARTICLES}];`,
      )
      .replace(
        "#include <skinning_vertex>",
        "#include <skinning_vertex>\n\tvSoftMask = softMask;\n\ttransformed += softOffsets[ int( softIndex.x ) ] * softWeight.x + softOffsets[ int( softIndex.y ) ] * softWeight.y + softOffsets[ int( softIndex.z ) ] * softWeight.z + softOffsets[ int( softIndex.w ) ] * softWeight.w;",
      );
    shader.uniforms.softPreview = preview;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vSoftMask;\nuniform vec3 softPreview;")
      .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, softPreview, 0.65 * vSoftMask);\n#include <opaque_fragment>");
  };
  patched.customProgramCacheKey = () => CACHE_KEY;
  return patched;
}

// A light copy that shares every attribute with the source but adds ours, so
// instances of the same asset never fight over shared geometry.
function wrapGeometry(source, index, weight, mask) {
  const geometry = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) geometry.setAttribute(name, attribute);
  geometry.setIndex(source.index);
  geometry.morphAttributes = source.morphAttributes;
  geometry.morphTargetsRelative = source.morphTargetsRelative;
  for (const group of source.groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  geometry.drawRange = { ...source.drawRange };
  geometry.boundingBox = source.boundingBox;
  geometry.boundingSphere = source.boundingSphere;
  geometry.name = source.name;
  geometry.setAttribute("softIndex", index);
  geometry.setAttribute("softWeight", weight);
  geometry.setAttribute("softMask", mask);
  geometry.userData.softSource = source;
  return geometry;
}

export class SoftBodyRig {
  constructor(root, regions, { up = [0, 1, 0] } = {}) {
    this.root = root;
    this.up = up;
    this.regions = readSoftRegions(regions).filter(({ enabled }) => enabled);
    this.groups = [];
    this.bindings = [];
    this.fresh = true;
    this.build();
  }

  get active() {
    return this.groups.length > 0;
  }

  build() {
    const rest = restVertices(this.root);
    this.rest = rest;
    this.bounds = restBounds(rest);
    let used = 0;
    for (const [regionIndex, region] of this.regions.entries()) {
      if (used >= MAX_SOFT_PARTICLES - 2) break;
      const resolved = resolveRegionBox(region, this.bounds);
      const weight = boxWeight(region, resolved);
      const paintedBox = new T.Box3();
      let color = region.color || null;
      let onlyMesh = region.mesh ? rest.find(({ mesh }) => mesh.name === region.mesh)?.mesh ?? null : null;
      if (!color && region.colorFrom) {
        const near = this.vertexNear(region.colorFrom);
        if (near) {
          color = this.colorOf(near[0], near[1]);
          onlyMesh = near[0].mesh;
        }
      }
      const matches = new Map();
      const candidates = [];
      for (const [meshIndex, entry] of rest.entries()) {
        if (onlyMesh && entry.mesh !== onlyMesh) continue;
        const { positions, count } = entry;
        const mask = region.strokes ? paintedWeights(entry, region.strokes, region.falloff) : new Float32Array(count);
        if (!mask) continue;
        const match = !region.strokes && color ? this.colorWeights(entry, region, weight, color) : null;
        matches.set(entry.mesh, mask);
        for (let i = 0; i < count; i++) {
          _v.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
          if (!region.strokes) mask[i] = weight(_v) * (match?.[i] ?? 1);
          else if (mask[i] > 0) paintedBox.expandByPoint(_v);
          if (mask[i] > 0.5) candidates.push(meshIndex, i);
        }
      }
      if (candidates.length < 6) continue;
      if (!paintedBox.isEmpty()) {
        resolved.center = paintedBox.getCenter(_v).toArray();
        resolved.size = paintedBox.getSize(_v).toArray().map((length) => Math.max(length, 0.0001));
      }
      const stride = Math.max(1, Math.floor(candidates.length / 2 / CANDIDATE_LIMIT));
      const refs = [];
      const points = [];
      for (let k = 0; k < candidates.length; k += 2 * stride) {
        const [meshIndex, i] = [candidates[k], candidates[k + 1]];
        refs.push([meshIndex, i]);
        const p = rest[meshIndex].positions;
        points.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
      }
      // Start from the candidate nearest the region centre.
      let first = 0, nearest = Infinity;
      for (let k = 0; k < refs.length; k++) {
        const d = (points[k * 3] - resolved.center[0]) ** 2 + (points[k * 3 + 1] - resolved.center[1]) ** 2 + (points[k * 3 + 2] - resolved.center[2]) ** 2;
        if (d < nearest) [nearest, first] = [d, k];
      }
      const left = MAX_SOFT_PARTICLES - used;
      const budget = Math.min(region.particles, Math.max(3, Math.floor(left / (this.regions.length - regionIndex))));
      const chosen = farthestPoints(points, budget, first);
      if (chosen.length < 3) continue;
      const particleRest = new Float64Array(chosen.length * 3);
      chosen.forEach((k, j) => particleRest.set(points.slice(k * 3, k * 3 + 3), j * 3));
      const sources = chosen.map((k) => ({ mesh: rest[refs[k][0]].mesh, index: refs[k][1] }));
      const group = {
        region,
        matches,
        box: boxOf(resolved),
        resolved,
        sources,
        rest: particleRest,
        start: used,
        radius: Math.max(...resolved.size) * 0.6,
      };
      const anchors = this.anchors(group);
      group.solver = new SoftSolver({
        anchors,
        edges: neighbourEdges(particleRest, Math.min(4, chosen.length - 1)),
        pins: pinWeights(particleRest, region),
        region,
        maxOffset: Math.max(...resolved.size) * 0.3,
      });
      used += chosen.length;
      this.groups.push(group);
    }
    if (!this.groups.length) return;
    for (const entry of rest) this.bindMesh(entry);
  }

  // Island colour when the mesh is split in pieces, else the texel colour.
  colorOf(entry, vertex) {
    if (!entry.sample) {
      entry.sample = vertexColorSampler(entry.mesh);
      try {
        entry.islands = meshIslands(entry.mesh, entry.sample);
      } catch {
        entry.islands = null;
      }
    }
    const pieces = entry.islands;
    const piece = pieces?.colors.get(pieces.island[vertex]);
    return piece?.color && piece.size < pieces.count * 0.6 ? piece.color : entry.sample(vertex);
  }

  // Per-vertex "same material" weight inside a region, smoothed over the
  // mesh so single texels that happen to match (a pink pixel on a thigh)
  // do not tear off as spikes.
  colorWeights(entry, region, weight, color) {
    const { positions, count, mesh } = entry;
    let match = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      _v.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      if (weight(_v) > 0) match[i] = colorMatch(this.colorOf(entry, i), color, region.colorTolerance);
    }
    const index = mesh.geometry.index;
    const triangles = index ? index.count : count;
    const sum = new Float32Array(count);
    const degree = new Float32Array(count);
    for (let pass = 0; pass < 4; pass++) {
      sum.fill(0);
      degree.fill(0);
      for (let k = 0; k + 2 < triangles; k += 3) {
        const a = index ? index.getX(k) : k, b = index ? index.getX(k + 1) : k + 1, c = index ? index.getX(k + 2) : k + 2;
        sum[a] += match[b] + match[c];
        sum[b] += match[a] + match[c];
        sum[c] += match[a] + match[b];
        degree[a] += 2;
        degree[b] += 2;
        degree[c] += 2;
      }
      const next = new Float32Array(count);
      for (let i = 0; i < count; i++) next[i] = degree[i] ? 0.4 * match[i] + (0.6 * sum[i]) / degree[i] : match[i];
      match = next;
    }
    for (let i = 0; i < count; i++) {
      const t = Math.min(1, Math.max(0, (match[i] - 0.45) / 0.35));
      match[i] = t * t * (3 - 2 * t);
    }
    return match;
  }

  // The vertex nearest to a point given as bounds fractions: [entry, index].
  vertexNear(fraction) {
    const min = this.bounds.min.toArray();
    const extent = this.bounds.getSize(new T.Vector3()).toArray();
    const target = fraction.map((f, axis) => min[axis] + f * extent[axis]);
    let best = null, distance = Infinity;
    for (const entry of this.rest)
      for (let i = 0; i < entry.count; i++) {
        const d = (entry.positions[i * 3] - target[0]) ** 2 + (entry.positions[i * 3 + 1] - target[1]) ** 2 + (entry.positions[i * 3 + 2] - target[2]) ** 2;
        if (d < distance) [best, distance] = [[entry, i], d];
      }
    return best;
  }

  worldScale() {
    return this.root.matrixWorld.getMaxScaleOnAxis() || 1;
  }

  bindMesh(entry) {
    const { mesh, positions, count } = entry;
    const index = new Float32Array(count * 4);
    const weight = new Float32Array(count * 4);
    let bound = false;
    const slots = [];
    for (let i = 0; i < count; i++) {
      _v.set(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      slots.length = 0;
      for (const group of this.groups) {
        const r = group.matches.get(mesh)?.[i] ?? 0;
        if (r <= 0) continue;
        // Inverse distance blend of the three nearest particles.
        const near = [];
        for (let j = 0; j < group.sources.length; j++) {
          const d = (group.rest[j * 3] - _v.x) ** 2 + (group.rest[j * 3 + 1] - _v.y) ** 2 + (group.rest[j * 3 + 2] - _v.z) ** 2;
          near.push([d, j]);
        }
        near.sort((a, b) => a[0] - b[0]);
        const top = near.slice(0, 3);
        const scale = (top[0][0] || 1e-8) + 1e-8;
        let sum = 0;
        for (const item of top) sum += item[2] = 1 / (item[0] / scale + 0.15);
        for (const [, j, w] of top) slots.push([group.start + j, (r * w) / sum]);
      }
      if (!slots.length) continue;
      slots.sort((a, b) => b[1] - a[1]);
      for (let s = 0; s < Math.min(4, slots.length); s++) {
        index[i * 4 + s] = slots[s][0];
        weight[i * 4 + s] = slots[s][1];
      }
      bound = true;
    }
    if (!bound) return;
    const uniform = { value: Array.from({ length: MAX_SOFT_PARTICLES }, () => new T.Vector3()) };
    const preview = { value: new T.Color() };
    const originalMaterial = mesh.material;
    const binding = {
      mesh,
      uniform,
      preview,
      originalMaterial,
      originalGeometry: mesh.geometry,
      index: new T.BufferAttribute(index, 4),
      weight: new T.BufferAttribute(weight, 4),
      mask: new T.BufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage),
    };
    binding.material = Array.isArray(originalMaterial)
      ? originalMaterial.map((material) => patchMaterial(material, uniform, preview))
      : patchMaterial(originalMaterial, uniform, preview);
    binding.geometry = wrapGeometry(mesh.geometry, binding.index, binding.weight, binding.mask);
    mesh.material = binding.material;
    mesh.geometry = binding.geometry;
    this.bindings.push(binding);
  }

  showSelection(id, color) {
    const group = this.groups.find(({ region }) => region.id === id);
    for (const binding of this.bindings) {
      const source = group?.matches.get(binding.mesh);
      if (source) binding.mask.array.set(source);
      else binding.mask.array.fill(0);
      binding.mask.needsUpdate = true;
      binding.preview.value.set(color);
    }
  }

  coversHit(id, hit) {
    const group = this.groups.find(({ region }) => region.id === id);
    return !!group && this.groupCoversHit(group, hit);
  }

  groupCoversHit(group, hit) {
    if (!hit || !group.region.strokes) return true;
    const weights = group.matches.get(hit.object);
    const { face, barycoord } = hit;
    if (!weights || !face) return false;
    if (!barycoord) return weights[vertexAtHit(hit)] > 0.08;
    return (weights[face.a] * barycoord.x + weights[face.b] * barycoord.y + weights[face.c] * barycoord.z) > 0.08;
  }

  anchors(group, target = new Float64Array(group.sources.length * 3)) {
    group.sources.forEach(({ mesh, index }, j) => {
      mesh.getVertexPosition(index, _v);
      _v.applyMatrix4(mesh.matrixWorld);
      target[j * 3] = _v.x;
      target[j * 3 + 1] = _v.y;
      target[j * 3 + 2] = _v.z;
    });
    return target;
  }

  // Another system (part shapes, pose tracks) swapped the mesh geometry:
  // carry our attributes over to the new one.
  keepGeometry(binding) {
    const { mesh } = binding;
    if (mesh.geometry === binding.geometry) return;
    const source = mesh.geometry;
    if (source.getAttribute("position")?.count * 4 !== binding.index.array.length) {
      binding.geometry = null;
      return;
    }
    binding.geometry?.dispose();
    binding.originalGeometry = source;
    binding.geometry = wrapGeometry(source, binding.index, binding.weight, binding.mask);
    mesh.geometry = binding.geometry;
  }

  // Rotation of a region from rest to now (polar part of the covariance of
  // rest offsets and current anchor offsets).
  regionRotation(group, anchors) {
    const n = group.sources.length;
    const rest = group.restWorld ?? (group.restWorld = new Float64Array(n * 3));
    const m = this.root.matrixWorld;
    for (let j = 0; j < n; j++) {
      _v.set(group.rest[j * 3], group.rest[j * 3 + 1], group.rest[j * 3 + 2]).applyMatrix4(m);
      rest[j * 3] = _v.x;
      rest[j * 3 + 1] = _v.y;
      rest[j * 3 + 2] = _v.z;
    }
    const mean = (array, c) => {
      let sum = 0;
      for (let j = 0; j < n; j++) sum += array[j * 3 + c];
      return sum / n;
    };
    const ra = [0, 1, 2].map((c) => mean(rest, c));
    const aa = [0, 1, 2].map((c) => mean(anchors, c));
    const e = new Array(9).fill(0);
    for (let j = 0; j < n; j++)
      for (let r = 0; r < 3; r++)
        for (let c = 0; c < 3; c++)
          e[r * 3 + c] += (anchors[j * 3 + r] - aa[r]) * (rest[j * 3 + c] - ra[c]);
    // Regularise thin (almost flat) particle sets so the polar iteration
    // stays stable; this only biases toward "no rotation".
    const trace = Math.abs(e[0]) + Math.abs(e[4]) + Math.abs(e[8]);
    if (!(trace > 1e-12)) return null;
    for (const k of [0, 4, 8]) e[k] += trace * 0.02;
    const R = new T.Matrix3().set(...e);
    if (Math.abs(R.determinant()) < 1e-15) return null;
    const inverse = new T.Matrix3();
    for (let i = 0; i < 12; i++) {
      inverse.copy(R).invert().transpose();
      for (let k = 0; k < 9; k++) R.elements[k] = 0.5 * (R.elements[k] + inverse.elements[k]);
    }
    return R.determinant() > 0 ? R : null;
  }

  extraGravity(group, anchors) {
    const g = 9.81 * group.region.gravity;
    if (!g) return [0, 0, 0];
    const R = this.regionRotation(group, anchors);
    if (!R) return [0, 0, 0];
    _u.set(0, 1, 0).applyMatrix3(R);
    return [g * _u.x, g * (_u.y - 1), g * _u.z];
  }

  step(dt) {
    if (!this.groups.length) return;
    const offsets = [];
    for (const group of this.groups) {
      const anchors = this.anchors(group, group.scratch);
      group.scratch = anchors;
      const { solver } = group;
      const scale = this.worldScale();
      solver.maxOffset = Math.max(...group.resolved.size) * 0.3 * scale;
      // Large jumps are teleports (scene change, new transform): no whip.
      let jump = 0;
      for (let k = 0; k < anchors.length; k++) jump = Math.max(jump, Math.abs(anchors[k] - solver.anchor[k]));
      if (this.fresh || jump > 1.5 * scale) solver.reset(anchors);
      else {
        solver.setAnchors(anchors);
        solver.step(dt, this.extraGravity(group, anchors));
      }
      for (let j = 0; j < solver.count; j++) {
        const o = solver.offset(j);
        const amount = group.region.amount;
        offsets[group.start + j] = [o[0] * amount, o[1] * amount, o[2] * amount];
      }
    }
    this.fresh = false;
    for (const binding of this.bindings) {
      this.keepGeometry(binding);
      _m.copy(binding.mesh.matrixWorld).invert();
      _n.setFromMatrix4(_m);
      for (let k = 0; k < MAX_SOFT_PARTICLES; k++) {
        const o = offsets[k];
        if (o) binding.uniform.value[k].fromArray(o).applyMatrix3(_n);
        else binding.uniform.value[k].set(0, 0, 0);
      }
    }
  }

  nearestGroup(point, slack = 1, hit) {
    let best = null, bestDistance = Infinity;
    for (const group of this.groups) {
      if (!this.groupCoversHit(group, hit)) continue;
      const { solver } = group;
      for (let j = 0; j < solver.count; j++) {
        const d = Math.hypot(solver.x[j * 3] - point[0], solver.x[j * 3 + 1] - point[1], solver.x[j * 3 + 2] - point[2]);
        if (d < bestDistance && d < group.radius * this.worldScale() * slack) [best, bestDistance] = [group, d];
      }
    }
    return best;
  }

  // Flick the surface at a world point. `impulse` is a world velocity (m/s).
  poke(point, impulse, hit) {
    let touched = 0;
    for (const group of this.groups) {
      if (!this.groupCoversHit(group, hit)) continue;
      touched += group.solver.poke(point, impulse, group.radius * this.worldScale());
    }
    return touched;
  }

  grab(point, hit) {
    this.release();
    const group = this.nearestGroup(point, 1.5, hit);
    if (!group?.solver.startGrab(point, group.radius * this.worldScale())) return false;
    this.grabbed = group;
    return true;
  }

  drag(target) {
    this.grabbed?.solver.moveGrab(target);
  }

  release() {
    this.grabbed?.solver.endGrab();
    this.grabbed = null;
  }

  // Shake every region a little (used by "Lắc thử" in the editor).
  shake(strength = 1.2) {
    for (const group of this.groups) {
      const { solver } = group;
      for (let j = 0; j < solver.count; j++) {
        solver.v[j * 3] += (Math.random() - 0.5) * strength;
        solver.v[j * 3 + 1] += (Math.random() - 0.2) * strength;
        solver.v[j * 3 + 2] += (Math.random() - 0.5) * strength;
      }
    }
  }

  particlePositions() {
    return this.groups.map((group) => ({ type: group.region.type, points: Array.from(group.solver.x) }));
  }

  dispose() {
    this.release();
    for (const binding of this.bindings) {
      const { mesh } = binding;
      if (mesh.geometry === binding.geometry) mesh.geometry = binding.originalGeometry;
      if (mesh.material === binding.material) mesh.material = binding.originalMaterial;
      binding.geometry?.dispose();
      for (const material of [binding.material].flat())
        if (!(Array.isArray(binding.originalMaterial) ? binding.originalMaterial.includes(material) : binding.originalMaterial === material))
          material.dispose();
    }
    this.bindings = [];
    this.groups = [];
  }
}
