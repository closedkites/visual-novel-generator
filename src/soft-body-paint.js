import { Vector3 } from "three";

const graphCache = new WeakMap();
const point = new Vector3();

export function vertexAtHit({ object, face, point: hitPoint }) {
  if (!face) return null;
  let closest = face.a;
  let distance = Infinity;
  for (const index of [face.a, face.b, face.c]) {
    object.getVertexPosition(index, point);
    const next = point.applyMatrix4(object.matrixWorld).distanceToSquared(hitPoint);
    if (next < distance) {
      closest = index;
      distance = next;
    }
  }
  return closest;
}

export function softPaintMeshId(mesh) {
  return (mesh.userData.formaSoftMesh ||= crypto.randomUUID());
}

function meshGraph(mesh) {
  const geometry = mesh.geometry.userData.softSource ?? mesh.geometry;
  if (graphCache.has(geometry)) return graphCache.get(geometry);
  const position = geometry.getAttribute("position");
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const quantum = Math.max(1e-9, geometry.boundingBox.getSize(point).length() * 1e-6);
  const index = geometry.index;
  const corners = index?.count ?? position.count;
  const heads = new Int32Array(position.count).fill(-1);
  const links = new Int32Array(corners * 2 + position.count * 2);
  const vertices = new Uint32Array(links.length);
  let edge = 0;
  function connect(a, b) {
    if (a === b) return;
    vertices[edge] = b;
    links[edge] = heads[a];
    heads[a] = edge++;
    vertices[edge] = a;
    links[edge] = heads[b];
    heads[b] = edge++;
  }
  for (let i = 0; i + 2 < corners; i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    connect(a, b);
    connect(b, c);
    connect(c, a);
  }
  // UV and hard-normal seams duplicate vertices that share a surface point.
  const welded = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((value) => Math.round(value / quantum)).join(",");
    const other = welded.get(key);
    if (other === undefined) welded.set(key, i);
    else connect(i, other);
  }
  const graph = { heads, links, vertices };
  graphCache.set(geometry, graph);
  return graph;
}

export function paintedWeights({ mesh, positions, count }, strokes, falloff) {
  const id = mesh.userData.formaSoftMesh;
  const picked = strokes.filter((stroke) => stroke.mesh === id && stroke.vertex < count);
  if (!picked.length) return null;
  const { heads, links, vertices } = meshGraph(mesh);
  const weights = new Float32Array(count);
  const seen = new Uint32Array(count);
  const queue = new Uint32Array(count);
  for (const [index, { vertex, radius, erase }] of picked.entries()) {
    const mark = index + 1;
    const x = positions[vertex * 3], y = positions[vertex * 3 + 1], z = positions[vertex * 3 + 2];
    const radiusSquared = radius * radius;
    const inner = radius * (1 - falloff);
    let end = 1;
    queue[0] = vertex;
    seen[vertex] = mark;
    for (let current = 0; current < end; current++) {
      const i = queue[current];
      const d = (positions[i * 3] - x) ** 2 + (positions[i * 3 + 1] - y) ** 2 + (positions[i * 3 + 2] - z) ** 2;
      if (d >= radiusSquared) continue;
      const t = !falloff || d <= inner * inner ? 1 : (radius - Math.sqrt(d)) / (radius - inner);
      const strength = t * t * (3 - 2 * t);
      weights[i] = erase ? Math.min(weights[i], 1 - strength) : Math.max(weights[i], strength);
      for (let edge = heads[i]; edge !== -1; edge = links[edge]) {
        const next = vertices[edge];
        if (seen[next] === mark) continue;
        seen[next] = mark;
        queue[end++] = next;
      }
    }
  }
  return weights;
}
