// Soft bodies and touch zones inside the scene World.
//
// - Builds a SoftBodyRig for every GLB object whose asset has soft regions
//   (asset.softBody.regions, set in the Asset editor) or whose scene runs a
//   "touch" interaction with zones that ask for a soft effect.
// - Steps every rig right before the scene renders.
// - In play mode, lets the player tap or drag configured zones on the actor:
//   a tap flicks the surface, a drag grabs cloth or hair with the finger, and
//   the scene interaction is told which zone was touched.
import * as T from "three";
import { boxOf, resolveRegionBox, restBounds, restVertices, SoftBodyRig } from "./soft-body.js";

const installed = Symbol("soft bodies installed");
const TAP_PIXELS = 8;

export function touchZoneRegions(scene, objectId) {
  const data = scene?.interaction;
  if (data?.type !== "touch" || data.actorId !== objectId) return [];
  return (data.zones || [])
    .filter((zone) => zone.soft && Array.isArray(zone.center) && Array.isArray(zone.size))
    .map((zone) => ({
      id: "zone-" + zone.id,
      name: zone.label,
      type: zone.soft,
      space: zone.space === "model" ? "model" : "bounds",
      center: zone.center,
      size: zone.size,
      ...(zone.colorFrom ? { colorFrom: zone.colorFrom } : {}),
      ...(zone.softSettings || {}),
    }));
}

function regionsFor(item, scene) {
  return [...(item.asset?.softBody?.regions || []), ...touchZoneRegions(scene, item.o.id)];
}

function boundsFor(item) {
  if (item.softRig?.bounds) return item.softRig.bounds;
  if (item.softBounds?.model !== item.model) item.softBounds = { model: item.model, box: restBounds(restVertices(item.model)) };
  return item.softBounds.box;
}

// Which zone of `zones` contains the model-space point (smallest one wins).
export function zoneAtPoint(zones, local, bounds, regions = [], coversPainted) {
  let best = null, volume = Infinity;
  for (const zone of zones) {
    const source = zone.regionId
      ? regions.find(({ id }) => id === zone.regionId)
      : { ...zone, space: zone.space === "model" ? "model" : "bounds" };
    if (!Array.isArray(source?.center) || !Array.isArray(source?.size)) continue;
    if (source.strokes && coversPainted && !coversPainted(source.id)) continue;
    const resolved = resolveRegionBox(source, bounds);
    const box = boxOf(resolved).expandByScalar(Math.max(...resolved.size) * 0.08);
    if (!box.containsPoint(local)) continue;
    const size = resolved.size[0] * resolved.size[1] * resolved.size[2];
    if (size < volume) [best, volume] = [zone, size];
  }
  return best;
}

function rebuild(world) {
  for (const item of world.items.values()) {
    item.softRig?.dispose();
    item.softRig = null;
    if (item.kind !== "glb" || !item.model) continue;
    const regions = regionsFor(item, world.softScene);
    if (!regions.length) continue;
    try {
      const rig = new SoftBodyRig(item.model, regions);
      if (rig.active) item.softRig = rig;
      else rig.dispose();
    } catch (cause) {
      console.warn("Soft body", cause);
    }
  }
}

function stepAll(world) {
  const now = performance.now();
  const dt = world.softClock ? Math.min(0.1, (now - world.softClock) / 1000) : 0;
  world.softClock = now;
  if (!dt) return;
  for (const item of world.items.values()) if (item.softRig && item.o.visible) item.softRig.step(dt);
}

function hand(world) {
  if (world.softHand?.isConnected) return world.softHand;
  const node = document.createElement("div");
  node.className = "soft-hand";
  node.setAttribute("aria-hidden", "true");
  node.hidden = true;
  world.host.append(node);
  world.softHand = node;
  return node;
}

function showHand(world, e, state) {
  const node = hand(world);
  const rect = world.host.getBoundingClientRect();
  node.hidden = !state;
  node.dataset.state = state || "";
  node.textContent = state === "grab" ? "✊" : "👆";
  node.style.left = e.clientX - rect.left + "px";
  node.style.top = e.clientY - rect.top + "px";
}

function pick(world, e) {
  const touch = world.touchZones;
  if (!touch || !world.playMode) return null;
  const item = world.items.get(touch.actorId);
  if (!item?.o.visible) return null;
  world.root.updateMatrixWorld(true);
  world.pointer(e);
  const hit = world.ray.intersectObject(item.model, true).find((candidate) => {
    if (!candidate.face) return false;
    for (let object = candidate.object; object && object !== item.model.parent; object = object.parent)
      if (!object.visible || object.userData.softIgnore) return false;
    return true;
  });
  if (!hit) return null;
  const local = item.model.worldToLocal(hit.point.clone());
  const zone = zoneAtPoint(touch.zones || [], local, boundsFor(item), item.asset?.softBody?.regions, (id) => item.softRig?.coversHit(id, hit));
  return zone ? { item, zone, hit, point: hit.point.clone() } : null;
}

function wirePointer(world) {
  const canvas = world.renderer.domElement;
  let gesture = null;
  let hoverAt = 0;
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (gesture || (e.pointerType === "mouse" && e.button !== 0)) return;
      const found = pick(world, e);
      if (!found) return;
      // Keep the camera still while a finger is on the character.
      e.stopImmediatePropagation();
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      const normal = world.cam.getWorldDirection(new T.Vector3()).negate();
      gesture = {
        ...found,
        id: e.pointerId,
        start: [e.clientX, e.clientY],
        moved: false,
        plane: new T.Plane().setFromNormalAndCoplanarPoint(normal, found.point),
        grabbing: found.zone.effect === "grab" && !!found.item.softRig?.grab(found.point.toArray(), found.hit),
      };
      world.orbitWasEnabled = world.orbit.enabled;
      world.orbit.enabled = false;
      showHand(world, e, found.zone.effect === "grab" ? "grab" : "poke");
    },
    { capture: true },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!gesture) {
        // Desktop hover hint, throttled.
        if (e.pointerType !== "mouse" || !world.touchZones || !world.playMode) return;
        const now = performance.now();
        if (now - hoverAt < 90) return;
        hoverAt = now;
        const found = pick(world, e);
        canvas.style.cursor = found ? (found.zone.effect === "grab" ? "grab" : "pointer") : "";
        return;
      }
      if (e.pointerId !== gesture.id) return;
      e.stopImmediatePropagation();
      if (Math.hypot(e.clientX - gesture.start[0], e.clientY - gesture.start[1]) > TAP_PIXELS) gesture.moved = true;
      showHand(world, e, gesture.zone.effect === "grab" ? "grab" : "poke");
      if (!gesture.grabbing) return;
      world.pointer(e);
      const target = new T.Vector3();
      if (!world.ray.ray.intersectPlane(gesture.plane, target)) return;
      // Cloth stretches, it does not follow the hand across the room.
      const limit = gesture.item.softRig.grabbed?.radius * gesture.item.softRig.worldScale() * 0.6 || 0.15;
      const pull = target.sub(gesture.point);
      if (pull.length() > limit) pull.setLength(limit);
      gesture.item.softRig.drag(gesture.point.clone().add(pull).toArray());
    },
    { capture: true },
  );
  const finish = (e, cancelled = false) => {
    if (!gesture || e.pointerId !== gesture.id) return;
    e.stopImmediatePropagation();
    const { item, zone, hit, point, moved } = gesture;
    item.softRig?.release();
    if (!cancelled && (!moved || zone.effect !== "grab")) {
      world.pointer(e);
      const push = world.ray.ray.direction.clone().multiplyScalar(zone.effect === "grab" ? 0.8 : 1.6);
      push.y += 0.25;
      item.softRig?.poke(point.toArray(), push.toArray(), hit);
    }
    world.orbit.enabled = world.orbitWasEnabled ?? world.orbit.enabled;
    canvas.releasePointerCapture?.(e.pointerId);
    showHand(world, e, null);
    gesture = null;
    if (!cancelled) world.touchZones?.onTouch?.({ zoneId: zone.id, kind: moved ? "drag" : "tap", objectId: item.o.id });
  };
  canvas.addEventListener("pointerup", (e) => finish(e), { capture: true });
  canvas.addEventListener("pointercancel", (e) => finish(e, true), { capture: true });
}

export function installSoftBodies(World) {
  const prototype = World.prototype;
  if (prototype[installed]) return;
  Object.defineProperty(prototype, installed, { value: true });
  const { populate } = prototype;
  Object.assign(prototype, {
    async populate(scene, ...rest) {
      this.softScene = scene;
      const revision = this.softRevision = (this.softRevision || 0) + 1;
      for (const item of this.items.values()) item.softRig?.dispose();
      const result = await populate.call(this, scene, ...rest);
      if (revision !== this.softRevision) return result;
      if (!this.softWired) {
        this.softWired = true;
        const previous = this.scene.onBeforeRender;
        this.scene.onBeforeRender = (...args) => {
          previous?.apply(this.scene, args);
          stepAll(this);
        };
        wirePointer(this);
      }
      rebuild(this);
      return result;
    },
    rebuildSoftBodies() {
      rebuild(this);
    },
    setTouchZones(spec) {
      this.touchZones = spec || null;
      if (!spec) this.renderer.domElement.style.cursor = "";
    },
    softRigOf(id) {
      return this.items.get(id)?.softRig || null;
    },
  });
}
