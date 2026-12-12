import {
  Box3,
  Box3Helper,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Plane,
  Raycaster,
  SkinnedMesh,
  Vector2,
  Vector3,
} from "three";
import { partRegionWeights } from "./part-region-weight.js";

const axisNames = ["X", "Y", "Z"];
const fallbackDirections = [
  new Vector2(1, 0),
  new Vector2(0, -1),
  new Vector2(-0.7, 0.7),
];
const centerControl = -1;

export function movePartRegion(region, axis, delta, minimumSize) {
  const next = {
    ...region,
    center: [...region.center],
    size: [...region.size],
  };
  if (axis === centerControl) {
    next.center = next.center.map((value, index) => value + delta[index]);
  } else {
    next.size[axis] = Math.max(minimumSize, next.size[axis] + delta);
    next.center[axis] += (next.size[axis] - region.size[axis]) / 2;
  }
  return next;
}

function tintGeometry(mesh, weights) {
  const source = mesh.geometry;
  const geometry = new BufferGeometry();
  for (const [key, value] of Object.entries(source.attributes))
    geometry.setAttribute(key, value);
  geometry.setIndex(source.index);
  geometry.setDrawRange(source.drawRange.start, source.drawRange.count);
  geometry.morphAttributes = source.morphAttributes;
  geometry.morphTargetsRelative = source.morphTargetsRelative;
  geometry.setAttribute(
    "partWeight",
    new BufferAttribute(weights, 1).setUsage(DynamicDrawUsage),
  );
  return geometry;
}

function surfaceFor(mesh, geometry, material) {
  const overlay = mesh.isSkinnedMesh
    ? new SkinnedMesh(geometry, material)
    : mesh.isInstancedMesh
      ? new InstancedMesh(geometry, material, mesh.count)
      : new Mesh(geometry, material);
  if (mesh.isSkinnedMesh) overlay.bind(mesh.skeleton, mesh.bindMatrix);
  if (mesh.isInstancedMesh) overlay.instanceMatrix = mesh.instanceMatrix;
  overlay.morphTargetInfluences = mesh.morphTargetInfluences;
  overlay.matrixAutoUpdate = false;
  overlay.frustumCulled = false;
  overlay.renderOrder = 3;
  return overlay;
}

function surfaceMaterial() {
  const material = new MeshBasicMaterial({
    color: 0x47f3ff,
    opacity: 0.64,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -3,
    toneMapped: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "attribute float partWeight; varying float vPartWeight;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvPartWeight = partWeight;",
      );
    shader.fragmentShader =
      "varying float vPartWeight;\n" +
      shader.fragmentShader.replace(
        "#include <alphatest_fragment>",
        "diffuseColor.a *= vPartWeight; if (diffuseColor.a < 0.002) discard;\n#include <alphatest_fragment>",
      );
  };
  return material;
}

function nearestVertex(positions, center) {
  const target = new Vector3().fromArray(center);
  const vertex = new Vector3();
  let nearest = 0,
    minimum = Infinity;
  for (let index = 0; index < positions.count; index++) {
    const distance = vertex
      .fromBufferAttribute(positions, index)
      .distanceToSquared(target);
    if (distance < minimum) {
      nearest = index;
      minimum = distance;
    }
  }
  return nearest;
}

export class PartRegionPreview {
  constructor(world) {
    this.world = world;
    this.layer = new Group();
    world.scene.add(this.layer);
    this.material = surfaceMaterial();
    this.frameMatrix = new Matrix4();
    this.skinMatrix = new Matrix4();
    this.origin = new Vector3();
    this.basis = [new Vector3(), new Vector3(), new Vector3()];
    this.boxLayer = new Group();
    this.boxLayer.matrixAutoUpdate = false;
    this.box = new Box3Helper(new Box3(), 0x9af8ff);
    this.box.material.transparent = true;
    this.box.material.opacity = 0.74;
    this.box.material.depthTest = false;
    this.box.renderOrder = 4;
    this.boxLayer.add(this.box);
    this.layer.add(this.boxLayer);
    this.handles = document.createElement("div");
    this.handles.className = "part-region-handles";
    world.host.append(this.handles);
    this.controls = [centerControl, 0, 1, 2].map((axis) =>
      this.makeHandle(axis),
    );
    this.displayHandles(false);
  }

  makeHandle(axis) {
    const button = document.createElement("button");
    const name =
      axis === centerControl ? "Kéo tâm vùng" : "Kéo cạnh " + axisNames[axis];
    button.type = "button";
    button.className = "part-region-handle";
    button.dataset.partRegionHandle =
      axis === centerControl ? "center" : axisNames[axis].toLowerCase();
    button.textContent = axis === centerControl ? "✥" : axisNames[axis];
    button.title = name;
    button.setAttribute("aria-label", name);
    button.addEventListener("pointerdown", (event) =>
      this.startDrag(event, axis),
    );
    button.addEventListener("pointermove", (event) => this.moveDrag(event));
    button.addEventListener("pointerup", (event) => this.endDrag(event));
    button.addEventListener("pointercancel", (event) =>
      this.endDrag(event, true),
    );
    button.addEventListener("lostpointercapture", (event) =>
      this.endDrag(event, true),
    );
    button.addEventListener("keydown", (event) => this.keyboard(event, axis));
    this.handles.append(button);
    return button;
  }

  displayHandles(visible) {
    this.handles.hidden = !visible;
    this.boxLayer.visible = visible;
  }

  discardSurface() {
    this.surface?.removeFromParent();
    this.surface?.geometry.dispose();
    this.surface = null;
  }

  update({ mesh, restPositions } = {}, region, options = {}) {
    const sourceChanged = mesh !== this.mesh || mesh?.geometry !== this.source;
    const restChanged = restPositions !== this.restPositions;
    const key = region ? JSON.stringify(region) : "";
    const regionChanged = key !== this.regionKey;
    this.source = mesh?.geometry;
    this.restPositions = restPositions;
    this.mesh = mesh;
    this.region = region;
    this.regionKey = key;
    this.options = options;
    this.material.opacity = region ? 0.64 : 0.26;
    if (regionChanged || restChanged) {
      this.skinAnchor =
        mesh?.isSkinnedMesh && region
          ? nearestVertex(restPositions, region.center)
          : null;
    }
    if (sourceChanged) {
      this.discardSurface();
      if (mesh) {
        const geometry = tintGeometry(
          mesh,
          partRegionWeights(restPositions, region, undefined, mesh.geometry),
        );
        this.surface = surfaceFor(mesh, geometry, this.material);
        this.layer.add(this.surface);
      }
    } else if (this.surface && (regionChanged || restChanged)) {
      const weights = this.surface.geometry.getAttribute("partWeight");
      partRegionWeights(restPositions, region, weights.array, mesh.geometry);
      weights.needsUpdate = true;
    }
    if (region && regionChanged) {
      this.box.box.setFromCenterAndSize(
        new Vector3().fromArray(region.center),
        new Vector3().fromArray(region.size),
      );
    }
    this.displayHandles(!!(mesh && region && options.onChange));
    this.frame();
  }

  updateFrameMatrix() {
    this.frameMatrix.copy(this.mesh.matrixWorld);
    if (this.skinAnchor == null) return;
    // Follow the bones nearest the rest-space center. The surface itself uses every vertex's weights.
    this.mesh.applyBoneTransform(this.skinAnchor, this.origin.set(0, 0, 0));
    this.basis.forEach((vector, axis) => {
      vector.set(0, 0, 0).setComponent(axis, 1);
      this.mesh.applyBoneTransform(this.skinAnchor, vector).sub(this.origin);
    });
    this.skinMatrix.makeBasis(...this.basis).setPosition(this.origin);
    this.frameMatrix.multiply(this.skinMatrix);
  }

  frame() {
    if (!this.mesh) return;
    this.mesh.updateWorldMatrix(true, false);
    this.surface.matrix.copy(this.mesh.matrixWorld);
    this.surface.matrixWorldNeedsUpdate = true;
    this.surface.visible = this.mesh.visible;
    if (!this.region || this.handles.hidden) return;
    this.updateFrameMatrix();
    this.boxLayer.matrix.copy(this.frameMatrix);
    this.boxLayer.matrixWorldNeedsUpdate = true;
    this.world.cam.updateWorldMatrix(true, false);
    const rect = this.world.host.getBoundingClientRect();
    const placed = [];
    this.controls.forEach((button, index) => {
      const axis = index - 1;
      const local = this.anchor(axis, this.region);
      const point = this.project(local, this.frameMatrix, rect);
      const hidden =
        point.z < -1 ||
        point.z > 1 ||
        point.x < 0 ||
        point.x > rect.width ||
        point.y < 0 ||
        point.y > rect.height;
      button.hidden = hidden;
      if (hidden) return;
      if (
        axis !== centerControl &&
        placed.some(
          (other) => Math.hypot(other.x - point.x, other.y - point.y) < 27,
        )
      ) {
        const offset = fallbackDirections[axis];
        point.addScaledVector(offset, 30);
      }
      placed.push(point);
      button.style.left =
        Math.max(14, Math.min(rect.width - 14, point.x)) + "px";
      button.style.top =
        Math.max(14, Math.min(rect.height - 14, point.y)) + "px";
    });
  }

  anchor(axis, region) {
    const point = new Vector3().fromArray(region.center);
    if (axis !== centerControl)
      point.setComponent(axis, region.center[axis] + region.size[axis] / 2);
    return point;
  }

  project(local, matrix, rect) {
    const projected = local
      .clone()
      .applyMatrix4(matrix)
      .project(this.world.cam);
    return projected.set(
      ((projected.x + 1) * rect.width) / 2,
      ((1 - projected.y) * rect.height) / 2,
      projected.z,
    );
  }

  planePoint(x, y, { rect, plane, inverse }) {
    const ray = new Raycaster();
    ray.setFromCamera(
      new Vector2(
        (2 * (x - rect.left)) / rect.width - 1,
        1 - (2 * (y - rect.top)) / rect.height,
      ),
      this.world.cam,
    );
    return ray.ray.intersectPlane(plane, new Vector3())?.applyMatrix4(inverse);
  }

  startDrag(event, axis) {
    if (event.button !== 0 || this.drag || !this.region) return;
    const { region, world } = this;
    const rect = world.host.getBoundingClientRect();
    const matrix = this.frameMatrix.clone();
    if (axis === centerControl && Math.abs(matrix.determinant()) < 1e-12)
      return;
    const inverse = matrix.clone().invert();
    const local = this.anchor(axis, region);
    const plane = new Plane().setFromNormalAndCoplanarPoint(
      world.cam.getWorldDirection(new Vector3()),
      local.clone().applyMatrix4(matrix),
    );
    const gesture = {
      axis,
      rect,
      plane,
      inverse,
      region,
      min: this.options.minSize?.[axis] ?? 0.0001,
      x: event.clientX,
      y: event.clientY,
      pointer: event.pointerId,
      control: event.currentTarget,
      orbit: world.orbit.enabled,
      playback: world.setPartAnimationPaused(true),
    };
    if (axis === centerControl) {
      gesture.origin = this.planePoint(gesture.x, gesture.y, gesture);
      if (!gesture.origin) {
        world.setPartAnimationPaused(gesture.playback);
        return;
      }
    } else {
      const forward = local
        .clone()
        .setComponent(axis, local.getComponent(axis) + region.size[axis]);
      const screenVector = new Vector2().subVectors(
        this.project(forward, matrix, rect),
        this.project(local, matrix, rect),
      );
      const pixels = screenVector.length();
      gesture.direction =
        pixels >= 4 ? screenVector.normalize() : fallbackDirections[axis];
      gesture.unitsPerPixel = region.size[axis] / Math.max(28, pixels);
    }
    event.preventDefault();
    this.drag = gesture;
    world.orbit.enabled = false;
    gesture.control.setPointerCapture(event.pointerId);
    this.options.onChange(region, "start");
  }

  moveDrag(event) {
    const gesture = this.drag;
    if (gesture?.pointer !== event.pointerId) return;
    const shift = new Vector2(
      event.clientX - gesture.x,
      event.clientY - gesture.y,
    );
    const delta =
      gesture.axis === centerControl
        ? this.planePoint(event.clientX, event.clientY, gesture)
            ?.sub(gesture.origin)
            .toArray()
        : shift.dot(gesture.direction) * gesture.unitsPerPixel;
    if (delta == null) return;
    this.options.onChange(
      movePartRegion(gesture.region, gesture.axis, delta, gesture.min),
      "change",
    );
  }

  endDrag(event, cancelled = false) {
    const gesture = this.drag;
    if (gesture?.pointer !== event.pointerId) return;
    this.drag = null;
    this.world.orbit.enabled = gesture.orbit;
    this.world.setPartAnimationPaused(gesture.playback);
    if (gesture.control.hasPointerCapture(event.pointerId))
      gesture.control.releasePointerCapture(event.pointerId);
    this.options.onChange?.(gesture.region, cancelled ? "cancel" : "end");
  }

  keyboard(event, axis) {
    if (
      !this.region ||
      !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)
    )
      return;
    event.preventDefault();
    const direction = ["ArrowLeft", "ArrowDown"].includes(event.key) ? -1 : 1;
    const increment = direction * (event.shiftKey ? 0.2 : 0.04);
    let delta;
    if (axis === centerControl) {
      const coordinate = event.altKey
        ? 2
        : ["ArrowLeft", "ArrowRight"].includes(event.key)
          ? 0
          : 1;
      delta = [0, 0, 0];
      delta[coordinate] = this.region.size[coordinate] * increment;
    } else {
      delta = this.region.size[axis] * increment;
    }
    this.options.onChange(
      movePartRegion(
        this.region,
        axis,
        delta,
        this.options.minSize?.[axis] ?? 0.0001,
      ),
      "step",
    );
  }

  dispose() {
    this.discardSurface();
    this.box.geometry.dispose();
    this.box.material.dispose();
    this.material.dispose();
    this.layer.removeFromParent();
    this.handles.remove();
  }
}
