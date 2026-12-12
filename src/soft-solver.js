// Small elastic solver for jiggle on skin, cloth and hair.
//
// Adapted from the idea behind NeDO (Neural Deformable Optimizer,
// github.com/zhojyu/nedo, Apache-2.0): each time step minimises the implicit
// Euler "incremental potential"
//
//   E(x) = 1/(2h²)·|x − y|²_M  +  E_elastic(x)  +  E_pin(x)  +  E_grab(x)
//
// where y = x + h·v + h²·g is the inertial prediction. NeDO replaces the
// classic vertex block descent iterations with a learned GPU optimizer over
// thousands of cloth vertices. A browser game only needs a few dozen control
// particles per region, so this file keeps the same energy but minimises it
// with plain per-particle Gauss–Seidel Newton steps (the VBD baseline NeDO is
// compared against). The skinned mesh supplies an "anchor" for every particle
// each frame; the elastic term keeps neighbour offsets close to the skinned
// offsets (rotation aware without polar decompositions), the pin term pulls
// particles back toward their anchors, and grab targets let a finger pull the
// surface.

export const SOFT_TYPES = ["skin", "cloth", "hair"];

export const SOFT_PRESETS = Object.freeze({
  skin: Object.freeze({ label: "Da / thịt", stiffness: 0.45, damping: 0.12, gravity: 0, amount: 1, pin: "uniform", particles: 10 }),
  cloth: Object.freeze({ label: "Vải / quần áo", stiffness: 0.35, damping: 0.08, gravity: 0.6, amount: 1, pin: "top", particles: 16 }),
  hair: Object.freeze({ label: "Tóc", stiffness: 0.28, damping: 0.1, gravity: 0.8, amount: 1, pin: "top", particles: 14 }),
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const finite = (value, fallback) => (Number.isFinite(value) ? value : fallback);
const lerp = (a, b, t) => a + (b - a) * t;
const validPoint = (value) => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);

function readStroke(raw) {
  if (!raw || typeof raw.mesh !== "string" || !raw.mesh || !Number.isInteger(raw.vertex) || raw.vertex < 0 || !(raw.radius > 0) || !Number.isFinite(raw.radius)) return null;
  return { mesh: raw.mesh, vertex: raw.vertex, radius: raw.radius, ...(raw.erase ? { erase: true } : {}) };
}

// Normalise one region read from project data. Returns null when unusable.
export function readSoftRegion(raw) {
  if (!raw || typeof raw !== "object") return null;
  const type = SOFT_TYPES.includes(raw.type) ? raw.type : null;
  if (!type || !validPoint(raw.center) || !validPoint(raw.size)) return null;
  if (!raw.size.every((value) => value > 0)) return null;
  const preset = SOFT_PRESETS[type];
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : `${type}-${raw.center.join(",")}`,
    name: typeof raw.name === "string" ? raw.name : preset.label,
    type,
    space: raw.space === "bounds" ? "bounds" : "model",
    center: [...raw.center],
    size: [...raw.size],
    falloff: clamp(finite(raw.falloff, 0.25), 0, 0.5),
    stiffness: clamp(finite(raw.stiffness, preset.stiffness), 0, 1),
    damping: clamp(finite(raw.damping, preset.damping), 0, 0.9),
    gravity: clamp(finite(raw.gravity, preset.gravity), 0, 1),
    amount: clamp(finite(raw.amount, preset.amount), 0, 2),
    particles: Math.round(clamp(finite(raw.particles, preset.particles), 3, 32)),
    // Keep only vertices whose base colour is close to `color` (sRGB 0..1),
    // or to the colour found at `colorFrom` (a point in bounds fractions).
    ...(validPoint(raw.color) ? { color: raw.color.map((c) => clamp(c, 0, 1)) } : {}),
    ...(validPoint(raw.colorFrom) ? { colorFrom: [...raw.colorFrom] } : {}),
    colorTolerance: clamp(finite(raw.colorTolerance, 0.1), 0.02, 0.6),
    ...(typeof raw.mesh === "string" && raw.mesh ? { mesh: raw.mesh } : {}),
    ...(Array.isArray(raw.strokes) ? { strokes: raw.strokes.map(readStroke).filter(Boolean) } : {}),
    enabled: raw.enabled !== false,
  };
}

export function readSoftRegions(list) {
  return (Array.isArray(list) ? list : []).map(readSoftRegion).filter(Boolean);
}

// Stiffness 0..1 → spring constants (per unit mass, 1/s²).
export function softConstants(region) {
  const s = region.stiffness;
  return {
    pin: lerp(18, 520, s * s),
    edge: lerp(12, 300, s),
    damping: region.damping,
    gravity: 9.81 * region.gravity,
  };
}

// Farthest point sampling: well spread control particles from candidates.
// `points` is a flat xyz array.
export function farthestPoints(points, count, first = 0) {
  const total = points.length / 3;
  if (!total) return [];
  count = Math.min(count, total);
  const chosen = [first];
  const distance = new Float64Array(total).fill(Infinity);
  let last = first;
  while (chosen.length < count) {
    let best = -1;
    let bestDistance = -1;
    const lx = points[last * 3], ly = points[last * 3 + 1], lz = points[last * 3 + 2];
    for (let i = 0; i < total; i++) {
      const dx = points[i * 3] - lx, dy = points[i * 3 + 1] - ly, dz = points[i * 3 + 2] - lz;
      const d = dx * dx + dy * dy + dz * dz;
      if (d < distance[i]) distance[i] = d;
      if (distance[i] > bestDistance) {
        bestDistance = distance[i];
        best = i;
      }
    }
    if (bestDistance <= 1e-12) break;
    chosen.push(best);
    last = best;
  }
  return chosen;
}

// Connect each particle to its k nearest neighbours (undirected, unique).
export function neighbourEdges(points, k = 4) {
  const total = points.length / 3;
  const edges = new Set();
  for (let i = 0; i < total; i++) {
    const near = [];
    for (let j = 0; j < total; j++) {
      if (i === j) continue;
      const dx = points[i * 3] - points[j * 3], dy = points[i * 3 + 1] - points[j * 3 + 1], dz = points[i * 3 + 2] - points[j * 3 + 2];
      near.push([dx * dx + dy * dy + dz * dz, j]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, j] of near.slice(0, k)) edges.add(i < j ? `${i},${j}` : `${j},${i}`);
  }
  return [...edges].map((key) => key.split(",").map(Number));
}

// Pin weight of each particle: uniform for skin, hanging from the top of the
// region for cloth and hair (top row follows the body, the hem swings).
export function pinWeights(points, region, up = 1) {
  const total = points.length / 3;
  const weights = new Float64Array(total).fill(1);
  if (region.type === "skin") return weights;
  let top = -Infinity, bottom = Infinity;
  for (let i = 0; i < total; i++) {
    const y = points[i * 3 + up];
    top = Math.max(top, y);
    bottom = Math.min(bottom, y);
  }
  const span = Math.max(1e-6, top - bottom);
  for (let i = 0; i < total; i++) {
    const t = (top - points[i * 3 + up]) / span;
    weights[i] = Math.max(0.03, 6 * (1 - t) ** 3);
  }
  return weights;
}

export class SoftSolver {
  // anchors: flat xyz rest positions; edges: [[i,j]...]; pins: Float64Array
  constructor({ anchors, edges = [], pins, region, maxOffset = Infinity }) {
    const total = anchors.length / 3;
    this.count = total;
    this.x = Float64Array.from(anchors);
    this.v = new Float64Array(total * 3);
    this.anchor = Float64Array.from(anchors);
    this.previousAnchor = Float64Array.from(anchors);
    this.edges = edges;
    this.pins = pins ?? new Float64Array(total).fill(1);
    this.region = region;
    this.constants = softConstants(region);
    this.maxOffset = maxOffset;
    this.neighbours = Array.from({ length: total }, () => []);
    for (const [a, b] of edges) {
      this.neighbours[a].push(b);
      this.neighbours[b].push(a);
    }
    this.grab = null;
    this.prediction = new Float64Array(total * 3);
    this.start = new Float64Array(total * 3);
    this.interpolated = new Float64Array(total * 3);
    this.gradient = new Float64Array(3);
    this.iterations = 6;
  }

  // Jump straight to the anchors (after teleports or a new clip).
  reset(anchors = this.anchor) {
    this.anchor.set(anchors);
    this.previousAnchor.set(anchors);
    this.x.set(anchors);
    this.v.fill(0);
  }

  setAnchors(anchors) {
    this.previousAnchor.set(this.anchor);
    this.anchor.set(anchors);
  }

  // Pull particles near `point` toward a moving target (a finger).
  startGrab(point, radius) {
    const weights = new Map();
    for (let i = 0; i < this.count; i++) {
      const dx = this.x[i * 3] - point[0], dy = this.x[i * 3 + 1] - point[1], dz = this.x[i * 3 + 2] - point[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d < radius) weights.set(i, [(1 - d / radius) ** 2, [dx, dy, dz]]);
    }
    if (!weights.size) return false;
    this.grab = { weights, target: [...point] };
    return true;
  }

  moveGrab(target) {
    if (this.grab) this.grab.target = [...target];
  }

  endGrab() {
    this.grab = null;
  }

  // Push particles near `point` along `impulse` (m/s), falling off with distance.
  poke(point, impulse, radius) {
    let touched = 0;
    for (let i = 0; i < this.count; i++) {
      const dx = this.x[i * 3] - point[0], dy = this.x[i * 3 + 1] - point[1], dz = this.x[i * 3 + 2] - point[2];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= radius) continue;
      const w = (1 - d / radius) ** 2;
      for (let c = 0; c < 3; c++) this.v[i * 3 + c] += impulse[c] * w;
      touched++;
    }
    return touched;
  }

  // accel: extra acceleration in world space (m/s²). The skinned shape
  // already hangs correctly in its rest orientation, so callers pass only
  // the gravity that differs from it (see SoftBodyRig.extraGravity).
  step(dt, accel = [0, 0, 0]) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 1 / 15);
    const substeps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / substeps;
    const { pin, edge, damping } = this.constants;
    const { x, v, anchor, previousAnchor, pins, neighbours } = this;
    const n = this.count;
    const inertia = 1 / (h * h);
    const { prediction: y, start, interpolated: a, gradient } = this;
    const grabK = 400;
    const grabbed = this.grab?.weights;
    for (let s = 0; s < substeps; s++) {
      const t = (s + 1) / substeps;
      for (let i = 0; i < n * 3; i++) a[i] = lerp(previousAnchor[i], anchor[i], t);
      start.set(x);
      for (let i = 0; i < n; i++)
        for (let c = 0; c < 3; c++) {
          const k = i * 3 + c;
          y[k] = x[k] + h * v[k] + h * h * accel[c];
          x[k] = y[k];
        }
      for (let iteration = 0; iteration < this.iterations; iteration++) {
        for (let i = 0; i < n; i++) {
          const kp = pin * pins[i];
          let hessian = inertia + kp;
          for (let c = 0; c < 3; c++) {
            const k = i * 3 + c;
            gradient[c] = inertia * (x[k] - y[k]) + kp * (x[k] - a[k]);
          }
          for (const j of neighbours[i]) {
            hessian += edge;
            for (let c = 0; c < 3; c++)
              gradient[c] += edge * ((x[i * 3 + c] - x[j * 3 + c]) - (a[i * 3 + c] - a[j * 3 + c]));
          }
          const held = grabbed?.get(i);
          if (held) {
            const kg = grabK * held[0];
            hessian += kg;
            for (let c = 0; c < 3; c++) gradient[c] += kg * (x[i * 3 + c] - (this.grab.target[c] + held[1][c]));
          }
          for (let c = 0; c < 3; c++) x[i * 3 + c] -= gradient[c] / hessian;
        }
      }
      // Keep the surface from tearing away from the body.
      for (let i = 0; i < n; i++) {
        const dx = x[i * 3] - a[i * 3], dy = x[i * 3 + 1] - a[i * 3 + 1], dz = x[i * 3 + 2] - a[i * 3 + 2];
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > this.maxOffset) {
          const f = this.maxOffset / d;
          x[i * 3] = a[i * 3] + dx * f;
          x[i * 3 + 1] = a[i * 3 + 1] + dy * f;
          x[i * 3 + 2] = a[i * 3 + 2] + dz * f;
        }
      }
      // Damp motion relative to the body, not to the world, so a walking
      // character does not drag its skirt behind like a parachute.
      const keep = (1 - damping) ** (h * 60);
      const t0 = s / substeps;
      for (let k = 0; k < n * 3; k++) {
        const bodyVelocity = (a[k] - lerp(previousAnchor[k], anchor[k], t0)) / h;
        v[k] = bodyVelocity + ((x[k] - start[k]) / h - bodyVelocity) * keep;
      }
    }
  }

  offset(i, target = [0, 0, 0]) {
    for (let c = 0; c < 3; c++) target[c] = this.x[i * 3 + c] - this.anchor[i * 3 + c];
    return target;
  }

  energy() {
    let total = 0;
    for (let k = 0; k < this.count * 3; k++) total += (this.x[k] - this.anchor[k]) ** 2;
    return total;
  }
}
