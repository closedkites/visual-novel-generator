// Narrative stand-ins face local +Z and stand on the floor at Y=0.
import * as T from "three";
const sphere = new T.SphereGeometry(1, 24, 18);
const materials = new Map();
function surface(color) {
  if (!materials.has(color))
    materials.set(
      color,
      new T.MeshStandardMaterial({ color, roughness: 0.84 }),
    );
  return materials.get(color);
}
function mesh(parent, geom, color, x, y, z) {
  const m = new T.Mesh(geom, surface(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function oval(parent, color, x, y, z, w, h, d) {
  const m = mesh(parent, sphere, color, x, y, z);
  m.scale.set(w, h, d);
  return m;
}
function shaped(parent, color, rings, depth, x = 0, y = 0, z = 0) {
  const geom = new T.LatheGeometry(
    rings.map(([r, h]) => new T.Vector2(r, h)),
    32,
  );
  const m = mesh(parent, geom, color, x, y, z);
  m.scale.z = depth;
  return m;
}
function joint(parent, x, y, z) {
  const g = new T.Group();
  parent.add(g);
  g.position.set(x, y, z);
  return g;
}
export function storyActor(kind) {
  const mai = kind === "actor-mai",
    root = new T.Group();
  const skin = mai ? 0xd59976 : 0xbd896c,
    hair = mai ? 0x34292b : 0x25272c;
  const shirt = mai ? 0x576348 : 0x3f5876,
    seam = mai ? 0x394536 : 0x283d56,
    pants = mai ? 0x4d3b35 : 0x393e49;
  const body = joint(root, 0, 0.94, 0),
    head = joint(body, 0, 0.59, 0);
  for (const side of [-1, 1]) {
    shaped(
      root,
      pants,
      [
        [0, 0.095],
        [0.079, 0.1],
        [0.092, 0.47],
        [0.116, 0.83],
        [0.105, 0.96],
        [0, 0.97],
      ],
      1.03,
      side * 0.106,
    );
    oval(root, 0x373331, side * 0.108, 0.082, 0.046, 0.091, 0.069, 0.161);
    oval(root, 0x9f9684, side * 0.108, 0.045, 0.047, 0.093, 0.026, 0.163);
  }
  shaped(
    body,
    shirt,
    [
      [0, -0.06],
      [0.216, -0.05],
      [0.222, 0.005],
      [0.187, 0.16],
      [0.239, 0.38],
      [0.224, 0.46],
      [0.105, 0.508],
      [0, 0.51],
    ],
    0.71,
  );
  shaped(
    body,
    skin,
    [
      [0.085, 0.45],
      [0.083, 0.52],
      [0.075, 0.61],
      [0, 0.62],
    ],
    0.9,
  );
  shaped(
    body,
    seam,
    [
      [0.096, 0.49],
      [0.092, 0.518],
      [0.08, 0.526],
    ],
    0.91,
  );
  for (const side of [-1, 1]) {
    const arm = joint(body, side * 0.209, 0.397, 0);
    arm.rotation.z = side * 0.085;
    shaped(
      arm,
      shirt,
      [
        [0, -0.275],
        [0.069, -0.275],
        [0.08, -0.21],
        [0.094, -0.045],
        [0.085, 0.045],
        [0, 0.082],
      ],
      1,
    );
    shaped(
      arm,
      skin,
      [
        [0, -0.528],
        [0.048, -0.526],
        [0.057, -0.39],
        [0.069, -0.267],
        [0.068, -0.245],
        [0, -0.244],
      ],
      0.92,
    );
    oval(arm, skin, 0, -0.561, 0.012, 0.05, 0.081, 0.04);
    if (!mai) oval(arm, seam, 0, -0.26, 0, 0.073, 0.016, 0.072);
  }
  // Profiled jaw and cheeks carry separate eye, brow, nose and lip geometry.
  shaped(
    head,
    skin,
    [
      [0, -0.025],
      [0.074, -0.012],
      [0.115, 0.033],
      [0.152, 0.116],
      [0.158, 0.213],
      [0.143, 0.295],
      [0.099, 0.338],
      [0, 0.347],
    ],
    0.86,
  );
  for (const side of [-1, 1]) {
    oval(head, skin, side * 0.151, 0.139, -0.005, 0.029, 0.047, 0.022);
    oval(head, 0xeee2d0, side * 0.061, 0.177, 0.124, 0.035, 0.014, 0.012);
    oval(head, 0x382e2b, side * 0.06, 0.177, 0.136, 0.012, 0.013, 0.005);
    oval(head, 0xfff6e5, side * 0.06 - 0.003, 0.181, 0.14, 0.003, 0.003, 0.002);
    const brow = oval(
      head,
      hair,
      side * 0.063,
      0.207,
      0.127,
      0.04,
      0.007,
      0.005,
    );
    brow.rotation.z = side * 0.065;
    if (mai)
      oval(head, 0xc99c55, side * 0.154, 0.093, 0.007, 0.012, 0.018, 0.01);
  }
  oval(head, skin, 0, 0.132, 0.138, 0.022, 0.038, 0.024);
  oval(head, mai ? 0x975e57 : 0x89574e, 0, 0.078, 0.115, 0.038, 0.006, 0.008);
  const cap = mesh(
    head,
    new T.SphereGeometry(1, 32, 24, 0, 2 * Math.PI, 0, 1.48),
    hair,
    0,
    0.214,
    0,
  );
  cap.scale.set(0.174, 0.172, 0.159);
  oval(
    head,
    hair,
    0,
    mai ? 0.162 : 0.205,
    -0.07,
    0.157,
    mai ? 0.187 : 0.137,
    0.109,
  );
  for (const side of [-1, 1]) {
    const lock = oval(
      head,
      hair,
      side * 0.14,
      mai ? 0.16 : 0.207,
      -0.011,
      mai ? 0.042 : 0.027,
      mai ? 0.137 : 0.071,
      0.093,
    );
    lock.rotation.z = side * 0.07;
  }
  const fringe = oval(head, hair, -0.053, 0.284, 0.083, 0.108, 0.042, 0.071);
  fringe.rotation.z = 0.32;
  if (mai) {
    oval(head, hair, 0, 0.169, -0.155, 0.106, 0.094, 0.076);
    const path = new T.CatmullRomCurve3([
      new T.Vector3(0.164, 0.46, 0.1),
      new T.Vector3(0.09, 0.335, 0.161),
      new T.Vector3(-0.014, 0.196, 0.152),
      new T.Vector3(-0.135, 0.018, 0.119),
      new T.Vector3(-0.19, -0.035, 0.08),
    ]);
    mesh(
      body,
      new T.TubeGeometry(path, 24, 0.014, 8, false),
      0xb68d66,
      0,
      0,
      0,
    );
  } else {
    for (const y of [0.09, 0.2, 0.31, 0.42])
      oval(body, 0xc0b6a0, 0, y, 0.151, 0.009, 0.009, 0.006);
    oval(body, seam, 0.125, 0.305, 0.128, 0.053, 0.046, 0.009);
  }
  root.userData.pose = (time, clip) => {
    const phase = time * Math.PI * 2;
    body.rotation.z = Math.sin(phase) * 0.009;
    body.position.y = 0.94 + Math.sin(phase) * 0.004;
    head.rotation.y = Math.sin(phase) * 0.037;
    head.rotation.x =
      clip === "Nói chuyện" ? Math.sin(phase * 2) * 0.043 : 0.012;
  };
  return root;
}
