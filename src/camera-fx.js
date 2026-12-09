import { Box3, Vector3 } from "three";

import {
  cameraFxPresets,
  durationMin,
  durationMax,
  validateCameraFx,
} from "./camera-fx-data.js";
export {
  cameraFxPresets,
  validateCameraFx,
  remapCameraFx,
} from "./camera-fx-data.js";

const presets = new Map(cameraFxPresets.map((preset) => [preset.id, preset]));
const defaultFlashes = 4;
const minFlashSpacing = 0.7;
const fullCircle = Math.PI * 2;
const radians = Math.PI / 180;
const up = new Vector3(0, 1, 0);
// The stock interior shells are 7.2 m by 5.8 m with a 2.96 m ceiling.
// Keep the lens away from trim and above the floor.
const indoorBounds = new Box3(
  new Vector3(-3.35, 0.16, -2.67),
  new Vector3(3.35, 2.75, 2.67),
);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const lerp = (start, end, amount) => start + (end - start) * amount;
const ease = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

export function cameraFxReducedMotion() {
  return (
    globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ??
    false
  );
}

const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (character) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        character
      ],
  );

function options(items, value) {
  return items
    .map(
      ([id, name]) =>
        '<option value="' +
        escape(id) +
        '"' +
        (value === id ? " selected" : "") +
        ">" +
        escape(name) +
        "</option>",
    )
    .join("");
}

export function cameraFxMarkup(scene, selectedId) {
  const fx = scene.cameraFx;
  const items = scene.objects ?? [];
  const targetId =
    fx?.targetId ??
    items.find(({ id }) => id === selectedId)?.id ??
    items[0]?.id;
  return (
    "<div data-camera-fx>" +
    '<label class="vnField">Chuyển động khi vào Game scene' +
    '<select data-fx-kind aria-label="Chuyển động camera"' +
    (items.length ? "" : " disabled") +
    ">" +
    options(
      [["", "Tắt"], ...cameraFxPresets.map(({ id, label }) => [id, label])],
      fx?.kind ?? "",
    ) +
    "</select></label><div data-fx-settings" +
    (fx ? "" : " hidden") +
    ">" +
    '<label class="vnField">Đối tượng camera hướng tới<select data-fx-target aria-label="Đối tượng camera">' +
    options(
      items.map(({ id, name }) => [id, name]),
      targetId,
    ) +
    "</select></label>" +
    '<label class="vnField">Thời lượng (giây)<input data-fx-seconds aria-label="Thời lượng camera (giây)" type="number" min="' +
    durationMin +
    '" max="' +
    durationMax +
    '" step="any" value="' +
    escape(fx?.seconds ?? 4) +
    '"></label>' +
    '<label class="vnField" data-fx-flash-row' +
    (fx?.kind === "paparazzi" ? "" : " hidden") +
    '>Số lần chớp máy ảnh<input data-fx-flashes aria-label="Số lần chớp máy ảnh" type="number" min="1" max="6" step="1" value="' +
    escape(fx?.flashes ?? defaultFlashes) +
    '"></label>' +
    '<div class="row"><button type="button" class="outline" data-fx-preview>Xem thử camera</button>' +
    '<button type="button" class="textbtn" data-fx-skip>Dừng xem thử</button></div></div></div>'
  );
}

export function bindCameraFx(
  parent,
  scene,
  { selectedId, save, preview, skip } = {},
) {
  const root = parent?.matches?.("[data-camera-fx]")
    ? parent
    : parent?.querySelector("[data-camera-fx]");
  if (!root) return;
  const get = (name) => root.querySelector("[data-fx-" + name + "]");
  const kind = get("kind");
  const target = get("target");
  const seconds = get("seconds");
  const flashes = get("flashes");
  const sync = () => {
    get("settings").hidden = !kind.value;
    get("flash-row").hidden = kind.value !== "paparazzi";
  };
  function saveFx() {
    let next;
    if (kind.value) {
      if (
        !target.value ||
        !seconds.reportValidity() ||
        (kind.value === "paparazzi" && !flashes.reportValidity())
      )
        return false;
      next = {
        kind: kind.value,
        targetId: target.value,
        seconds: seconds.valueAsNumber,
        ...(kind.value === "paparazzi"
          ? { flashes: flashes.valueAsNumber }
          : {}),
      };
    }
    const prior = scene.cameraFx;
    if (
      next?.kind !== prior?.kind ||
      next?.targetId !== prior?.targetId ||
      next?.seconds !== prior?.seconds ||
      next?.flashes !== prior?.flashes
    ) {
      if (next) scene.cameraFx = next;
      else delete scene.cameraFx;
      save?.();
    }
    return true;
  }
  kind.onchange = () => {
    skip?.();
    if (kind.value) {
      seconds.value = presets.get(kind.value).seconds;
      if (!scene.cameraFx && scene.objects.some(({ id }) => id === selectedId))
        target.value = selectedId;
    }
    sync();
    saveFx();
  };
  target.onchange =
    seconds.onchange =
    flashes.onchange =
      () => {
        skip?.();
        saveFx();
      };
  seconds.required = flashes.required = true;
  get("preview").onclick = () => {
    if (saveFx()) preview?.();
  };
  get("skip").onclick = () => skip?.();
  sync();
}

function positiveRoomDistance(target, direction, room) {
  if (!room) return Infinity;
  let distance = Infinity;
  for (const axis of ["x", "y", "z"]) {
    const value = direction[axis];
    if (Math.abs(value) > 1e-7)
      distance = Math.min(
        distance,
        ((value > 0 ? room.max[axis] : room.min[axis]) - target[axis]) / value,
      );
  }
  return Math.max(0, distance);
}

function cameraAxes(direction) {
  const right = new Vector3().crossVectors(up, direction).normalize();
  return [right, new Vector3().crossVectors(direction, right)];
}

function distanceToFit(corners, target, direction, fov, aspect, zoom) {
  const [right, vertical] = cameraAxes(direction);
  const halfHeight = Math.tan((fov * radians) / 2) / zoom;
  const halfWidth = halfHeight * aspect;
  let distance = 0.35;
  for (const corner of corners) {
    const relative = corner.clone().sub(target);
    distance = Math.max(
      distance,
      relative.dot(direction) +
        Math.max(
          Math.abs(relative.dot(right)) / (0.86 * halfWidth),
          Math.abs(relative.dot(vertical)) / (0.86 * halfHeight),
        ),
    );
  }
  return distance + 0.08;
}

function widenToFit(
  corners,
  target,
  direction,
  distance,
  aspect,
  zoom,
  baseFov,
) {
  const [right, vertical] = cameraAxes(direction);
  let tangent = 0;
  for (const corner of corners) {
    const relative = corner.clone().sub(target);
    const depth = Math.max(0.055, distance - relative.dot(direction));
    tangent = Math.max(
      tangent,
      (Math.max(
        Math.abs(relative.dot(right)) / aspect,
        Math.abs(relative.dot(vertical)),
      ) *
        zoom) /
        (0.86 * depth),
    );
  }
  return clamp((2 * Math.atan(tangent)) / radians, baseFov, 110);
}

export function createCameraFxSampler({
  box,
  authored,
  aspect = 1,
  zoom = 1,
  room,
  door,
}) {
  const center = box.getCenter(new Vector3());
  const size = box.getSize(new Vector3());
  const corners = [];
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z])
        corners.push(new Vector3(x, y, z));
  const baseEye = new Vector3().fromArray(authored.eye);
  const baseTarget = new Vector3().fromArray(authored.target);
  const baseLens = authored.fov ?? 35;
  if (room) baseEye.clamp(room.min, room.max);
  const targetBounds = room?.clone().expandByScalar(-0.1);
  const azimuth = Math.atan2(baseEye.x - center.x, baseEye.z - center.z);
  const lens = clamp(baseLens, 36, 65);
  const height = Math.max(0.25, size.y);
  const low = center.y - height * 0.4;
  const high = center.y + height * 0.4;
  const footing = Math.max(0.28, Math.max(size.x, size.z));
  const scanDistance = Math.max(0.66, footing * 1.38, height * 0.57);
  const aspectRatio = Math.max(0.2, aspect);

  function anglePose(target, movement, pitch, distance, fit = 0) {
    const direction = new Vector3(
      Math.sin(azimuth + movement) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(azimuth + movement) * Math.cos(pitch),
    );
    if (targetBounds) target.clamp(targetBounds.min, targetBounds.max);
    const fitDistance = fit
      ? distanceToFit(corners, target, direction, lens, aspectRatio, zoom)
      : 0;
    const wanted = fit ? lerp(distance, fitDistance, fit) : distance;
    const radius = Math.min(
      wanted,
      positiveRoomDistance(target, direction, room),
    );
    const fov =
      fit && radius + 0.01 < wanted
        ? lerp(
            lens,
            widenToFit(
              corners,
              target,
              direction,
              radius,
              aspectRatio,
              zoom,
              lens,
            ),
            fit,
          )
        : lens;
    return {
      eye: target.clone().addScaledVector(direction, radius),
      target,
      fov,
    };
  }

  const at = (y) => new Vector3(center.x, y, center.z);
  function scan(progress, descending) {
    const fraction = descending ? 1 - progress : progress;
    return anglePose(
      at(lerp(low, high, fraction)),
      0,
      lerp(-0.08, 0.03, fraction),
      scanDistance,
    );
  }

  function intro(progress) {
    const join = scan(0, false);
    if (progress >= 0.45) return scan(ease((progress - 0.45) / 0.55), false);
    const start =
      door?.clone() ?? (room ? new Vector3(3.1, 1.62, 0) : baseEye.clone());
    if (room) start.clamp(room.min, room.max);
    const approach = ease(progress / 0.45);
    return {
      eye: start.lerp(join.eye, approach),
      target: center.clone().lerp(join.target, approach),
      fov: lerp(baseLens, join.fov, approach),
    };
  }

  return (kind, progress) => {
    const time = clamp(progress, 0, 1);
    const beat = Math.min(1, time / 0.86);
    const ramp = ease(beat);
    let pose;
    switch (kind) {
      case "door-scan":
        pose = intro(beat);
        break;
      case "bottom-up":
        pose = scan(ramp, false);
        break;
      case "top-down":
        pose = scan(ramp, true);
        break;
      case "descending-orbit":
        pose = anglePose(
          at(lerp(high, low, ramp)),
          fullCircle * ramp,
          lerp(0.63, -0.13, ramp),
          scanDistance * 1.4,
          0.22,
        );
        break;
      case "zoom-orbit": {
        const inwards = ease(beat / 0.21);
        const outwards = ease((beat - 0.76) / 0.24);
        const close = inwards * (1 - outwards);
        const spin = ease((beat - 0.21) / 0.55) * fullCircle;
        pose = anglePose(
          at(center.y + height * close * 0.12),
          spin,
          0.06 + close * 0.05,
          scanDistance * 0.85,
          1 - close,
        );
        break;
      }
      default:
        pose = anglePose(
          at(center.y + height * 0.08),
          fullCircle * ramp,
          0.11 + 0.06 * Math.sin(ramp * fullCircle),
          scanDistance,
          0.64,
        );
    }
    const settle = ease((time - 0.86) / 0.14);
    if (settle > 0) {
      pose.eye.lerp(baseEye, settle);
      pose.target.lerp(baseTarget, settle);
      pose.fov = lerp(pose.fov, baseLens, settle);
    }
    return pose;
  };
}

export function cameraFxFlashOpacity(
  elapsed,
  seconds,
  desired = defaultFlashes,
) {
  const span = Math.max(0, seconds - 0.55);
  const count = Math.min(desired, 1 + Math.floor(span / minFlashSpacing));
  for (let i = 0; i < count; i++) {
    const center = count > 1 ? 0.25 + (i * span) / (count - 1) : seconds / 2;
    const width = Math.abs(elapsed - center) / 0.14;
    if (width < 1) return 0.17 * Math.cos((width * Math.PI) / 2) ** 2;
  }
  return 0;
}

function findDoor(world, assets, room) {
  if (!room) return undefined;
  const assetById = new Map((assets ?? []).map((asset) => [asset.id, asset]));
  const door = [...world.items.values()].find(({ o }) => {
    if (!o || o.visible === false) return false;
    const asset = assetById.get(o.asset);
    return (
      (asset?.interiorModel || asset?.kind)?.split("/")[1] === "door" ||
      /(cửa ra vào|cánh cửa|front door|entry door)/i.test(o.name ?? "")
    );
  });
  if (!door) return undefined;
  const bounds = new Box3().setFromObject(door.node);
  if (bounds.isEmpty()) return undefined;
  const threshold = bounds.getCenter(new Vector3());
  const inward = room.getCenter(new Vector3()).sub(threshold);
  inward.y = 0;
  threshold.addScaledVector(inward.normalize(), 0.44);
  threshold.y = 1.62;
  return threshold.clamp(room.min, room.max);
}

function createFlash(host) {
  const flash = host?.ownerDocument?.createElement("div");
  if (!flash) return null;
  flash.setAttribute("aria-hidden", "true");
  flash.className = "camera-fx-flash";
  Object.assign(flash.style, {
    position: "absolute",
    inset: "0",
    pointerEvents: "none",
    background: "#fff6e7",
    opacity: "0",
    zIndex: "1",
  });
  host.append(flash);
  return flash;
}

export class CameraFx {
  get active() {
    return !!this.run;
  }
  start(world, scene, { assets, onFinish } = {}) {
    this.stop();
    if (!world || !scene?.cameraFx || cameraFxReducedMotion()) return false;
    let fx;
    try {
      fx = validateCameraFx(scene);
    } catch {
      return false;
    }
    const object = world.items.get(fx.targetId);
    if (
      !object?.node ||
      object.node.visible === false ||
      object.o?.visible === false
    )
      return false;
    const box = new Box3().setFromObject(object.node);
    if (box.isEmpty() || ![...box.min, ...box.max].every(Number.isFinite))
      return false;
    const current = world.cameraPose?.() ?? {
      eye: world.cam.position.toArray(),
      target: world.orbit.target.toArray(),
      fov: world.cam.fov,
    };
    const authored = { ...current, ...scene.camera };
    const interior = world.interior ?? !!scene.interiorTemplate;
    const room = interior
      ? (world.cameraFxRoomBounds ?? indoorBounds)
      : undefined;
    this.run = {
      world,
      fx,
      authored,
      interior,
      locked: !!world.fixed,
      enabled: world.orbit.enabled,
      transformEnabled: world.transform?.enabled,
      elapsed: 0,
      sample: createCameraFxSampler({
        box,
        authored,
        room,
        door: findDoor(world, assets, room),
        aspect: world.cam.aspect,
        zoom: world.cam.zoom,
      }),
      flash: fx.kind === "paparazzi" ? createFlash(world.host) : null,
      onFinish,
    };
    world.orbit.enabled = false;
    if (world.transform) world.transform.enabled = false;
    this.update(0);
    return true;
  }
  update(deltaSeconds) {
    const run = this.run;
    if (!run) return false;
    if (cameraFxReducedMotion()) {
      this.stop();
      return false;
    }
    run.elapsed = Math.min(
      run.fx.seconds,
      run.elapsed +
        (Number.isFinite(deltaSeconds) ? Math.max(0, deltaSeconds) : 0),
    );
    const pose = run.sample(run.fx.kind, run.elapsed / run.fx.seconds);
    const { cam, orbit } = run.world;
    cam.position.copy(pose.eye);
    cam.lookAt(pose.target);
    cam.fov = pose.fov;
    cam.updateProjectionMatrix();
    orbit.target.copy(pose.target);
    if (run.flash)
      run.flash.style.opacity = String(
        cameraFxFlashOpacity(run.elapsed, run.fx.seconds, run.fx.flashes),
      );
    if (run.elapsed >= run.fx.seconds) {
      this.stop();
      return false;
    }
    return true;
  }
  stop({ restore = true } = {}) {
    const run = this.run;
    if (!run) return false;
    this.run = null;
    run.flash?.remove();
    if (restore)
      run.world.restoreCamera(run.authored, {
        locked: run.locked,
        interior: run.interior,
      });
    run.world.orbit.enabled = run.enabled;
    if (run.world.transform) run.world.transform.enabled = run.transformEnabled;
    run.onFinish?.();
    return true;
  }
}
