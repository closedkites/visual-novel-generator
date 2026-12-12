import assert from "node:assert/strict";
import test from "node:test";
import * as T from "three";
import {
  farthestPoints,
  neighbourEdges,
  pinWeights,
  readSoftRegion,
  SoftSolver,
} from "../src/soft-solver.js";
import { SoftBodyRig, resolveRegionBox } from "../src/soft-body.js";
import { zoneAtPoint, touchZoneRegions } from "../src/soft-body-world.js";
import { bakeSoftRegions } from "../src/asset-soft-panel.js";

const grid = (n = 4, spacing = 0.1) => {
  const points = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) points.push(i * spacing, 1 - j * spacing, 0);
  return points;
};

function solver(type = "skin", extra = {}) {
  const anchors = grid();
  const region = readSoftRegion({ type, center: [0.15, 0.85, 0], size: [0.4, 0.4, 0.1], ...extra });
  return new SoftSolver({
    anchors,
    edges: neighbourEdges(anchors, 4),
    pins: pinWeights(anchors, region),
    region,
    maxOffset: 0.2,
  });
}

const run = (s, seconds, anchors) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (anchors) s.setAnchors(anchors(t));
    s.step(1 / 60);
  }
};

test("vùng đàn hồi: đọc dữ liệu, loại bỏ vùng hỏng", () => {
  const region = readSoftRegion({ type: "hair", center: [0, 1.6, 0], size: [0.3, 0.2, 0.3], stiffness: 7 });
  assert.equal(region.type, "hair");
  assert.equal(region.stiffness, 1);
  assert.equal(region.space, "model");
  assert.equal(readSoftRegion({ type: "fur", center: [0, 0, 0], size: [1, 1, 1] }), null);
  assert.equal(readSoftRegion({ type: "skin", center: [0, 0], size: [1, 1, 1] }), null);
  assert.equal(readSoftRegion({ type: "skin", center: [0, 0, 0], size: [1, 0, 1] }), null);
});

test("lấy mẫu điểm điều khiển trải đều và nối láng giềng", () => {
  const points = grid(6);
  const chosen = farthestPoints(points, 5);
  assert.equal(new Set(chosen).size, 5);
  const edges = neighbourEdges(grid(3), 2);
  assert.ok(edges.length >= 9);
  assert.ok(edges.every(([a, b]) => a < b));
});

test("tóc và vải ghim ở mép trên, mép dưới tự do", () => {
  const weights = pinWeights(grid(), { type: "cloth" });
  assert.equal(weights[0], 6);
  assert.ok(weights[3] < 0.1);
  assert.ok(pinWeights(grid(), { type: "skin" }).every((w) => w === 1));
});

test("đứng yên thì không rung, cơ thể dừng đột ngột thì da nảy rồi tắt dần", () => {
  const s = solver("skin");
  run(s, 1);
  assert.ok(s.energy() < 1e-10);
  const base = grid();
  run(s, 0.5, (t) => base.map((v, k) => (k % 3 === 1 ? v + Math.min(t, 0.25) * 2 : v)));
  const moving = s.energy();
  assert.ok(moving > 1e-5, "particles lag behind a moving body");
  const stopped = base.map((v, k) => (k % 3 === 1 ? v + 0.5 : v));
  run(s, 2, () => stopped);
  assert.ok(s.energy() < moving * 0.05, "jiggle settles");
  assert.ok([...s.x].every(Number.isFinite));
});

test("kéo vải bằng tay rồi thả, vải bật về chỗ cũ", () => {
  const s = solver("cloth", { gravity: 0 });
  const hem = [0.15, 0.7, 0];
  assert.ok(s.startGrab(hem, 0.2));
  s.moveGrab([0.15, 0.7, 0.15]);
  run(s, 0.6);
  const pulled = s.offset(7)[2];
  assert.ok(pulled > 0.03, "hem follows the hand: " + pulled);
  assert.ok(Math.abs(s.offset(0)[2]) < pulled / 3, "top edge stays pinned");
  for (let i = 0; i < s.count; i++) {
    const o = s.offset(i);
    assert.ok(Math.hypot(...o) <= 0.2 + 1e-9, "max offset clamp");
  }
  s.endGrab();
  run(s, 3);
  assert.ok(Math.abs(s.offset(7)[2]) < 0.01);
});

test("chạm nhẹ đẩy bề mặt rồi trở về", () => {
  const s = solver("skin");
  assert.ok(s.poke([0.15, 0.85, 0], [0, 0, -2], 0.3) > 0);
  run(s, 0.05);
  assert.ok(s.energy() > 1e-6);
  run(s, 3);
  assert.ok(s.energy() < 1e-6);
});

function figure() {
  const root = new T.Group();
  const geometry = new T.BoxGeometry(0.4, 1.6, 0.3, 4, 16, 4);
  geometry.translate(0, 0.8, 0);
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial());
  root.add(mesh);
  return { root, mesh, geometry };
}

test("gắn đàn hồi vào mô hình: thêm thuộc tính đỉnh và trả lại nguyên trạng", () => {
  const { root, mesh, geometry } = figure();
  const material = mesh.material;
  const rig = new SoftBodyRig(root, [
    { id: "hair", type: "hair", space: "bounds", center: [0.5, 0.92, 0.5], size: [1, 0.16, 1] },
    { id: "skirt", type: "cloth", center: [0, 0.7, 0], size: [0.5, 0.3, 0.4] },
  ]);
  assert.ok(rig.active);
  assert.equal(rig.groups.length, 2);
  assert.notEqual(mesh.geometry, geometry);
  assert.equal(mesh.geometry.getAttribute("position"), geometry.getAttribute("position"));
  const weights = mesh.geometry.getAttribute("softWeight");
  let bound = 0;
  for (let i = 0; i < weights.count; i++) if (weights.getX(i) > 0) bound++;
  assert.ok(bound > 0 && bound < weights.count, "only vertices inside regions move");
  assert.notEqual(mesh.material, material);
  root.position.x = 0.02;
  root.updateMatrixWorld(true);
  rig.step(1 / 60);
  root.position.x = 0.2;
  root.updateMatrixWorld(true);
  rig.step(1 / 60);
  assert.ok(rig.groups.some(({ solver }) => solver.energy() > 0));
  assert.ok(rig.poke([0, 1.5, 0.15], [0, 0, -1]) > 0);
  assert.ok(rig.grab([0, 0.7, 0.15]));
  rig.release();
  rig.dispose();
  assert.equal(mesh.geometry, geometry);
  assert.equal(mesh.material, material);
});

test("vùng theo khung bao và vùng chạm của mẫu", () => {
  const bounds = new T.Box3(new T.Vector3(-0.2, 0, -0.1), new T.Vector3(0.2, 2, 0.1));
  const box = resolveRegionBox({ space: "bounds", center: [0.5, 0.9, 0.5], size: [1, 0.1, 1] }, bounds);
  assert.deepEqual(box.center.map((n) => +n.toFixed(3)), [0, 1.8, 0]);
  const zones = [
    { id: "body", center: [0.5, 0.5, 0.5], size: [1, 1, 1] },
    { id: "hair", center: [0.5, 0.9, 0.5], size: [1, 0.2, 1] },
    { id: "skirt", regionId: "r1" },
  ];
  const regions = [{ id: "r1", space: "model", center: [0, 0.6, 0], size: [0.3, 0.1, 0.3] }];
  assert.equal(zoneAtPoint(zones, new T.Vector3(0, 1.85, 0), bounds, regions).id, "hair");
  assert.equal(zoneAtPoint(zones, new T.Vector3(0, 0.6, 0), bounds, regions).id, "skirt");
  assert.equal(zoneAtPoint(zones, new T.Vector3(0, 1.2, 0), bounds, regions).id, "body");
  assert.equal(zoneAtPoint(zones, new T.Vector3(3, 1.2, 0), bounds, regions), null);
  const scene = { interaction: { type: "touch", actorId: "a", zones: [{ id: "z", label: "Tóc", soft: "hair", center: [0.5, 0.9, 0.5], size: [1, 0.2, 1] }, { id: "y", label: "Vai", center: [0, 0, 0], size: [1, 1, 1] }] } };
  assert.deepEqual(touchZoneRegions(scene, "a").map(({ type, space }) => [type, space]), [["hair", "bounds"]]);
  assert.deepEqual(touchZoneRegions(scene, "b"), []);
});

test("lưu asset: vùng đàn hồi đi theo phép co giãn của mô hình", () => {
  const matrix = new T.Matrix4().compose(new T.Vector3(0, -1, 0), new T.Quaternion(), new T.Vector3(0.01, 0.01, 0.01));
  const [region] = bakeSoftRegions([{ id: "r", type: "skin", center: [0, 150, 0], size: [20, 10, 20] }], matrix);
  assert.deepEqual(region.center, [0, 0.5, 0]);
  assert.deepEqual(region.size, [0.2, 0.1, 0.2]);
  assert.equal(region.space, "model");
});

test("cọ đàn hồi xuyên đường nối UV nhưng không tô lớp vải rời phía dưới", () => {
  const root = new T.Group();
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute([
    0, 0, 0, 0.1, 0, 0, 0, 0.1, 0,
    0.1, 0, 0, 0.1, 0.1, 0, 0, 0.1, 0,
    0, 0, 0.01, 0.1, 0, 0.01, 0, 0.1, 0.01,
  ], 3));
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial());
  mesh.userData.formaSoftMesh = "fabric";
  root.add(mesh);
  const region = {
    id: "hem", type: "cloth", center: [0, 0, 0], size: [1, 1, 1],
    strokes: [{ mesh: "fabric", vertex: 0, radius: 0.2 }, { mesh: "fabric", vertex: 4, radius: 0.032, erase: true }],
  };
  const rig = new SoftBodyRig(root, [region]);
  assert.ok(rig.active);
  rig.showSelection("hem", 0xffffff);
  const mask = mesh.geometry.getAttribute("softMask");
  assert.deepEqual([...mask.array], [1, 1, 1, 1, 0, 1, 0, 0, 0]);
  const weights = mesh.geometry.getAttribute("softWeight");
  assert.ok(weights.getX(3) > 0);
  assert.equal(weights.getX(4), 0);
  assert.equal(weights.getX(6), 0);
  const paintedHit = { object: mesh, face: { a: 0, b: 1, c: 2 }, barycoord: new T.Vector3(0.2, 0.4, 0.4) };
  const otherHit = { ...paintedHit, face: { a: 6, b: 7, c: 8 } };
  assert.equal(rig.coversHit("hem", paintedHit), true);
  assert.equal(rig.coversHit("hem", otherHit), false);
  rig.dispose();

  const [baked] = bakeSoftRegions([region], new T.Matrix4().makeScale(2, 2, 2));
  root.scale.setScalar(2);
  const transformed = new T.Group();
  transformed.add(root);
  const reloaded = new SoftBodyRig(transformed, [baked]);
  reloaded.showSelection("hem", 0xffffff);
  assert.deepEqual([...mesh.geometry.getAttribute("softMask").array], [...mask.array]);
  reloaded.dispose();
});
