// Humanoid rig vocabulary shared by the IK pose tool, the asset editor's
// auto-rig and the animation retargeter. Slot names follow the common
// Mixamo naming so imported Mixamo animations map without editing.
import {
  AnimationClip,
  Bone,
  CapsuleGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  QuaternionKeyframeTrack,
  SphereGeometry,
  Vector3,
  VectorKeyframeTrack,
} from "three";

export const SLOTS = [
  ["Hips", "Hông", null],
  ["Spine", "Cột sống", "Hips"],
  ["Chest", "Ngực", "Spine"],
  ["Neck", "Cổ", "Chest"],
  ["Head", "Đầu", "Neck"],
  ["LeftShoulder", "Vai trái", "Chest"],
  ["LeftArm", "Cánh tay trái", "LeftShoulder"],
  ["LeftForeArm", "Cẳng tay trái", "LeftArm"],
  ["LeftHand", "Bàn tay trái", "LeftForeArm"],
  ["RightShoulder", "Vai phải", "Chest"],
  ["RightArm", "Cánh tay phải", "RightShoulder"],
  ["RightForeArm", "Cẳng tay phải", "RightArm"],
  ["RightHand", "Bàn tay phải", "RightForeArm"],
  ["LeftUpLeg", "Đùi trái", "Hips"],
  ["LeftLeg", "Cẳng chân trái", "LeftUpLeg"],
  ["LeftFoot", "Bàn chân trái", "LeftLeg"],
  ["LeftToeBase", "Mũi chân trái", "LeftFoot"],
  ["RightUpLeg", "Đùi phải", "Hips"],
  ["RightLeg", "Cẳng chân phải", "RightUpLeg"],
  ["RightFoot", "Bàn chân phải", "RightLeg"],
  ["RightToeBase", "Mũi chân phải", "RightFoot"],
];
export const SLOT_LABEL = Object.fromEntries(SLOTS.map(([k, v]) => [k, v]));
export const SLOT_PARENT = Object.fromEntries(SLOTS.map(([k, , p]) => [k, p]));
// The bone each slot points at; used for direction based retargeting.
export const SLOT_CHILD = {
  Hips: "Spine",
  Spine: "Chest",
  Chest: "Neck",
  Neck: "Head",
  LeftShoulder: "LeftArm",
  LeftArm: "LeftForeArm",
  LeftForeArm: "LeftHand",
  RightShoulder: "RightArm",
  RightArm: "RightForeArm",
  RightForeArm: "RightHand",
  LeftUpLeg: "LeftLeg",
  LeftLeg: "LeftFoot",
  LeftFoot: "LeftToeBase",
  RightUpLeg: "RightLeg",
  RightLeg: "RightFoot",
  RightFoot: "RightToeBase",
};
export const CORE_SLOTS = [
  "Hips",
  "Spine",
  "Head",
  "LeftArm",
  "LeftForeArm",
  "LeftHand",
  "RightArm",
  "RightForeArm",
  "RightHand",
  "LeftUpLeg",
  "LeftLeg",
  "LeftFoot",
  "RightUpLeg",
  "RightLeg",
  "RightFoot",
];
// Two-bone limbs: dragging the end pins it with IK.
export const LIMB_ENDS = new Set([
  "LeftHand",
  "RightHand",
  "LeftFoot",
  "RightFoot",
]);

const strip = (name) =>
  name
    .replace(/^(mixamorig\d*|armature|bip0?1|def|org|mch|cc_base|rig)[_:. -]*/i, "")
    .replace(/^(mixamorig\d*)[_:]?/i, "");

function sideOf(raw) {
  const tokens = raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const joined = tokens.join("");
  if (tokens.some((t) => t === "l" || t === "lft") || joined.includes("left"))
    return "Left";
  if (tokens.some((t) => t === "r" || t === "rt") || joined.includes("right"))
    return "Right";
  return "";
}

// Map bone names to slots. Unknown or numbered rigs fall back to the
// skeleton's shape (see structuralMap).
export function autoMapBones(bones) {
  const map = {};
  const taken = new Set();
  const named = bones.map((bone) => {
    const base = strip(bone.name);
    const key = base.toLowerCase().replace(/[^a-z0-9]/g, "");
    return { bone, key, side: sideOf(base) };
  });
  const fingers = /thumb|index|middle|ring|pinky|little|finger|digit|end$|top$|nub|twist|roll|helper|fold|ik|pole|target/;
  const put = (slot, test) => {
    if (map[slot]) return;
    const side = slot.startsWith("Left") ? "Left" : slot.startsWith("Right") ? "Right" : "";
    const hit = named.find(
      (n) =>
        !taken.has(n.bone) &&
        !fingers.test(n.key) &&
        (side ? n.side === side : !n.side) &&
        test(n.key),
    );
    if (hit) {
      map[slot] = hit.bone.name;
      taken.add(hit.bone);
    }
  };
  put("Hips", (k) => /^(hips?|pelvis|root|cog|torso)$/.test(k) || /hips|pelvis/.test(k));
  put("Spine", (k) => /^spine0?$|spine$|^spine1$|abdomen|waist/.test(k));
  put("Chest", (k) => /chest|spine2|spine02|spine1|upperchest|spine03|torsoupper/.test(k));
  put("Neck", (k) => /neck/.test(k));
  put("Head", (k) => /^head$|head$/.test(k) && !/headtop/.test(k));
  for (const s of ["Left", "Right"]) {
    put(s + "Shoulder", (k) => /shoulder|clavicle|collar/.test(k));
    put(s + "ForeArm", (k) => /forearm|lowerarm|elbow|armlower/.test(k));
    put(s + "Arm", (k) => /upperarm|armupper|arm$|^arm|bicep/.test(k) && !/forearm|lowerarm/.test(k));
    put(s + "Hand", (k) => /hand$|^hand|wrist|palm/.test(k));
    put(s + "UpLeg", (k) => /upleg|upperleg|thigh|femur|legupper/.test(k));
    put(s + "Leg", (k) => /lowerleg|leglower|shin|calf|knee|leg$|^leg|crus/.test(k) && !/upleg|upperleg/.test(k));
    put(s + "Foot", (k) => /foot|ankle/.test(k));
    put(s + "ToeBase", (k) => /toe|ball/.test(k));
  }
  return structuralMap(bones, map);
}

// Fill missing slots from the hierarchy and rest positions: the hips are the
// bone where two downward chains split, arms leave the upper torso sideways.
function structuralMap(bones, map) {
  if (!bones.length) return map;
  const byName = new Map(bones.map((b) => [b.name, b]));
  const world = new Map();
  for (const b of bones) {
    b.updateWorldMatrix(true, false);
    world.set(b, b.getWorldPosition(new Vector3()));
  }
  const kids = (b) => b.children.filter((c) => c.isBone);
  const chain = (b) => {
    const out = [b];
    let cur = b;
    while (kids(cur).length) {
      cur = kids(cur).sort((x, y) => depthCount(y) - depthCount(x))[0];
      out.push(cur);
    }
    return out;
  };
  const depthCount = (b) => {
    let n = 0;
    b.traverse((c) => c.isBone && n++);
    return n;
  };
  let hips = byName.get(map.Hips);
  if (!hips) {
    hips = bones.find((b) => {
      const down = kids(b).filter((c) => world.get(c).y < world.get(b).y - 1e-4);
      return down.length >= 2;
    });
    if (!hips) hips = bones.find((b) => !b.parent?.isBone);
    if (hips) map.Hips = hips.name;
  }
  if (!hips) return map;
  const hy = world.get(hips).y;
  const legs = kids(hips).filter((c) => world.get(chain(c).at(-1)).y < hy);
  const up = kids(hips).filter((c) => !legs.includes(c));
  // One bone fills at most one slot (a head bone must not double as neck).
  const used = new Set(Object.values(map));
  const assign = (slot, bone) => {
    if (map[slot] || !bone || used.has(bone.name)) return;
    map[slot] = bone.name;
    used.add(bone.name);
  };
  const assignLimb = (root, names) => {
    const c = chain(root);
    names.forEach((n, i) => assign(n, c[i]));
  };
  const sideX = (b) => world.get(chain(b).at(-1)).x;
  for (const leg of legs) {
    const s = sideX(leg) >= world.get(hips).x ? "Left" : "Right";
    if (!map[s + "UpLeg"]) assignLimb(leg, [s + "UpLeg", s + "Leg", s + "Foot", s + "ToeBase"]);
  }
  const spineRoot = up.sort((a, b) => depthCount(b) - depthCount(a))[0];
  if (spineRoot) {
    let cur = spineRoot,
      torso = [];
    while (cur) {
      torso.push(cur);
      // A head found by name ends the torso; hair or face bones follow it.
      if (cur.name === map.Head) break;
      const next = kids(cur);
      const branch = next.length > 1;
      if (branch) {
        // Arms leave sideways and have at least arm, forearm and hand;
        // short side bones (breast, hair helpers) are not arms.
        const arms = next.filter(
          (c) =>
            chain(c).length >= 3 &&
            Math.abs(world.get(chain(c).at(-1)).x - world.get(cur).x) > Math.abs(world.get(chain(c).at(-1)).y - world.get(cur).y) * 0.6,
        );
        for (const arm of arms) {
          const s = sideX(arm) >= world.get(hips).x ? "Left" : "Right";
          const c = chain(arm);
          const len = (i) =>
            c[i + 1] ? world.get(c[i]).distanceTo(world.get(c[i + 1])) : 0;
          // A clavicle is much shorter than the upper arm that follows it.
          const names = c.length >= 4 && len(0) < len(1) * 0.6
            ? [s + "Shoulder", s + "Arm", s + "ForeArm", s + "Hand"]
            : [s + "Arm", s + "ForeArm", s + "Hand"];
          if (!map[s + "Arm"]) assignLimb(arm, names);
        }
        cur = next.filter((c) => !arms.includes(c)).sort((a, b) => world.get(b).y - world.get(a).y)[0];
      } else cur = next[0];
    }
    // Drop a trailing end/top marker so the head maps to the real head bone.
    const last = torso.at(-1);
    if (
      torso.length >= 5 &&
      !kids(last).length &&
      (/end|top|nub/i.test(last.name) || /^bone/i.test(last.name))
    )
      torso.pop();
    const neckIdx = torso.length - 2;
    assign("Spine", torso[0]);
    if (torso.length > 3) assign("Chest", torso[Math.max(1, neckIdx - 1)]);
    if (torso.length > 1) assign("Head", torso.at(-1));
    // The neck is the head's parent, unless that bone is already the chest.
    const head = byName.get(map.Head);
    if (head?.parent?.isBone) assign("Neck", head.parent);
  }
  return map;
}

export function rigBones(root) {
  const bones = [];
  root.traverse((n) => n.isBone && bones.push(n));
  return bones;
}
// Names of facial clips: clips that drive blend shapes and move no body
// bone. With the model's root, tracks on bones under the head (eyes, jaw,
// hair) still count as facial. These clips cannot be retargeted onto another
// skeleton, and in a scene they play as an expression layer over the body.
export function faceOnlyClips(animations = [], root = null) {
  const motion = (name) => /\.(quaternion|position|scale)$/.test(name);
  const node = (name) => name.slice(0, name.lastIndexOf("."));
  let under = null;
  if (root) {
    const map = autoMapBones(rigBones(root));
    let head = null;
    root.traverse((n) => n.isBone && n.name === map.Head && (head ||= n));
    if (head) {
      under = new Set();
      head.traverse((n) => n !== head && n.isBone && under.add(n.name));
    }
  }
  return animations
    .filter((c) => c.tracks.some((t) => !motion(t.name)) && c.tracks.every((t) => !motion(t.name) || under?.has(node(t.name))))
    .map((c) => c.name);
}
export function missingCore(map) {
  return CORE_SLOTS.filter((s) => !map?.[s]);
}

// --- Reference mannequin --------------------------------------------------
// A 1.70 m figure in T-pose facing +Z (+X is the character's left). Bones
// have identity rest rotations, so clip authoring can use world directions.
export function templateJoints(height = 1.7) {
  const h = height;
  const j = {
    Hips: [0, 0.53 * h, 0],
    Spine: [0, 0.6 * h, 0.005 * h],
    Chest: [0, 0.71 * h, 0],
    Neck: [0, 0.835 * h, -0.005 * h],
    Head: [0, 0.875 * h, 0.005 * h],
    HeadTop: [0, h, 0.01 * h],
  };
  for (const [s, x] of [["Left", 1], ["Right", -1]]) {
    j[s + "Shoulder"] = [x * 0.03 * h, 0.81 * h, -0.01 * h];
    j[s + "Arm"] = [x * 0.105 * h, 0.81 * h, -0.01 * h];
    j[s + "ForeArm"] = [x * 0.27 * h, 0.81 * h, -0.02 * h];
    j[s + "Hand"] = [x * 0.42 * h, 0.81 * h, 0];
    j[s + "HandEnd"] = [x * 0.5 * h, 0.81 * h, 0];
    j[s + "UpLeg"] = [x * 0.055 * h, 0.5 * h, 0];
    j[s + "Leg"] = [x * 0.06 * h, 0.285 * h, 0.005 * h];
    j[s + "Foot"] = [x * 0.065 * h, 0.05 * h, -0.01 * h];
    j[s + "ToeBase"] = [x * 0.07 * h, 0.012 * h, 0.085 * h];
    j[s + "ToeEnd"] = [x * 0.07 * h, 0.012 * h, 0.13 * h];
  }
  return j;
}
const LEAF = { Head: "HeadTop", LeftHand: "LeftHandEnd", RightHand: "RightHandEnd", LeftToeBase: "LeftToeEnd", RightToeBase: "RightToeEnd" };
export const LEAF_OF = LEAF;

// Build bones from world joint positions (rest rotations stay identity).
export function buildSkeletonBones(joints) {
  const bones = {};
  for (const [slot] of SLOTS) {
    const b = new Bone();
    b.name = slot;
    bones[slot] = b;
  }
  for (const [slot, , parent] of SLOTS) {
    const p = new Vector3().fromArray(joints[slot]);
    if (parent) {
      p.sub(new Vector3().fromArray(joints[parent]));
      bones[parent].add(bones[slot]);
    }
    bones[slot].position.copy(p);
  }
  for (const [slot, leaf] of Object.entries(LEAF)) {
    const b = new Bone();
    b.name = slot + "_end";
    b.position.fromArray(joints[leaf]).sub(new Vector3().fromArray(joints[slot]));
    bones[slot].add(b);
    bones[slot + "_end"] = b;
  }
  return bones;
}

// The visible reference figure: rigid capsules that follow the bones.
export function createMannequin(height = 1.7, color = 0x7fb6d9) {
  const joints = templateJoints(height);
  const bones = buildSkeletonBones(joints);
  const root = new Group();
  root.name = "Mannequin";
  root.add(bones.Hips);
  const material = new MeshStandardMaterial({
    color,
    roughness: 0.6,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const segment = (from, to, radius) => {
    const a = new Vector3().fromArray(joints[from]);
    const b = new Vector3().fromArray(joints[to]);
    const len = a.distanceTo(b);
    if (len < 1e-4) return;
    const mesh = new Mesh(new CapsuleGeometry(radius, Math.max(0.001, len - radius), 4, 10), material);
    mesh.position.copy(b.clone().sub(a).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize());
    bones[from].add(mesh);
  };
  const r = height / 1.7;
  segment("Hips", "Spine", 0.085 * r);
  segment("Spine", "Chest", 0.1 * r);
  segment("Chest", "Neck", 0.11 * r);
  segment("Neck", "Head", 0.035 * r);
  const head = new Mesh(new SphereGeometry(0.1 * r, 16, 12), material);
  head.position.set(0, 0.07 * r, 0.01 * r);
  bones.Head.add(head);
  for (const s of ["Left", "Right"]) {
    segment(s + "Shoulder", s + "Arm", 0.04 * r);
    segment(s + "Arm", s + "ForeArm", 0.04 * r);
    segment(s + "ForeArm", s + "Hand", 0.033 * r);
    segment(s + "Hand", s + "HandEnd", 0.03 * r);
    segment(s + "UpLeg", s + "Leg", 0.06 * r);
    segment(s + "Leg", s + "Foot", 0.045 * r);
    segment(s + "Foot", s + "ToeBase", 0.035 * r);
    segment(s + "ToeBase", s + "ToeEnd", 0.03 * r);
  }
  root.userData.bones = bones;
  root.userData.rigMap = Object.fromEntries(SLOTS.map(([s]) => [s, s]));
  return root;
}

// --- Built-in animation library ------------------------------------------
// Each pose lists the world direction a bone should point (+Z forward, +X
// the character's left). Unlisted bones follow their parent rigidly.
const v = (x, y, z) => new Vector3(x, y, z).normalize();
const mirror = (d) => new Vector3(-d.x, d.y, d.z);
function arms(left, leftFore, right = mirror(left), rightFore = mirror(leftFore)) {
  return { LeftArm: left, LeftForeArm: leftFore, RightArm: right, RightForeArm: rightFore };
}
const S = Math.sin,
  TAU = Math.PI * 2;
const restDown = arms(v(0.16, -1, 0.02), v(0.1, -1, 0.12));
export const BUILTIN_CLIPS = [
  {
    id: "idle",
    name: "Đứng thở",
    duration: 3,
    pose: (t) => ({
      dirs: {
        ...arms(v(0.16, -1, 0.02 + 0.02 * S(TAU * t / 3)), v(0.1, -1, 0.14)),
        Chest: v(0, 1, 0.03 * S(TAU * t / 3)),
        Neck: v(0, 1, 0.04),
      },
      hips: [0, 0.004 * S(TAU * t / 3), 0],
    }),
  },
  {
    id: "walk",
    name: "Đi bộ tại chỗ",
    duration: 1.1,
    pose: (t) => {
      const p = TAU * t / 1.1,
        swing = 0.42 * S(p),
        bendL = Math.max(0, -S(p + 0.6)) * 0.9,
        bendR = Math.max(0, S(p + 0.6)) * 0.9;
      return {
        dirs: {
          LeftUpLeg: v(0, -1, swing),
          LeftLeg: v(0, -1, swing - bendL),
          RightUpLeg: v(0, -1, -swing),
          RightLeg: v(0, -1, -swing - bendR),
          LeftFoot: v(0, -0.25, 1),
          RightFoot: v(0, -0.25, 1),
          ...arms(v(0.14, -1, -0.32 * S(p)), v(0.1, -1, -0.32 * S(p) + 0.3), v(-0.14, -1, 0.32 * S(p)), v(-0.1, -1, 0.32 * S(p) + 0.3)),
          Chest: v(0.03 * S(p), 1, 0.05),
        },
        hips: [0, 0.018 * Math.abs(S(p)) - 0.012, 0],
        yaw: 0.06 * S(p),
      };
    },
  },
  {
    id: "wave",
    name: "Vẫy tay",
    duration: 1.6,
    pose: (t) => ({
      dirs: {
        ...restDown,
        RightArm: v(-0.75, 0.55, 0.15),
        RightForeArm: v(-0.35 * S(TAU * t / 0.8), 1, 0.12),
        Neck: v(-0.05, 1, 0.05),
      },
    }),
  },
  {
    id: "nod",
    name: "Gật đầu",
    duration: 1.4,
    pose: (t) => ({
      dirs: { ...restDown, Neck: v(0, 1, 0.12 + 0.3 * Math.max(0, S(TAU * t / 0.7))) },
    }),
  },
  {
    id: "clap",
    name: "Vỗ tay",
    duration: 1,
    pose: (t) => {
      const c = 0.5 + 0.5 * S(TAU * t / 0.5);
      return {
        dirs: arms(v(0.15, -0.55, 0.75), v(-0.45 - 0.75 * c, 0.15, 1), v(-0.15, -0.55, 0.75), v(0.45 + 0.75 * c, 0.15, 1)),
      };
    },
  },
  {
    id: "cheer",
    name: "Giơ hai tay reo",
    duration: 1.2,
    pose: (t) => ({
      dirs: arms(v(0.45, 1, 0.1), v(0.15 + 0.1 * S(TAU * t / 0.6), 1, 0.05)),
      hips: [0, 0.03 * Math.max(0, S(TAU * t / 1.2)), 0],
    }),
  },
  {
    id: "sit",
    name: "Ngồi",
    duration: 2,
    pose: (t) => ({
      dirs: {
        LeftUpLeg: v(0.05, -0.08, 1),
        RightUpLeg: v(-0.05, -0.08, 1),
        LeftLeg: v(0, -1, 0.06),
        RightLeg: v(0, -1, 0.06),
        LeftFoot: v(0, -0.3, 1),
        RightFoot: v(0, -0.3, 1),
        ...arms(v(0.2, -0.85, 0.45), v(0.05, -0.35, 1)),
        Spine: v(0, 1, 0.08),
        Neck: v(0, 1, 0.04 + 0.02 * S(TAU * t / 2)),
      },
      hips: [0, -0.4, -0.06],
    }),
  },
  {
    id: "point",
    name: "Chỉ tay",
    duration: 2,
    pose: () => ({
      dirs: { ...restDown, RightArm: v(-0.35, 0.1, 1), RightForeArm: v(-0.25, 0.12, 1), Neck: v(-0.15, 1, 0.1) },
    }),
  },
];

// Bake a built-in clip on the mannequin skeleton (bone names == slots).
export function bakeBuiltinClip(def, height = 1.7, fps = 30) {
  const joints = templateJoints(height);
  const order = SLOTS.map(([s]) => s);
  const frames = Math.max(2, Math.round(def.duration * fps) + 1);
  const times = [];
  const quats = Object.fromEntries(order.map((s) => [s, []]));
  const hipPos = [];
  const rest = {};
  for (const [slot] of SLOTS) {
    const child = SLOT_CHILD[slot];
    if (child)
      rest[slot] = new Vector3()
        .fromArray(joints[child])
        .sub(new Vector3().fromArray(joints[slot]))
        .normalize();
  }
  for (let f = 0; f < frames; f++) {
    const t = (f / (frames - 1)) * def.duration;
    times.push(t);
    const { dirs = {}, hips = [0, 0, 0], yaw = 0 } = def.pose(t);
    const W = {};
    for (const [slot, , parent] of SLOTS) {
      const base = parent ? W[parent] : new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
      const d = dirs[slot];
      W[slot] = d && rest[slot]
        ? new Quaternion().setFromUnitVectors(rest[slot], d.clone().normalize())
        : base.clone();
      const local = parent ? base.clone().invert().multiply(W[slot]) : W[slot];
      quats[slot].push(local.x, local.y, local.z, local.w);
    }
    hipPos.push(joints.Hips[0] + hips[0], joints.Hips[1] + hips[1], joints.Hips[2] + hips[2]);
  }
  const tracks = order.map((s) => new QuaternionKeyframeTrack(s + ".quaternion", times, quats[s]));
  tracks.push(new VectorKeyframeTrack("Hips.position", times, hipPos));
  return new AnimationClip(def.name, def.duration, tracks);
}
