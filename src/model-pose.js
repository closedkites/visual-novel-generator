import { samplePoseTrack } from "./pose-track.js";
import { Box3, Euler, Matrix4, Quaternion, Vector2, Vector3 } from "three";
import { partRegionBox, partRegionWeight } from "./part-region-weight.js";

const states = new WeakMap();
const skinBounds = new WeakMap();
const radians = Math.PI / 180;

function identify(name) {
  const text = name.toLowerCase();
  const simple = text.replace(/[^a-z0-9]/g, "");
  const side = /left|(?:^|[._ -])l(?:$|[._ -])/.test(text)
    ? "left"
    : /right|(?:^|[._ -])r(?:$|[._ -])/.test(text)
      ? "right"
      : "";
  let group = "";
  if (/fold|twist|helper|end$/.test(simple)) return { side, group };
  if (!side && /hip|pelvis/.test(simple)) group = "hip";
  else if (/forearm|lowerarm|elbow/.test(simple)) group = "elbow";
  else if (
    /upperarm|armupper|shoulder|(?:left|right)arm|arm(?:left|right)|^[lr]arm|^arm[lr]?$/.test(
      simple,
    )
  )
    group = "arm";
  else if (/hand|wrist/.test(simple)) group = "hand";
  else if (
    /lowerleg|leglower|shin|calf|knee|(?:left|right)leg|leg(?:left|right)/.test(
      simple,
    ) &&
    !/upleg|upperleg/.test(simple)
  )
    group = "knee";
  else if (/upleg|upperleg|legupper|thigh/.test(simple)) group = "thigh";
  else if (/foot|ankle/.test(simple)) group = "foot";
  return { side, group };
}

function stateFor(item) {
  if (states.has(item)) return states.get(item);
  const bones = new Map();
  const skinned = [];
  function visit(node, path) {
    if (node.isBone)
      bones.set(path || "root", { joint: node, ...identify(node.name) });
    if (node.isSkinnedMesh) skinned.push(node);
    node.children.forEach((child, i) =>
      visit(child, path ? `${path}/${i}` : String(i)),
    );
  }
  visit(item.model, "");
  const rows = [...bones.values()];
  const one = (group, side) =>
    rows.find((row) => row.group === group && (!side || row.side === side))
      ?.joint;
  const legs = ["left", "right"].map((side) => ({
    side,
    thigh: one("thigh", side),
    knee: one("knee", side),
    foot: one("foot", side),
    arm: one("arm", side),
  }));
  // Some rigs (including Orange Pearl) name the shared pelvis joint Root.
  const thighs = legs.map(({ thigh }) => thigh).filter(Boolean);
  let hip = one("hip");
  if (!hip && thighs.length === 2) {
    for (
      let parent = thighs[0].parent;
      parent?.isBone;
      parent = parent.parent
    ) {
      const record = rows.find(({ joint }) => joint === parent);
      if (record?.joint.getObjectById(thighs[1].id)) {
        record.group = "hip";
        hip = parent;
        break;
      }
    }
  }
  const state = {
    bones,
    skinned,
    legs,
    hip,
    applied: new Map(),
    hasDraft: false,
  };
  states.set(item, state);
  return state;
}

export function modelPoseFor(item) {
  const state = states.get(item);
  if (state?.hasDraft) return state.draft;
  if (state?.timeline && item.o?.poseTrack?.keys.length)
    return state.timeline.pose;
  return item.o?.modelPose;
}

export function sampleModelPose(item, time) {
  if (item.kind !== "glb") return false;
  const prior = states.get(item);
  const track = item.o?.poseTrack;
  if (!track?.keys.length && !prior?.timeline) return false;
  const state = prior || stateFor(item);
  const base = item.o?.modelPose ?? null;
  const previous = state.timeline;
  if (
    track?.keys.length &&
    previous?.clock === time &&
    previous.track === track &&
    previous.base === base
  )
    return false;
  const oldRegions =
    previous?.pose?.regions ?? (!previous ? base?.regions : undefined);
  const pose = samplePoseTrack(track, time, base);
  state.timeline = track?.keys.length
    ? { clock: time, track, base, pose }
    : null;
  return (
    !state.hasDraft &&
    oldRegions !== pose?.regions &&
    !!(oldRegions?.length || pose?.regions?.length)
  );
}

export function setModelPoseDraft(item, draft) {
  const state = stateFor(item);
  state.hasDraft = draft !== undefined;
  state.draft = draft;
}

function memo(state, node) {
  if (!state.applied.has(node))
    state.applied.set(node, {
      position: node.position.clone(),
      quaternion: node.quaternion.clone(),
    });
}

function reset(state) {
  for (const [joint, { position, quaternion }] of state.applied) {
    joint.position.copy(position);
    joint.quaternion.copy(quaternion);
  }
  state.applied.clear();
}

function rotationOf(values) {
  return new Quaternion().setFromEuler(
    new Euler(...values.map((value) => value * radians)),
  );
}

function moveInWorld(joint, direction, distance) {
  if (!joint.parent) return joint.position.addScaledVector(direction, distance);
  const point = joint
    .getWorldPosition(new Vector3())
    .addScaledVector(direction, distance);
  joint.position.copy(joint.parent.worldToLocal(point));
}

function turnToward(
  joint,
  child,
  target,
  degrees,
  { horizontalAxis, fallback } = {},
) {
  if (!child) return;
  const toward = child
    .getWorldPosition(new Vector3())
    .sub(joint.getWorldPosition(new Vector3()))
    .normalize();
  const axis = new Vector3().crossVectors(toward, target);
  if (fallback && axis.lengthSq() < 1e-8 && toward.dot(target) < 0)
    axis.crossVectors(toward, fallback);
  if (horizontalAxis && Math.abs(axis.dot(horizontalAxis)) > 1e-4) {
    const sign = Math.sign(axis.dot(horizontalAxis));
    axis.copy(horizontalAxis).multiplyScalar(sign);
  }
  if (axis.lengthSq() < 1e-8) return;
  axis
    .normalize()
    .applyQuaternion(joint.getWorldQuaternion(new Quaternion()).invert());
  joint.quaternion.multiply(
    new Quaternion().setFromAxisAngle(axis, degrees * radians),
  );
}

function pointJointAt(joint, end, aim) {
  const origin = joint.getWorldPosition(new Vector3());
  const inverse = joint.getWorldQuaternion(new Quaternion()).invert();
  const from = end
    .getWorldPosition(new Vector3())
    .sub(origin)
    .normalize()
    .applyQuaternion(inverse);
  const to = aim.clone().sub(origin).normalize().applyQuaternion(inverse);
  joint.quaternion.multiply(new Quaternion().setFromUnitVectors(from, to));
}

function plantedLeg({ thigh, knee, foot }, up) {
  if (
    !thigh ||
    !knee ||
    !foot ||
    !thigh.getObjectById(knee.id) ||
    !knee.getObjectById(foot.id)
  )
    return null;
  const from = thigh.getWorldPosition(new Vector3());
  const bend = knee.getWorldPosition(new Vector3());
  const target = foot.getWorldPosition(new Vector3());
  const upper = from.distanceTo(bend);
  const lower = bend.distanceTo(target);
  if (upper < 1e-5 || lower < 1e-5) return null;
  const kneeling = Math.abs(bend.clone().sub(target).dot(up)) < lower * 0.4;
  return {
    thigh,
    knee,
    foot,
    upper,
    lower,
    bend,
    target,
    kneeling,
    footOrientation: foot.getWorldQuaternion(new Quaternion()),
  };
}

function poleForHeight(pole, axis, up, center, radius, height) {
  const vertical = up.clone().addScaledVector(axis, -axis.dot(up));
  const scale = vertical.length();
  if (scale < 1e-5 || radius < 1e-5) return pole;
  vertical.divideScalar(scale);
  const side = axis.clone().cross(vertical);
  const lift = Math.max(
    -1,
    Math.min(1, (height - center.dot(up)) / (scale * radius)),
  );
  return vertical
    .multiplyScalar(lift)
    .addScaledVector(
      side,
      Math.sign(pole.dot(side) || 1) * Math.sqrt(1 - lift ** 2),
    );
}

function solvePlantedLeg(state, leg, up) {
  const {
    thigh,
    knee,
    foot,
    upper,
    lower,
    bend,
    target,
    kneeling,
    footOrientation,
  } = leg;
  const origin = thigh.getWorldPosition(new Vector3());
  const axis = target.clone().sub(origin);
  const distance = Math.max(
    Math.abs(upper - lower) + 1e-5,
    Math.min(upper + lower - 1e-5, axis.length()),
  );
  if (axis.lengthSq() < 1e-10) return;
  axis.normalize();
  const along = (upper ** 2 - lower ** 2 + distance ** 2) / (2 * distance);
  const radius = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  const center = origin.clone().addScaledVector(axis, along);
  const pole = bend.clone().sub(center);
  pole.addScaledVector(axis, -pole.dot(axis));
  if (pole.lengthSq() < 1e-10) {
    pole.copy(up).addScaledVector(axis, -up.dot(axis));
    if (pole.lengthSq() < 1e-10) pole.set(axis.y, -axis.x, 0);
  }
  pole.normalize();
  const normal = kneeling
    ? poleForHeight(pole, axis, up, center, radius, bend.dot(up))
    : pole;
  const aimedKnee = center.addScaledVector(normal, radius);
  memo(state, thigh);
  memo(state, knee);
  memo(state, foot);
  pointJointAt(thigh, knee, aimedKnee);
  pointJointAt(knee, foot, origin.addScaledVector(axis, distance));
  foot.quaternion.copy(
    foot.parent
      .getWorldQuaternion(new Quaternion())
      .invert()
      .multiply(footOrientation),
  );
}

function modelHeight(model) {
  // Bind geometry gives the same percentage scale when the first sample is
  // a later animation frame or a clip is previewed in a different order.
  const inverse = model.matrixWorld.clone().invert();
  const transform = new Matrix4();
  const meshBounds = new Box3();
  const bounds = new Box3();
  model.traverse((node) => {
    const positions = node.geometry?.getAttribute("position");
    if (!node.isMesh || !positions?.count) return;
    transform.multiplyMatrices(inverse, node.matrixWorld);
    bounds.union(
      meshBounds.setFromBufferAttribute(positions).applyMatrix4(transform),
    );
  });
  return Math.max(0.001, bounds.getSize(new Vector3()).y);
}

function adjustmentJoint(state, path, adjustment) {
  const joint = state.bones.get(path)?.joint;
  if (!joint) return null;
  if (adjustment === "hipRise" && joint === state.hip) return { joint };
  if (adjustment !== "kneeOpening") return null;
  const leg = state.legs.find(({ knee, thigh }) => knee === joint && thigh);
  return leg ? { joint, leg } : null;
}

export function canDragPoseJoint(item, path, adjustment) {
  return !!item && !!adjustmentJoint(stateFor(item), path, adjustment);
}

export function jointAdjustmentGuide(item, path, adjustment) {
  const state = stateFor(item);
  const target = adjustmentJoint(state, path, adjustment);
  if (!target) return null;
  const { joint, leg } = target;
  const { model } = item;
  model.updateWorldMatrix(true, true);
  const point = joint.getWorldPosition(new Vector3());
  const up = new Vector3(0, 1, 0).transformDirection(model.matrixWorld);
  if (adjustment === "hipRise") {
    const scale = new Vector3().setFromMatrixScale(model.matrixWorld).y || 1;
    state.height ??= modelHeight(model);
    return { point, change: up.multiplyScalar((state.height * scale) / 100) };
  }
  const across = new Vector3(1, 0, 0).transformDirection(model.matrixWorld);
  const middle = state.hip
    ? model.worldToLocal(state.hip.getWorldPosition(new Vector3())).x
    : 0;
  const radial = point.clone().sub(leg.thigh.getWorldPosition(new Vector3()));
  const sideX =
    model.worldToLocal(leg.thigh.getWorldPosition(new Vector3())).x - middle;
  const outward = across.multiplyScalar(
    Math.abs(sideX) > 0.001 ? Math.sign(sideX) : leg.side === "left" ? 1 : -1,
  );
  const axis = radial.clone().normalize().cross(outward);
  const sideways = axis.dot(up);
  if (Math.abs(sideways) > 1e-4)
    axis.copy(up).multiplyScalar(Math.sign(sideways));
  const change = axis.normalize().cross(radial).multiplyScalar(radians);
  if (change.lengthSq() < 1e-10)
    change.copy(outward).multiplyScalar(radial.length() * radians);
  return { point, change };
}

function applyAdjustments(item, state, settings) {
  if (!settings || !Object.values(settings).some(Boolean)) return;
  const { model } = item;
  const { legs, hip } = state;
  model.updateWorldMatrix(true, true);
  const up = new Vector3(0, 1, 0).transformDirection(model.matrixWorld);
  const across = new Vector3(1, 0, 0).transformDirection(model.matrixWorld);
  const midX = hip
    ? model.worldToLocal(hip.getWorldPosition(new Vector3())).x
    : 0;
  for (const { side, thigh, knee, arm } of legs) {
    const reference = thigh || knee;
    const x = reference
      ? model.worldToLocal(reference.getWorldPosition(new Vector3())).x - midX
      : 0;
    const outward = across
      .clone()
      .multiplyScalar(
        Math.abs(x) > 0.001 ? Math.sign(x) : side === "left" ? 1 : -1,
      );
    if (thigh && settings.legSpread) {
      memo(state, thigh);
      turnToward(
        thigh,
        knee || thigh.children.find((node) => node.isBone),
        outward,
        settings.legSpread,
      );
    }
    if (thigh && knee && settings.kneeOpening) {
      memo(state, thigh);
      turnToward(thigh, knee, outward, settings.kneeOpening, {
        horizontalAxis: up,
      });
    }
    if (arm && settings.armRaise) {
      memo(state, arm);
      turnToward(
        arm,
        arm.children.find((node) => node.isBone),
        up,
        settings.armRaise,
        { fallback: outward },
      );
    }
  }
  if (hip && settings.hipRise) {
    const contacts = legs.map((leg) => plantedLeg(leg, up)).filter(Boolean);
    const scale = new Vector3().setFromMatrixScale(model.matrixWorld).y || 1;
    state.height ??= modelHeight(model);
    let lift = (state.height * scale * settings.hipRise) / 100;
    // Limit the lift to the reach of each planted leg instead of stretching bones.
    for (const { thigh, target, upper, lower } of contacts) {
      const relative = thigh.getWorldPosition(new Vector3()).sub(target);
      const vertical = relative.dot(up);
      const horizontalSquared = relative.lengthSq() - vertical ** 2;
      const reachable = Math.sqrt(
        Math.max(0, (upper + lower) ** 2 - horizontalSquared),
      );
      lift = Math.max(
        -reachable - vertical,
        Math.min(reachable - vertical, lift),
      );
    }
    memo(state, hip);
    moveInWorld(hip, up, lift);
    for (const leg of contacts) solvePlantedLeg(state, leg, up);
  }
}

export function evaluateModelPose(item, animate) {
  const pose = modelPoseFor(item);
  const previous = states.get(item);
  const hadOffsets = previous?.applied.size;
  if (previous) reset(previous);
  animate?.();
  if (item.kind !== "glb") return;
  if (!pose?.joints?.length && !pose?.adjustments) {
    if (hadOffsets) invalidateSkin(previous, false);
    return;
  }
  const state = previous || stateFor(item);
  applyAdjustments(item, state, pose.adjustments);
  for (const poseJoint of pose.joints || []) {
    const joint = state.bones.get(poseJoint.path)?.joint;
    if (!joint) continue;
    memo(state, joint);
    joint.position.add(new Vector3().fromArray(poseJoint.translation));
    joint.quaternion.multiply(rotationOf(poseJoint.rotation));
  }
  if (state.applied.size || hadOffsets)
    invalidateSkin(state, state.applied.size > 0);
}

export function setSkinBounds(mesh, source, active) {
  if (!mesh.isSkinnedMesh) return;
  let record = skinBounds.get(mesh);
  if (!record && active) {
    record = { original: mesh.frustumCulled, sources: new Set() };
    skinBounds.set(mesh, record);
  }
  if (record) {
    if (active) record.sources.add(source);
    else record.sources.delete(source);
    if (record.sources.size) mesh.frustumCulled = false;
    else {
      mesh.frustumCulled = record.original;
      skinBounds.delete(mesh);
    }
  }
  mesh.boundingBox = null;
  mesh.boundingSphere = null;
}

function invalidateSkin(state, active) {
  for (const mesh of state.skinned) setSkinBounds(mesh, "rig", active);
}

export function poseJoints(item) {
  return item?.kind === "glb"
    ? [...stateFor(item).bones].map(([path, { joint, side, group }]) => ({
        path,
        name: joint.name || `Bone ${path}`,
        side,
        group,
      }))
    : [];
}

export function pickPoseJoint(item, camera, rect, clientX, clientY) {
  if (!item || !camera || !rect?.width || !rect?.height) return null;
  item.node.updateWorldMatrix(true, true);
  camera.updateWorldMatrix(true, false);
  const point = new Vector3();
  const cursor = new Vector2(clientX - rect.left, clientY - rect.top);
  let bestDistance = 19 ** 2,
    best;
  for (const [path, { joint }] of stateFor(item).bones) {
    joint.getWorldPosition(point).project(camera);
    if (Math.abs(point.z) > 1) continue;
    const x = ((point.x + 1) / 2) * rect.width;
    const y = ((1 - point.y) / 2) * rect.height;
    const distance = (cursor.x - x) ** 2 + (cursor.y - y) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = path;
    }
  }
  return best ?? null;
}

export function poseJointPosition(item, path) {
  const joint = item && stateFor(item).bones.get(path)?.joint;
  return joint ? joint.getWorldPosition(new Vector3()) : null;
}

export function regionPoseTransform(regions) {
  const steps = [];
  const scratch = new Vector3();
  function deform(point, rest, output) {
    output.copy(point);
    for (const { influence, pivot, rotation, translation } of steps) {
      const blend = influence(rest);
      if (!blend) continue;
      scratch
        .copy(output)
        .sub(pivot)
        .applyQuaternion(rotation)
        .add(pivot)
        .add(translation);
      output.lerp(scratch, blend);
    }
    return output;
  }
  let maximum = 0;
  for (const row of regions) {
    const { size, falloff = 0.12 } = row.region;
    const box = partRegionBox(row.region);
    const pivot = new Vector3().fromArray(row.pivot);
    const old = pivot.clone();
    deform(old, old, pivot);
    maximum = Math.max(maximum, ...size);
    steps.push({
      influence: (rest) => partRegionWeight(rest, box, falloff, size),
      pivot,
      rotation: rotationOf(row.rotation),
      translation: new Vector3().fromArray(row.translation),
    });
  }
  return {
    deform,
    weight: (rest) =>
      steps.some(({ influence }) => influence(rest) > 0) ? 1 : 0,
    sampleStep: Math.max(1e-7, maximum * 0.00005),
  };
}

// Hooks for the IK contact pins (ik-pins.js): joints changed through these
// are restored before the next frame's animation like any pose offset.
export function rememberJoint(item, joint) {
  memo(stateFor(item), joint);
}
export function markPosed(item) {
  const state = stateFor(item);
  if (state.applied.size) invalidateSkin(state, true);
}
export function animatedQuaternion(item, joint) {
  return states.get(item)?.applied.get(joint)?.quaternion ?? joint.quaternion;
}
export function jointPath(item, joint) {
  for (const [path, row] of stateFor(item).bones) if (row.joint === joint) return path;
  return null;
}
