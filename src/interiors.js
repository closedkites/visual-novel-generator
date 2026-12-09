import * as T from "three";
import { interiorModel } from "./interior-kit.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Each scene references editable furniture instances. Geometry and materials are
// shared across repeated pieces and library previews.
const styles = [
  {
    id: "linen",
    name: "Mộc Nhật",
    wall: 0xe0d4bd,
    panel: 0xc6ac84,
    wood: 0xbf9367,
    edge: 0x755843,
    fabric: 0x87a18b,
    soft: 0xe7dcc5,
    accent: 0xb46d51,
    metal: 0x595d52,
    tile: 0xe0d7c8,
    leaf: 0x567963,
  },
  {
    id: "loft",
    name: "Loft đương đại",
    wall: 0xc5c9cb,
    panel: 0x72868a,
    wood: 0x946f55,
    edge: 0x3d4950,
    fabric: 0x537e84,
    soft: 0xc8cdd0,
    accent: 0xcf7749,
    metal: 0x37414a,
    tile: 0xb0b9ba,
    leaf: 0x527c6b,
  },
  {
    id: "deco",
    name: "Art déco",
    wall: 0xc4b9a8,
    panel: 0x456b69,
    wood: 0x805744,
    edge: 0x4c3d36,
    fabric: 0x397974,
    soft: 0xdcc6a4,
    accent: 0xb77563,
    metal: 0xb79155,
    tile: 0xd0c6b2,
    leaf: 0x436b53,
  },
];

const sets = [
  [
    "bedroom",
    "Phòng ngủ trong nhà",
    ["Giường thấp bên cửa sổ", "Gác ngủ thành thị", "Phòng ngủ ngọc bích"],
  ],
  [
    "hotel",
    "Phòng ngủ khách sạn",
    ["Suite vườn yên tĩnh", "Phòng đôi thành phố", "Suite đồng cổ"],
  ],
  [
    "living",
    "Phòng khách",
    ["Sofa vải và bàn trà", "Phòng khách góc phố", "Salon xanh cổ điển"],
  ],
  [
    "bath",
    "Phòng tắm",
    ["Bồn ngâm gỗ sáng", "Phòng tắm bê tông", "Bồn tắm chân đồng"],
  ],
  [
    "office",
    "Phòng làm việc",
    ["Bàn viết cạnh cửa sổ", "Studio thiết kế", "Thư phòng Art déco"],
  ],
  [
    "dining",
    "Phòng ăn",
    ["Bàn ăn gia đình", "Bàn dài xưởng gác", "Bàn tròn phòng tiệc"],
  ],
];
export const roomCatalog = sets.flatMap(([type, category, titles]) =>
  styles.map((s, i) => ({
    id: type + "-" + s.id,
    name: titles[i],
    category,
    style: s.name,
    type,
    variant: i,
  })),
);

const names = {
  floor: "Sàn gỗ",
  stonefloor: "Sàn lát đá",
  wall: "Vách phòng",
  window: "Khung cửa sổ",
  art: "Tranh hình học",
  rug: "Thảm dệt",
  plant: "Cây chậu",
  bed: "Giường đôi",
  side: "Tủ đầu giường",
  lamp: "Đèn để bàn",
  talllamp: "Đèn đứng",
  bench: "Ghế băng",
  sofa: "Sofa",
  chair: "Ghế tựa",
  coffee: "Bàn trà",
  shelf: "Kệ sách",
  desk: "Bàn làm việc",
  monitor: "Màn hình",
  dining: "Bàn ăn",
  bowl: "Bát gốm",
  tub: "Bồn tắm",
  vanity: "Tủ lavabo",
  mirror: "Gương",
  towel: "Giá khăn",
  cabinet: "Tủ trang trí",
  books: "Chồng sách",
  luggage: "Vali",
  screen: "Bình phong",
};
const kind = (piece, style) => "room/" + piece + "/" + style;
export const roomKinds = new Set(
  Object.keys(names).flatMap((piece) => styles.map((s) => kind(piece, s.id))),
);
const materials = new Map(),
  surfaces = new Map();
const boxShape = new T.BoxGeometry(1, 1, 1);
const ellipsoid = new T.SphereGeometry(1, 16, 10);
function material(c) {
  if (!materials.has(c))
    materials.set(
      c,
      new T.MeshStandardMaterial({
        color: c,
        roughness: 0.71,
        metalness: 0.04,
      }),
    );
  return materials.get(c);
}
function cached(key, fn) {
  if (!surfaces.has(key)) surfaces.set(key, fn());
  return surfaces.get(key);
}
function piece(parent, geom, color, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new T.Mesh(geom, material(color));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function box(g, c, x, y, z, w, h, d) {
  return piece(g, boxShape, c, x, y, z, w, h, d);
}
function round(g, c, x, y, z, w, h, d, r = 0.055) {
  let geom = cached(
    "box:" + [w, h, d, r],
    () => new RoundedBoxGeometry(w, h, d, 2, r),
  );
  return piece(g, geom, c, x, y, z);
}
function ball(g, c, x, y, z, w, h, d) {
  return piece(g, ellipsoid, c, x, y, z, w, h, d);
}
function tube(g, c, x, y, z, top, bottom, h, segments = 20) {
  let geom = cached(
    "cyl:" + [top, bottom, h, segments],
    () => new T.CylinderGeometry(top, bottom, h, segments),
  );
  return piece(g, geom, c, x, y, z);
}
function legs(g, c, w, h, d, t = 0.065) {
  for (const x of [-w / 2, w / 2])
    for (const z of [-d / 2, d / 2]) box(g, c, x, h / 2, z, t, h, t);
}
function arch(g, c, x, y, z, r, h) {
  const geo = cached("arch:" + [r, h], () => {
    const shape = new T.Shape();
    shape.moveTo(-r, 0);
    shape.lineTo(r, 0);
    shape.lineTo(r, h);
    shape.absarc(0, h, r, 0, Math.PI, false);
    shape.lineTo(-r, 0);
    return new T.ExtrudeGeometry(shape, {
      depth: 0.03,
      bevelEnabled: false,
      curveSegments: 15,
    });
  });
  return piece(g, geo, c, x, y, z);
}
function floor(g, p, stone) {
  box(g, p.edge, 0, -0.095, 0, 7.32, 0.19, 5.92);
  box(g, stone ? p.tile : p.wood, 0, 0.004, 0, 7.2, 0.027, 5.8);
  if (stone) {
    for (let i = -3; i <= 3; i++) box(g, p.edge, i, 0.02, 0, 0.014, 0.008, 5.8);
    for (let i = -2; i <= 2; i++) box(g, p.edge, 0, 0.02, i, 7.2, 0.008, 0.014);
    if (p.id === "deco")
      for (let x = -3; x <= 3; x++)
        for (let z = -2; z <= 2; z++) {
          let gem = box(g, p.metal, x, 0.028, z, 0.095, 0.009, 0.095);
          gem.rotation.y = Math.PI / 4;
        }
  } else {
    for (let i = -5; i <= 5; i++) {
      const z = i * 0.5;
      box(g, p.edge, 0, 0.021, z, 7.18, 0.006, 0.009);
      for (let j = -1; j <= 1; j++)
        box(
          g,
          p.edge,
          j * 2.3 + (i % 2) * 0.52,
          0.021,
          z + 0.23,
          0.009,
          0.006,
          0.44,
        );
    }
  }
}
function wall(g, p) {
  box(g, p.wall, 0, 1.48, 0, 7.25, 2.96, 0.135);
  box(g, p.edge, 0, 0.09, 0.079, 7.25, 0.18, 0.065);
  box(g, p.panel, 0, 0.56, 0.073, 7.23, 0.79, 0.035);
  box(g, p.wood, 0, 0.99, 0.098, 7.24, 0.055, 0.062);
  if (p.id === "linen")
    for (let i = -15; i <= 15; i++)
      box(g, p.wood, i * 0.226, 0.56, 0.102, 0.023, 0.72, 0.025);
  if (p.id === "loft")
    for (let i = -3; i <= 3; i++)
      box(g, p.metal, i, 1.5, 0.082, 0.024, 2.88, 0.036);
  if (p.id === "deco")
    for (let i = -3; i <= 3; i++) {
      box(g, p.metal, i - 0.39, 0.54, 0.102, 0.016, 0.62, 0.015);
      box(g, p.metal, i + 0.39, 0.54, 0.102, 0.016, 0.62, 0.015);
      box(g, p.metal, i, 0.83, 0.102, 0.78, 0.016, 0.015);
      box(g, p.metal, i, 0.25, 0.102, 0.78, 0.016, 0.015);
    }
}
function windowPiece(g, p) {
  const frame = p.id === "loft" ? p.metal : p.wood;
  box(g, frame, 0, 0.65, 0, 2.0, 1.38, 0.11);
  box(g, 0xb8d9d6, 0, 0.65, 0.066, 1.84, 1.21, 0.023);
  box(g, 0xc8e0db, 0, 0.99, 0.083, 1.81, 0.49, 0.012);
  for (let x of [-0.31, 0.31])
    box(g, frame, x, 0.65, 0.095, 0.042, 1.24, 0.043);
  box(g, frame, 0, 0.69, 0.095, 1.86, 0.04, 0.043);
  box(g, p.soft, 0, -0.035, 0.1, 2.14, 0.075, 0.25);
}
function art(g, p) {
  box(g, p.metal, 0, 0.49, 0, 0.91, 1.12, 0.06);
  box(g, p.soft, 0, 0.49, 0.038, 0.83, 1.04, 0.02);
  arch(g, p.fabric, -0.045, 0.12, 0.052, 0.27, 0.32);
  let sun = tube(g, p.accent, 0.18, 0.74, 0.077, 0.137, 0.137, 0.016);
  sun.rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++)
    box(g, p.wood, -0.04, 0.19 + i * 0.067, 0.09, 0.57, 0.016, 0.013);
}
function rug(g, p) {
  round(g, p.fabric, 0, 0.036, 0, 3.18, 0.034, 2.13, 0.015);
  for (let s of [-1, 1]) {
    box(g, p.soft, s * 1.49, 0.055, 0, 0.021, 0.007, 1.99);
    box(g, p.soft, 0, 0.055, s * 0.958, 3.0, 0.007, 0.018);
  }
  for (let i = -5; i <= 5; i++)
    for (let s of [-1, 1])
      box(g, p.soft, s * 1.59, 0.04, i * 0.17, 0.09, 0.018, 0.035);
  if (p.id === "deco")
    for (let i of [-1, 0, 1]) {
      let tile = box(g, p.metal, i * 0.65, 0.057, 0, 0.21, 0.006, 0.21);
      tile.rotation.y = Math.PI / 4;
    }
}
function plant(g, p) {
  tube(g, p.accent, 0, 0.228, 0, 0.24, 0.16, 0.45);
  tube(g, p.edge, 0, 0.446, 0, 0.207, 0.205, 0.02);
  tube(g, p.edge, 0, 0.78, 0, 0.022, 0.027, 0.66);
  for (let i = 0; i < 9; i++) {
    let a = i * 2.399,
      y = 0.58 + i * 0.083;
    let l = ball(
      g,
      i % 3 ? p.leaf : p.fabric,
      0.145 * Math.cos(a),
      y,
      0.145 * Math.sin(a),
      0.093,
      0.245,
      0.06,
    );
    l.rotation.z = -Math.cos(a) * 0.7;
    l.rotation.x = Math.sin(a) * 0.7;
    l.rotation.y = a;
  }
}
function bed(g, p) {
  let low = p.id === "linen",
    h = low ? 0.24 : 0.39;
  legs(g, p.edge, 1.77, h, 2.12, 0.12);
  round(g, p.wood, 0, h, 0, 2.02, 0.19, 2.35);
  round(g, p.soft, 0, h + 0.19, 0, 1.91, 0.27, 2.25, 0.095);
  round(g, p.fabric, 0, h + 0.32, 0.31, 1.93, 0.13, 1.56, 0.055);
  round(g, p.accent, 0, h + 0.399, 0.76, 1.95, 0.044, 0.38, 0.016);
  for (let x of [-0.47, 0.47])
    round(g, 0xf1e6ce, x, h + 0.39, -0.76, 0.82, 0.15, 0.42, 0.07);
  if (p.id === "deco") {
    arch(g, p.metal, 0, h - 0.03, -1.21, 1.03, 0.18);
    arch(g, p.fabric, 0, h, -1.174, 0.97, 0.16);
  } else {
    round(g, p.wood, 0, h + 0.38, -1.17, 2.07, 0.89, 0.11);
    for (let x = -4; x <= 4; x++)
      box(g, p.edge, x * 0.204, h + 0.48, -1.102, 0.018, 0.53, 0.017);
  }
}
function side(g, p) {
  legs(g, p.metal, 0.48, 0.15, 0.42, 0.05);
  round(g, p.wood, 0, 0.35, 0, 0.64, 0.43, 0.57, 0.033);
  box(g, p.edge, 0, 0.35, 0.292, 0.54, 0.012, 0.012);
  box(g, p.metal, 0, 0.429, 0.307, 0.13, 0.021, 0.033);
}
function lamp(g, p, tall) {
  const h = tall ? 1.4 : 0.37;
  tube(g, p.metal, 0, 0.036, 0, tall ? 0.23 : 0.125, tall ? 0.24 : 0.15, 0.073);
  tube(g, p.metal, 0, h / 2 + 0.07, 0, 0.021, 0.028, h);
  let shade = tall ? 0.33 : 0.2;
  tube(
    g,
    p.soft,
    0,
    h + 0.14,
    0,
    shade * (p.id === "deco" ? 0.67 : 0.81),
    shade,
    tall ? 0.4 : 0.25,
    24,
  );
  tube(
    g,
    p.metal,
    0,
    h + 0.145 - (tall ? 0.2 : 0.125),
    0,
    shade,
    shade,
    0.018,
    24,
  );
}
function seat(g, p, sofa) {
  let w = sofa ? 2.15 : 0.69,
    h = sofa ? 0.32 : 0.44;
  legs(g, p.edge, w - 0.22, h, 0.53, 0.07);
  round(g, p.wood, 0, h, 0, w, 0.12, 0.79);
  const n = sofa ? 3 : 1,
    cw = (w - 0.1) / n;
  for (let i = 0; i < n; i++)
    round(
      g,
      p.fabric,
      (i - (n - 1) / 2) * cw,
      h + 0.125,
      0.037,
      cw - 0.014,
      0.19,
      0.68,
      0.07,
    );
  let back = round(
    g,
    p.fabric,
    0,
    h + 0.42,
    -0.31,
    w - 0.035,
    0.61,
    0.19,
    0.075,
  );
  back.rotation.x = -0.095;
  if (sofa) {
    for (let x of [-1, 1]) {
      round(g, p.fabric, x * (w / 2 - 0.064), h + 0.26, 0.01, 0.17, 0.3, 0.79);
      let pillow = round(
        g,
        x > 0 ? p.soft : p.accent,
        x * (w / 2 - 0.3),
        h + 0.4,
        -0.063,
        0.35,
        0.34,
        0.14,
      );
      pillow.rotation.z = x * 0.18;
    }
  }
}
function bench(g, p) {
  legs(g, p.metal, 1.52, 0.34, 0.39, 0.055);
  round(g, p.wood, 0, 0.35, 0, 1.76, 0.09, 0.55);
  round(g, p.fabric, 0, 0.45, 0, 1.7, 0.16, 0.54);
}
function table(g, p, which) {
  const coffee = which === "coffee",
    dining = which === "dining";
  let w = coffee ? 1.33 : dining ? 2.12 : 1.73,
    d = coffee ? 0.72 : dining ? 1.05 : 0.83,
    h = coffee ? 0.38 : 0.76;
  if (p.id === "deco" && (coffee || dining)) {
    let r = coffee ? 0.52 : 0.95;
    tube(g, p.wood, 0, h, 0, r, r, 0.1, 40);
    tube(g, p.metal, 0, h * 0.49, 0, r * 0.27, r * 0.34, h * 0.89);
    tube(g, p.edge, 0, 0.062, 0, r * 0.55, r * 0.58, 0.12);
  } else {
    round(g, p.wood, 0, h, 0, w, 0.108, d, 0.044);
    legs(
      g,
      p.id === "loft" ? p.metal : p.edge,
      w - 0.26,
      h - 0.04,
      d - 0.2,
      0.07,
    );
    if (p.id === "loft")
      for (let x of [-1, 1])
        box(g, p.metal, (x * (w - 0.26)) / 2, 0.04, 0, 0.07, 0.07, d - 0.13);
  }
}
function cabinet(g, p, shelf) {
  let w = shelf ? 1.33 : 1.6,
    h = shelf ? 1.85 : 0.76,
    d = shelf ? 0.43 : 0.58;
  legs(g, p.metal, w - 0.2, 0.14, d - 0.18, 0.062);
  box(g, p.edge, 0, h / 2 + 0.13, -d * 0.49, w, h, 0.045);
  for (let x of [-1, 1])
    box(g, p.wood, (x * (w - 0.07)) / 2, h / 2 + 0.13, 0, 0.07, h, d);
  for (let i = 0; i <= (shelf ? 3 : 1); i++)
    box(
      g,
      p.wood,
      0,
      0.145 + (i * (h - 0.04)) / (shelf ? 3 : 1),
      0,
      w,
      0.067,
      d,
    );
  if (shelf) {
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 5; i++) {
        let colors = [p.fabric, p.soft, p.accent, p.wood];
        let bh = 0.26 + ((i + row) % 3) * 0.065;
        box(
          g,
          colors[(i + row) % 4],
          -0.48 + i * 0.11 + (row % 2) * 0.33,
          0.18 + (row * (h - 0.04)) / 3 + bh / 2,
          0.02,
          0.085,
          bh,
          0.26,
        );
      }
  } else
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.5;
      box(g, p.panel, x, 0.5, d * 0.52, 0.48, 0.64, 0.04);
      box(g, p.metal, x + 0.12, 0.53, d * 0.58, 0.035, 0.084, 0.045);
    }
}
function monitor(g, p) {
  box(g, p.metal, 0, 0.025, 0, 0.39, 0.05, 0.24);
  box(g, p.metal, 0, 0.16, -0.045, 0.06, 0.275, 0.055);
  round(g, p.edge, 0, 0.43, -0.04, 0.93, 0.54, 0.069, 0.028);
  box(g, 0x67888a, 0, 0.44, 0.002, 0.85, 0.45, 0.014);
  box(g, p.fabric, -0.21, 0.38, 0.013, 0.31, 0.15, 0.008);
  for (let i = 0; i < 3; i++)
    box(g, p.soft, 0.19, 0.39 + i * 0.05, 0.013, 0.27, 0.014, 0.008);
  round(g, p.metal, 0, 0.025, 0.26, 0.66, 0.043, 0.18, 0.018);
}
function tub(g, p) {
  const shell = cached(
    "tub",
    () =>
      new T.LatheGeometry(
        [
          [0.01, 0.11],
          [0.58, 0.11],
          [0.84, 0.17],
          [0.98, 0.56],
          [1, 0.71],
          [0.98, 0.75],
          [0.91, 0.75],
          [0.88, 0.69],
          [0.71, 0.32],
          [0.56, 0.26],
          [0.01, 0.26],
        ].map(([x, y]) => new T.Vector2(x, y)),
        44,
      ),
  );
  for (let x of [-0.65, 0.65])
    for (let z of [-0.28, 0.28])
      tube(
        g,
        p.id === "deco" ? p.metal : p.edge,
        x,
        0.09,
        z,
        0.085,
        0.072,
        0.18,
      );
  piece(g, shell, p.id === "linen" ? p.wood : 0xe8e5dc, 0, 0, 0, 1.24, 1, 0.66);
  let water = tube(g, 0x85b8b7, 0, 0.59, 0, 1, 1, 0.012, 44);
  water.scale.set(1.037, 1, 0.536);
  tube(g, p.metal, -1.15, 0.5, -0.48, 0.032, 0.036, 1);
  box(g, p.metal, -1.03, 0.99, -0.48, 0.26, 0.058, 0.065);
  tube(g, p.metal, -0.914, 0.95, -0.48, 0.033, 0.03, 0.1);
}
function vanity(g, p) {
  cabinet(g, p, false);
  box(g, p.tile, 0, 0.936, 0, 1.71, 0.1, 0.66);
  const bowl = cached(
    "sink",
    () =>
      new T.LatheGeometry(
        [
          [0.01, 0.02],
          [0.23, 0.02],
          [0.34, 0.17],
          [0.32, 0.19],
          [0.29, 0.16],
          [0.2, 0.055],
          [0.01, 0.055],
        ].map(([x, y]) => new T.Vector2(x, y)),
        28,
      ),
  );
  piece(g, bowl, 0xf3eade, 0, 0.991, 0.04, 1.35, 1, 0.85);
  tube(g, p.metal, 0, 1.14, -0.234, 0.026, 0.03, 0.3);
  box(g, p.metal, 0, 1.28, -0.17, 0.05, 0.04, 0.15);
}
function mirror(g, p) {
  let ring = tube(g, p.metal, 0, 0.5, 0, 0.49, 0.49, 0.065, 40);
  ring.rotation.x = Math.PI / 2;
  let face = tube(g, 0xb4cdd0, 0, 0.5, 0.038, 0.45, 0.45, 0.018, 40);
  face.rotation.x = Math.PI / 2;
}
function towel(g, p) {
  for (let x of [-0.38, 0.38]) {
    box(g, p.metal, x, 0.65, 0, 0.043, 1.3, 0.043);
    box(g, p.edge, x, 0.031, 0, 0.17, 0.06, 0.42);
  }
  box(g, p.metal, 0, 1.27, 0, 0.8, 0.05, 0.053);
  round(g, p.soft, 0, 1.0, 0.037, 0.52, 0.56, 0.053, 0.021);
  box(g, p.fabric, 0, 0.78, 0.069, 0.52, 0.035, 0.013);
}
function books(g, p) {
  for (let i = 0; i < 3; i++) {
    let a = box(
      g,
      [p.accent, p.fabric, p.soft][i],
      0,
      0.041 + i * 0.076,
      0,
      0.36 - i * 0.025,
      0.072,
      0.24,
    );
    a.rotation.y = i * 0.08 - 0.08;
  }
}
function luggage(g, p) {
  round(g, p.edge, 0, 0.37, 0, 0.56, 0.73, 0.28);
  for (let x of [-0.12, 0, 0.12])
    round(g, p.panel, x, 0.37, 0.15, 0.025, 0.56, 0.025, 0.01);
  box(g, p.metal, 0, 0.77, 0, 0.19, 0.049, 0.044);
}
function screen(g, p) {
  for (let i = -1; i <= 1; i++) {
    let leaf = new T.Group();
    g.add(leaf);
    leaf.position.x = i * 0.5;
    leaf.rotation.y = i * 0.23;
    box(leaf, p.wood, 0, 0.9, 0, 0.55, 1.8, 0.055);
    box(leaf, p.soft, 0, 0.93, 0.035, 0.47, 1.6, 0.018);
    for (let j = 1; j < 4; j++)
      box(leaf, p.wood, 0, 0.14 + j * 0.37, 0.048, 0.48, 0.018, 0.02);
  }
}

const builders = {
  floor: (g, p) => floor(g, p, false),
  stonefloor: (g, p) => floor(g, p, true),
  wall,
  window: windowPiece,
  art,
  rug,
  plant,
  bed,
  side,
  lamp: (g, p) => lamp(g, p, false),
  talllamp: (g, p) => lamp(g, p, true),
  bench,
  sofa: (g, p) => seat(g, p, true),
  chair: (g, p) => seat(g, p, false),
  coffee: (g, p) => table(g, p, "coffee"),
  desk: (g, p) => table(g, p, "desk"),
  dining: (g, p) => table(g, p, "dining"),
  shelf: (g, p) => cabinet(g, p, true),
  cabinet: (g, p) => cabinet(g, p, false),
  monitor,
  tub,
  vanity,
  mirror,
  towel,
  bowl: (g, p) => {
    tube(g, p.accent, 0, 0.083, 0, 0.23, 0.12, 0.16);
    tube(g, p.edge, 0, 0.167, 0, 0.19, 0.18, 0.01);
    for (let i = 0; i < 3; i++)
      ball(
        g,
        i === 1 ? p.fabric : p.accent,
        Math.cos(i * 2.1) * 0.083,
        0.19,
        Math.sin(i * 2.1) * 0.083,
        0.08,
        0.075,
        0.08,
      );
  },
  books,
  luggage,
  screen,
};
export function buildFurniture(kindId) {
  const [, name, style] = kindId.split("/");
  if (!roomKinds.has(kindId)) throw new Error("Không tìm thấy mẫu nội thất.");
  const root = new T.Group();
  root.name = names[name];
  builders[name](
    root,
    styles.find((s) => s.id === style),
  );
  return root;
}

// Positions in metres. A companion can use the same origin/yaw as its table or
// bed so adjacent accents carry the layout's rotation without sharing an object.
function offset(origin, yaw, x, z) {
  const a = (yaw * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return [origin[0] + x * c + z * s, origin[1] - x * s + z * c];
}
function furnish(type, v, put) {
  function around(origin, yaw) {
    return (part, x, z, angle = 0, y = 0.025, scale = [1, 1, 1], label) => {
      const [px, pz] = offset(origin, yaw, x, z);
      return put(part, px, pz, yaw + angle, y, scale, label);
    };
  }
  function nightstand(x, z, yaw = 0) {
    put("side", x, z, yaw);
    put("lamp", x, z, yaw, 0.59);
  }
  if (type === "bedroom" || type === "hotel") {
    const hotel = type === "hotel";
    if (hotel && v === 1) {
      put("bed", -1.49, -0.86, 0, 0.025, [0.73, 1, 1], "Giường đơn A");
      put("bed", 0.63, -0.86, 0, 0.025, [0.73, 1, 1], "Giường đơn B");
      nightstand(-0.43, -1.6);
      put("rug", -0.38, 0.79, 0, 0.025, [1.1, 1, 0.66]);
      put("bench", -0.4, 1.24, 0, 0.025, [0.81, 1, 0.88]);
      put("luggage", 2.2, 1.62, -22);
      put("cabinet", 2.17, -2.43);
    } else {
      // The loft home has a transverse bed. Hotel suites reserve a lounge area.
      const origin = v === 1 ? [-1.7, -0.61] : [v === 0 ? -0.98 : 0.19, -0.91];
      const yaw = v === 1 ? 90 : 0,
        a = around(origin, yaw);
      a("rug", 0, 0.33, 0, 0.025, [0.96, 1, 1.27]);
      a("bed", 0, 0, 0, 0.095);
      for (const side of [-1, 1]) {
        const [x, z] = offset(origin, yaw, side * 1.35, -0.72);
        nightstand(x, z, yaw);
      }
      if (hotel) {
        a("bench", 0, 1.52, 0, 0.097);
        put("chair", 2.15, 0.62, -43);
        put("coffee", 2.24, 1.48, 0, 0.025, [0.66, 1, 0.7]);
        put("luggage", -2.53, 1.62, 12);
      } else if (v === 1) {
        put("desk", 1.68, -1.96, -9);
        put("books", 1.92, -1.99, -7, 0.845);
        put("chair", 1.46, -1.0, 172);
      } else {
        put("cabinet", v === 0 ? 1.85 : -2.52, -2.36);
        put("books", v === 0 ? 1.63 : -2.68, -2.33, 12, 0.97);
        put("bench", origin[0], 1.13, 0, 0.025, [0.83, 1, 0.9]);
      }
    }
    put("plant", v === 2 ? 2.69 : -2.9, v === 1 ? 0.84 : 0.56);
    if (hotel) put("talllamp", 2.78, -1.03);
  }
  if (type === "living") {
    const origin = [
        [-0.9, -0.93],
        [-1.81, -0.35],
        [0.58, -1.28],
      ][v],
      yaw = [0, 75, -14][v],
      a = around(origin, yaw);
    a("rug", 0, 0.73, 0, 0.025, [1.06, 1, 1.09]);
    a("sofa", 0, 0, 0, 0.095);
    a("coffee", 0, 0.94, 0, 0.095);
    a("books", 0.06, 0.94, 8, 0.532, [0.79, 0.85, 0.79]);
    a("chair", v === 2 ? -1.62 : 1.61, 1.22, v === 2 ? 122 : -119, 0.025);
    if (v === 0) {
      put("shelf", 2.42, -2.45);
      put("talllamp", -2.46, -1.03);
      put("plant", 2.52, 0.87);
    }
    if (v === 1) {
      put("cabinet", 1.53, -2.41);
      put("plant", 2.65, -2.21);
      put("talllamp", -0.28, -1.92);
    }
    if (v === 2) {
      put("cabinet", -2.27, -2.42);
      put("lamp", -2.73, -2.4, 0, 0.97);
      put("plant", 2.77, -1.91);
    }
  }
  if (type === "bath") {
    const tubPos = [
        [-1.45, -0.63],
        [0.56, -1.46],
        [-0.74, 0.16],
      ][v],
      yaw = [90, 0, -18][v];
    put("tub", ...tubPos, yaw);
    put(
      "rug",
      v === 1 ? 0.51 : 0.26,
      v === 1 ? 0.02 : 1.38,
      yaw === 90 ? 0 : yaw,
      0.025,
      [0.61, 1, 0.39],
    );
    if (v === 1) {
      put("vanity", -2.91, 0.08, 90);
      put("mirror", -3.48, 0.08, 90, 1.34);
      put("screen", -1.68, -2.4, 0);
      put("towel", 1.84, -1.02, 7);
      put("plant", -2.72, -2.22);
    } else {
      const x = v === 0 ? 1.24 : 1.73;
      put("vanity", x, -2.38);
      put("mirror", x, -2.785, 0, 1.34);
      put("towel", v === 0 ? 0.24 : -2.59, v === 0 ? -0.82 : -1.09, 18);
      put("plant", v === 0 ? -2.7 : 2.79, v === 0 ? 1.89 : -1.37);
      put("bench", v === 0 ? 2.34 : 2.53, 0.78, 90, 0.025, [0.69, 1, 0.83]);
    }
  }
  if (type === "office") {
    const origin = [
        [-0.81, -1.66],
        [-0.38, 0.0],
        [0.48, -0.55],
      ][v],
      yaw = [0, -24, 17][v],
      a = around(origin, yaw);
    a("rug", 0, 0.31, 0, 0.025, [0.9, 1, 0.88]);
    a("desk", 0, 0, 0, 0.095, [v === 1 ? 1.24 : 1, 1, 1]);
    a("monitor", -0.14, -0.06, 0, 0.91);
    a("books", 0.55, 0.06, 14, 0.91);
    a("chair", 0, 0.84, 180, 0.095);
    if (v === 0) {
      put("shelf", 2.03, -2.39);
      put("plant", -2.74, -1.81);
      put("talllamp", 2.52, 0.79);
    }
    if (v === 1) {
      put("shelf", -2.52, -2.43);
      put("cabinet", 1.46, -2.4);
      put("plant", 2.74, -1.52);
      put("chair", 1.79, 0.96, -101);
    }
    if (v === 2) {
      put("shelf", -2.5, -2.43);
      put("shelf", -1.01, -2.43);
      put("lamp", 0.99, -0.85, 0, 0.91);
      put("plant", 2.69, -1.86);
      put("chair", -2.1, 1.18, 129);
    }
  }
  if (type === "dining") {
    const origin = [
        [-0.61, -0.12],
        [-0.24, -0.15],
        [0.49, -0.13],
      ][v],
      yaw = [0, 32, -17][v],
      a = around(origin, yaw);
    a("rug", 0, 0, 0, 0.025, [v === 2 ? 0.99 : 1.13, 1, 1.22]);
    a("dining", 0, 0, 0, 0.095, [v === 1 ? 1.17 : 1, 1, 1]);
    a("bowl", 0, 0, 0, 0.91);
    if (v === 2) {
      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2 + Math.PI / 4;
        a(
          "chair",
          Math.sin(angle) * 1.18,
          Math.cos(angle) * 1.18,
          180 + i * 90 + 45,
          0.095,
        );
      }
    } else {
      for (let x of [-0.54, 0.54])
        for (let z of [-0.95, 0.95]) a("chair", x, z, z > 0 ? 180 : 0, 0.095);
      if (v === 1) {
        a("chair", -1.63, 0, 90, 0.025);
        a("chair", 1.63, 0, -90, 0.025);
      }
    }
    put("cabinet", v === 1 ? -2.11 : 1.44, -2.43);
    put("lamp", v === 1 ? -2.59 : 1.93, -2.43, 0, 0.97);
    put("plant", v === 2 ? -2.7 : 2.67, v === 2 ? -1.61 : -1.91);
    if (v === 0) put("screen", -2.88, -1.75, 90);
  }
}

export function createRoom(id, project, stage, instance) {
  const template = roomCatalog.find((r) => r.id === id);
  if (!template) throw new Error("Mẫu phòng không tồn tại.");
  const { type, variant } = template,
    style = styles[variant],
    room = stage(template.name);
  function put(key, x, z, yaw = 0, y = 0.025, scale = [1, 1, 1], label) {
    const a = modelAsset(project, key, style);
    const o = instance(a, [x, y, z], yaw);
    o.s = [...scale];
    o.name = label || names[key];
    room.objects.push(o);
    return o;
  }
  put(type === "bath" ? "stonefloor" : "floor", 0, 0, 0, 0);
  put("wall", 0, -2.9, 0, 0, [1, 1, 1], "Vách sau");
  put("wall", -3.6, 0, 90, 0, [0.8, 1, 1], "Vách trái");
  encloseRoom(put);
  if (variant === 0 || type === "bath") {
    if (type === "bath" && variant === 1) put("window", 1.6, -2.8, 0, 1.31);
    else put("window", -3.5, -0.67, 90, 1.31, [0.97, 1, 1]);
    put("art", type === "bath" ? -0.45 : 0.23, -2.8, 0, 1.29);
  } else if (variant === 1) {
    put("window", 0.44, -2.8, 0, 1.29, [1.62, 1.04, 1]);
    put("art", -3.5, 1.15, 90, 1.25);
  } else {
    put("art", -0.91, -2.79, 0, 1.31);
    put("art", 0.12, -2.79, 0, 1.31, [0.78, 1, 1]);
    put("window", -3.5, -0.71, 90, 1.31, [1.17, 1, 1]);
  }
  furnish(type, variant, put);
  setInteriorCamera(room, template);
  return room;
}
const extraNames = {
  ceiling: "Trần và đèn âm trần",
  portal: "Vách có ô cửa",
  door: "Cửa ra vào",
};
function modelAsset(project, key, style) {
  const modelKey = kind(key, style.id);
  let a = project.assets.find(
    (v) =>
      v.kind === "glb" &&
      v.interiorModel === modelKey &&
      v.interiorRevision === 1,
  );
  if (!a) {
    a = {
      id: crypto.randomUUID(),
      name: (extraNames[key] || names[key]) + " · " + style.name,
      kind: "glb",
      clips: [],
      data: interiorModel(modelKey),
      interiorModel: modelKey,
      interiorRevision: 1,
    };
    project.assets.push(a);
  }
  return a;
}
function encloseRoom(put) {
  put("wall", 0, 2.9, 180, 0, [1, 1, 1], "Vách trước");
  // Rotation and scale match the 5.8 m side wall. The leaf is a separate GLB
  // fitting the opening, so users can reposition or rotate it as needed.
  put("portal", 3.6, 0, -90, 0, [0.8, 1, 1], "Vách phải có ô cửa");
  put("door", 3.6, 0, -90, 0.022, [0.8, 1, 1], "Cửa ra vào");
  put("ceiling", 0, 0, 0, 2.96, [1, 1, 1], "Trần và đèn âm trần");
}
function setInteriorCamera(room, template) {
  const targetX = {
    bedroom: -0.32,
    hotel: 0.0,
    living: -0.16,
    bath: 0.1,
    office: -0.1,
    dining: 0.05,
  }[template.type];
  const eyeX = [-2.38, -2.17, -2.48][template.variant];
  room.camera = {
    eye: [eyeX, 1.64, 2.64],
    target: [targetX, 0.99, -1.07],
    fov: 73,
  };
  room.fixedCamera = true;
  room.interiorTemplate = template.id;
  room.interiorRevision = 1;
}
export function migrateInteriorRooms(project, stage, instance) {
  const oldEyes = [
    [6.7, 5.6, 8.65],
    [7.52, 6.18, 8.91],
    [6.18, 5.36, 9.03],
  ];
  const close = (v, w) =>
    Array.isArray(v) &&
    v.length === w.length &&
    v.every((n, i) => Math.abs(n - w[i]) < 0.0001);
  for (const room of project.scenes) {
    if (room.interiorRevision || !room.camera) continue;
    const template = roomCatalog.find((r) => r.name === room.name);
    if (
      !template ||
      !close(room.camera.eye, oldEyes[template.variant]) ||
      !close(room.camera.target, [0, 0.93, -0.09])
    )
      continue;
    const style = styles[template.variant];
    const parts = room.objects.map((o) => ({
      o,
      a: project.assets.find((a) => a.id === o.asset),
    }));
    const anchor = (key, p, r, s) =>
      parts.some(
        ({ o, a }) =>
          a?.kind === kind(key, style.id) &&
          o.visible &&
          close(o.p, p) &&
          close(o.r, r) &&
          close(o.s, s),
      );
    if (
      !anchor(
        template.type === "bath" ? "stonefloor" : "floor",
        [0, 0, 0],
        [0, 0, 0],
        [1, 1, 1],
      ) ||
      !anchor("wall", [0, 0, -2.9], [0, 0, 0], [1, 1, 1]) ||
      !anchor("wall", [-3.6, 0, 0], [0, 90, 0], [0.8, 1, 1])
    )
      continue;
    if (
      parts.filter(({ a }) => a?.kind === kind("wall", style.id)).length !== 2
    )
      continue;
    for (const { o, a } of parts) {
      if (!roomKinds.has(a?.kind) || !a.kind.endsWith("/" + style.id)) continue;
      const key = a.kind.split("/")[1];
      o.asset = modelAsset(project, key, style).id;
      // Move only untouched stock props that otherwise block the new doorway or camera.
      if (
        template.id === "bath-loft" &&
        key === "screen" &&
        close(o.p, [2.41, 0.025, 0.75]) &&
        close(o.r, [0, 90, 0])
      ) {
        o.p = [-1.68, 0.025, -2.4];
        o.r = [0, 0, 0];
      }
      if (
        template.id === "living-loft" &&
        key === "talllamp" &&
        close(o.p, [-2.72, 0.025, 1.68])
      ) {
        o.p = [-0.28, 0.025, -1.92];
      }
      if (
        ["hotel", "bedroom"].includes(template.type) &&
        key === "plant" &&
        close(o.p, [-2.9, 0.025, template.variant === 1 ? 1.93 : 1.15])
      ) {
        o.p = [-2.9, 0.025, template.variant === 1 ? 0.84 : 0.56];
      }
    }
    encloseRoom((key, x, z, yaw, y, s, label) => {
      const o = instance(modelAsset(project, key, style), [x, y, z], yaw);
      o.s = s.slice();
      o.name = label;
      room.objects.push(o);
    });
    setInteriorCamera(room, template);
  }
  return project;
}
