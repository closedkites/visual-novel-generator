import * as T from "three";
const mats = new Map();
function mat(c) {
  if (!mats.has(c))
    mats.set(
      c,
      new T.MeshStandardMaterial({
        color: c,
        roughness: 0.67,
        flatShading: true,
      }),
    );
  return mats.get(c);
}
const boxGeo = new T.BoxGeometry(1, 1, 1),
  ballGeo = new T.IcosahedronGeometry(1, 1);
function part(parent, geo, c, x, y, z, sx, sy, sz) {
  let m = new T.Mesh(geo, mat(c));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const box = (p, c, x, y, z, w, h, d) => part(p, boxGeo, c, x, y, z, w, h, d);
const ball = (p, c, x, y, z, w, h, d) => part(p, ballGeo, c, x, y, z, w, h, d);
function pivot(p, x, y, z) {
  let g = new T.Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}
function rod(p, c, a, b, rad) {
  let v = new T.Vector3(...a),
    u = new T.Vector3(...b),
    d = u.clone().sub(v);
  let m = part(
    p,
    new T.CylinderGeometry(rad, rad, d.length(), 8),
    c,
    0,
    0,
    0,
    1,
    1,
    1,
  );
  m.position.copy(v.addScaledVector(d, 0.5));
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  return m;
}
const navy = 0x273a44,
  black = 0x202b32,
  white = 0xe6decd;
function ring(p) {
  box(p, navy, 0, 0.41, 0, 5.9, 0.68, 5.05);
  box(p, 0x9e8065, 0, 0.754, 0, 5.95, 0.075, 5.1);
  box(p, 0xcdbd9e, 0, 0.799, 0, 5.9, 0.03, 5.05);
  for (let i of [-1, 1]) {
    box(p, 0xdf843f, 0, 0.16, i * 2.53, 5.9, 0.065, 0.03);
    box(p, 0xdf843f, i * 2.96, 0.16, 0, 0.035, 0.065, 5.05);
    for (let x of [-2.35, -1.95, 1.95, 2.35]) {
      box(p, 0x627078, x, 0.43, i * 2.537, 0.034, 0.42, 0.025);
    }
    for (let j of [-1, 1]) {
      const x = i * 2.75,
        z = j * 2.32,
        c = i === -1 ? 0xce7139 : 0x467a7d;
      box(p, black, x, 0.95, z, 0.19, 1.78, 0.19);
      box(p, c, x, 1.48, z, 0.25, 1.22, 0.25);
      box(p, white, x, 2.12, z, 0.25, 0.075, 0.25);
      box(p, navy, x, 0.09, z, 0.38, 0.18, 0.38);
    }
  }
  for (let k = 0; k < 3; k++) {
    let h = 1 + k * 0.42,
      c = [0x49565b, 0xe3d6bf, 0xc97c50][k];
    for (let s of [-1, 1]) {
      rod(p, c, [-2.75, h, 2.32 * s], [2.75, h, 2.32 * s], 0.026);
      rod(p, c, [2.75 * s, h, -2.32], [2.75 * s, h, 2.32], 0.026);
    }
  }
  for (let j = 0; j < 3; j++) {
    box(
      p,
      navy,
      1.35,
      0.12 + j * 0.1,
      2.95 - j * 0.19,
      1.0,
      0.2 + j * 0.19,
      0.23,
    );
    box(
      p,
      0x778688,
      1.35,
      0.226 + j * 0.195,
      2.95 - j * 0.19,
      1.02,
      0.035,
      0.24,
    );
  }
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  let ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ded5c1";
  ctx.font = "bold italic 72px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("CẢNH  /  01", 256, 90);
  let tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  let mark = new T.Mesh(
    new T.PlaneGeometry(1.92, 0.48),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mark.position.set(0, 0.46, 2.54);
  p.add(mark);
}
function fighter(p, orange) {
  const armor = orange ? 0xe28a41 : 0x54ada6,
    dark = orange ? 0xaf572c : 0x317371,
    joint = 0x344450;
  const body = pivot(p, 0, 1.11, 0);
  ball(body, navy, 0, 0.04, 0, 0.37, 0.25, 0.24);
  ball(body, armor, 0, 0.36, 0, 0.48, 0.45, 0.27);
  box(body, dark, 0, 0.13, 0.15, 0.54, 0.13, 0.19);
  box(body, white, 0, 0.26, 0.243, 0.28, 0.055, 0.028);
  const head = pivot(body, 0, 0.91, 0);
  ball(head, armor, 0, 0, 0, 0.293, 0.31, 0.267);
  box(head, joint, 0, 0.007, 0.217, 0.43, 0.126, 0.098);
  box(head, 0xffebbe, 0, 0.014, 0.272, 0.3, 0.043, 0.018);
  for (const side of [-1, 1]) {
    ball(head, dark, side * 0.26, -0.02, 0, 0.066, 0.14, 0.132);
  }
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = pivot(body, side * 0.414, 0.55, 0);
    arm.rotation.x = -0.54;
    arm.rotation.z = side * 0.12;
    ball(arm, armor, side * 0.025, -0.02, 0, 0.225, 0.224, 0.218);
    ball(arm, joint, 0, -0.204, 0, 0.136, 0.218, 0.131);
    const elbow = pivot(arm, 0, -0.36, 0);
    elbow.rotation.x = -1.29;
    ball(elbow, dark, 0, -0.13, 0, 0.152, 0.19, 0.15);
    box(elbow, white, 0, -0.22, 0, 0.27, 0.1, 0.24);
    ball(elbow, armor, 0, -0.36, 0, 0.224, 0.254, 0.205);
    arms.push([arm, elbow]);
    let x = side * 0.237,
      z = side * 0.17;
    rod(p, joint, [x, 1.04, 0], [x * 1.4, 0.57, z], 0.145);
    ball(p, dark, x * 1.4, 0.58, z, 0.17, 0.17, 0.17);
    rod(p, armor, [x * 1.4, 0.53, z], [x * 1.58, 0.17, z - 0.1], 0.13);
    box(p, joint, x * 1.58, 0.117, z + 0.002, 0.306, 0.233, 0.48);
    box(p, dark, x * 1.58, 0.042, z + 0.012, 0.33, 0.079, 0.5);
  }
  p.userData.pose = (time, clip) => {
    const phase = time * Math.PI * 2,
      jab = (1 - Math.cos(phase)) * 0.5;
    const recoil =
      clip === "Trúng đòn" ? Math.pow(Math.cos(phase - 0.28), 6) : 0;
    body.rotation.x = -0.19 * recoil;
    head.rotation.x = -0.12 * recoil;
    body.position.y = 1.11 + Math.sin(phase) * 0.03;
    body.rotation.z = clip === "Phòng thủ" ? 0.11 * jab : 0;
    body.rotation.y = clip === "Ra đòn" ? -0.18 * jab : 0;
    arms.forEach(([a, e], i) => {
      const punch = clip === "Ra đòn" ? (i ? jab : 1 - jab) : 0;
      a.rotation.x = -0.56 - punch * 0.88 - (clip === "Phòng thủ" ? 0.27 : 0);
      e.rotation.x = -1.3 + punch * 1.1;
    });
  };
}
export function builtIn(kind) {
  const p = new T.Group();
  if (kind === "ring") ring(p);
  else if (kind === "amber" || kind === "teal") fighter(p, kind === "amber");
  else if (kind === "wall") {
    box(p, 0xa9bbb5, 0, 1.4, 0, 3.2, 2.8, 0.16);
    box(p, navy, 0, 0.14, 0.085, 3.2, 0.28, 0.065);
  } else if (kind === "bed") {
    box(p, navy, 0, 0.235, 0, 1.4, 0.46, 2.1);
    box(p, white, 0, 0.53, 0, 1.4, 0.2, 2.15);
    box(p, 0x4b8e90, 0, 0.65, 0.38, 1.42, 0.06, 1.38);
    box(p, 0xe8e3d9, 0, 0.68, -0.67, 1.03, 0.14, 0.48);
  } else {
    box(p, 0xbc8553, 0, 0.48, 0, 0.96, 0.96, 0.96);
    for (let s of [-1, 1]) box(p, navy, s * 0.34, 0.48, 0, 0.079, 0.98, 0.98);
  }
  return p;
}
