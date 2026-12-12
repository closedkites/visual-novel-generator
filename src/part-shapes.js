import { Box3, DynamicDrawUsage, Float32BufferAttribute, Matrix3, Raycaster, Vector2, Vector3 } from "three";

import {
  evaluateModelPose, modelPoseFor, pickPoseJoint, poseJointPosition, poseJoints,
  regionPoseTransform, setModelPoseDraft, setSkinBounds,
} from "./model-pose.js";
import { partRegionBox, partRegionWeight, boneInfluence, pickedBone } from "./part-region-weight.js";
import { readPartShape } from "./part-shape-data.js";
export { PART_SHAPE_DEFAULTS, validatePartShapes } from "./part-shape-data.js";

const axes = ["x", "y", "z"];
const boundsEpsilon = 1e-7;
const installed = Symbol("part editing installed");
const worldStates = new WeakMap();

function hasEffect({ bend, length, straighten }) {
  return bend !== 0 || length !== 1 || straighten > 0;
}

function centerline(positions, axis, along, region) {
  const count = Math.min(22, Math.max(4, Math.round(Math.sqrt(positions.count))));
  const slices = Array.from({ length: count }, () => new Box3());
  const point = new Vector3();
  for (let i = 0; i < positions.count; i++) {
    point.fromBufferAttribute(positions, i);
    if (!region || region.containsPoint(point)) {
      const at = Math.max(0, Math.min(count - 1, Math.round(along(point) * (count - 1))));
      slices[at].expandByPoint(point);
    }
  }
  const centers = slices.map((slice) => slice.isEmpty() ? null : slice.getCenter(new Vector3()));
  if (centers.filter(Boolean).length < 2) return null;
  const first = centers.findIndex(Boolean);
  let last = first;
  for (let i = 0; i < centers.length; i++) {
    if (centers[i]) {
      last = i;
      continue;
    }
    const nextOffset = centers.slice(i + 1).findIndex(Boolean);
    const next = nextOffset < 0 ? last : i + 1 + nextOffset;
    const fraction = next === last ? 0 : Math.max(0, (i - last) / (next - last));
    centers[i] = centers[last].clone().lerp(centers[next], fraction);
  }
  const anchor = centers[first].clone();
  const delta = new Vector3();
  return (point) => {
    const at = Math.max(0, Math.min(count - 1, along(point) * (count - 1)));
    const before = Math.floor(at);
    delta.copy(centers[before]).lerp(centers[Math.min(count - 1, before + 1)], at - before).sub(anchor);
    return delta.setComponent(axis, 0);
  };
}

function createDeformer(source, operation) {
  const positions = source.getAttribute("position");
  const { direction, bend, length, straighten, region } = operation;
  const axis = axes.indexOf(operation.axis);
  const curveAxis = axes.indexOf(operation.bendAxis);
  const box = partRegionBox(region);
  const bounds = new Box3();
  if (box) {
    const point = new Vector3();
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i);
      if (box.containsPoint(point) && boneInfluence(source, region.bone, i) > 0.01) bounds.expandByPoint(point);
    }
  } else bounds.setFromBufferAttribute(positions);
  if (bounds.isEmpty()) return null;
  const anchor = (direction > 0 ? bounds.min : bounds.max).getComponent(axis);
  const size = bounds.getSize(new Vector3());
  const run = size.getComponent(axis);
  if (run <= boundsEpsilon) return null;
  const middle = bounds.getCenter(new Vector3()).getComponent(curveAxis);
  const angle = bend * Math.PI / 180;
  const radius = angle ? run * length / angle : 0;
  const along = (point) => (point.getComponent(axis) - anchor) * direction / run;
  const alignment = straighten ? centerline(positions, axis, along, box) : null;
  const sampleStep = Math.max(boundsEpsilon, Math.max(size.x, size.y, size.z) * 0.00005);
  const weight = (rest, index) => boneInfluence(source, region?.bone, index) * partRegionWeight(rest, box, region?.falloff, region?.size);
  const deform = (point, rest, target, index) => {
    const influence = weight(rest, index);
    target.copy(point);
    if (!influence) return target;
    if (alignment) target.addScaledVector(alignment(point), -straighten);
    const fraction = along(target);
    if (angle) {
      const turn = fraction * angle;
      const lateral = target.getComponent(curveAxis) - middle;
      target.setComponent(axis, anchor + direction * (radius - lateral) * Math.sin(turn));
      target.setComponent(curveAxis, middle + 2 * radius * Math.sin(turn / 2) ** 2 + lateral * Math.cos(turn));
    } else target.setComponent(axis, anchor + direction * fraction * run * length);
    return target.lerp(point, 1 - influence);
  };
  return { weight, deform, sampleStep };
}

function floatAttribute(original, size = 3) {
  const attribute = new Float32BufferAttribute(new Float32Array(original.count * size), size);
  attribute.name = original.name;
  if (original.usage !== undefined) attribute.setUsage(original.usage);
  return attribute;
}

function deformationBasis(deformer) {
  const pointSample = new Vector3();
  const restSample = new Vector3();
  const partials = [new Vector3(), new Vector3(), new Vector3()];
  const basis = new Matrix3();
  const normal = new Matrix3();
  return (point, rest, destination, vertex) => {
    const step = deformer.sampleStep;
    for (let index = 0; index < 3; index++) {
      pointSample.copy(point).setComponent(index, point.getComponent(index) + step);
      restSample.copy(rest).setComponent(index, rest.getComponent(index) + step);
      deformer.deform(pointSample, restSample, partials[index], vertex).sub(destination);
    }
    const [x, y, z] = partials;
    basis.set(x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z).multiplyScalar(1 / step);
    const determinant = basis.determinant();
    if (!Number.isFinite(determinant) || Math.abs(determinant) < boundsEpsilon) basis.identity();
    normal.copy(basis).invert().transpose();
    return { basis, normal, flips: determinant < -boundsEpsilon };
  };
}

function writeVector(attribute, index, vector) {
  attribute.setXYZ(index, vector.x, vector.y, vector.z);
}

export function deformPartGeometry(source, raw) {
  const operation = readPartShape(raw);
  const originalPosition = source?.getAttribute("position");
  if (!operation || !hasEffect(operation) || !originalPosition?.count) return null;
  const transform = createDeformer(source, operation);
  return transform ? deformGeometry(source, transform) : null;
}

function deformGeometry(source, transform, maskPositions = source.getAttribute("position"), playback) {
  const originalPosition = source.getAttribute("position");
  const existing = playback?.geometry;
  const modified = existing ?? source.clone();
  const outputAttribute = (name, input, size) => {
    if (!input) return null;
    if (existing) return existing.getAttribute(name);
    const attribute = floatAttribute(input, size);
    if (playback) attribute.setUsage(DynamicDrawUsage);
    return attribute;
  };
  const newPosition = outputAttribute("position", originalPosition, 3);
  const originalNormal = source.getAttribute("normal");
  const newNormal = outputAttribute("normal", originalNormal, 3);
  const tangent = source.getAttribute("tangent");
  const newTangent = outputAttribute("tangent", tangent, 4);
  const morphPositions = source.morphAttributes.position || [];
  const morphNormals = source.morphAttributes.normal || [];
  const newMorphPositions = morphPositions.map((attribute) => floatAttribute(attribute));
  const newMorphNormals = morphNormals.map((attribute) => floatAttribute(attribute));
  const relative = source.morphTargetsRelative;
  const rest = new Vector3();
  const maskRest = new Vector3();
  const target = new Vector3();
  const normal = new Vector3();
  const baseNormal = new Vector3();
  const morphPoint = new Vector3();
  const morphDestination = new Vector3();
  const value = new Vector3();
  const getBasis = deformationBasis(transform);

  for (let i = 0; i < originalPosition.count; i++) {
    maskRest.fromBufferAttribute(maskPositions, i);
    const inRegion = transform.weight(maskRest, i) > 0;
    if (existing && !inRegion && !playback.changed[i]) continue;
    if (playback) playback.changed[i] = Number(inRegion);
    rest.fromBufferAttribute(originalPosition, i);
    if (inRegion) transform.deform(rest, maskRest, target, i);
    else target.copy(rest);
    writeVector(newPosition, i, target);
    const frame = inRegion && (originalNormal || tangent) ? getBasis(rest, maskRest, target, i) : null;
    if (originalNormal) {
      normal.fromBufferAttribute(originalNormal, i);
      baseNormal.copy(normal);
      if (frame) baseNormal.applyMatrix3(frame.normal).normalize();
      writeVector(newNormal, i, baseNormal);
    }
    if (tangent) {
      value.fromBufferAttribute(tangent, i);
      if (frame) value.applyMatrix3(frame.basis).normalize();
      newTangent.setXYZW(i, value.x, value.y, value.z, tangent.getW(i) * (frame?.flips ? -1 : 1));
    }
    for (let n = 0; n < morphPositions.length; n++) {
      morphPoint.fromBufferAttribute(morphPositions[n], i);
      if (inRegion) {
        if (relative) morphPoint.add(rest);
        transform.deform(morphPoint, maskRest, morphDestination, i);
        if (relative) morphDestination.sub(target);
        writeVector(newMorphPositions[n], i, morphDestination);
      } else writeVector(newMorphPositions[n], i, morphPoint);
    }
    for (let n = 0; n < morphNormals.length; n++) {
      value.fromBufferAttribute(morphNormals[n], i);
      if (inRegion) {
        morphPoint.copy(rest);
        if (morphPositions[n]) {
          morphPoint.fromBufferAttribute(morphPositions[n], i);
          if (relative) morphPoint.add(rest);
        }
        transform.deform(morphPoint, maskRest, morphDestination, i);
        const changed = getBasis(morphPoint, maskRest, morphDestination, i);
        if (relative && originalNormal) value.add(normal);
        value.applyMatrix3(changed.normal).normalize();
        if (relative && originalNormal) value.sub(baseNormal);
      }
      writeVector(newMorphNormals[n], i, value);
    }
  }

  if (!existing) {
    modified.setAttribute("position", newPosition);
    if (newNormal) modified.setAttribute("normal", newNormal);
    if (newTangent) modified.setAttribute("tangent", newTangent);
    if (newMorphPositions.length) modified.morphAttributes.position = newMorphPositions;
    if (newMorphNormals.length) modified.morphAttributes.normal = newMorphNormals;
  }
  if (!newNormal) modified.computeVertexNormals();
  if (playback) {
    playback.geometry = modified;
    modified.boundingBox = null;
    modified.boundingSphere = null;
    for (const attribute of [newPosition, newNormal, newTangent]) {
      if (attribute) attribute.needsUpdate = true;
    }
  } else {
    modified.computeBoundingBox();
    modified.computeBoundingSphere();
  }
  return modified;
}

function collectMeshes(model) {
  const parts = new Map();
  function collect(node, path) {
    if (node.isMesh && node.geometry?.getAttribute("position")?.count) parts.set(path || "root", node);
    node.children.forEach((child, index) => collect(child, path ? `${path}/${index}` : String(index)));
  }
  collect(model, "");
  return parts;
}

function stateFor(world) {
  if (!worldStates.has(world)) worldStates.set(world, { byId: new Map(), draft: new Map(), epoch: 0 });
  return worldStates.get(world);
}

function itemFor(world, instanceId) {
  const item = world.items?.get(instanceId);
  return item?.kind === "glb" && item.model ? item : null;
}

function clearGeometry(owned) {
  if (owned.mesh.geometry === owned.edited || owned.mesh.geometry.userData.softSource === owned.edited)
    owned.mesh.geometry = owned.original;
  setSkinBounds(owned.mesh, "geometry", false);
  if (owned.savedCulling !== undefined) owned.mesh.frustumCulled = owned.savedCulling;
  owned.baseShape?.dispose();
  owned.edited.dispose();
}

function clearRecord(record) {
  for (const owned of record.owned.values()) clearGeometry(owned);
  record.owned.clear();
}

function recordFor(state, instanceId, item) {
  const existing = state.byId.get(instanceId);
  if (existing?.model === item.model) return existing;
  if (existing) clearRecord(existing);
  const record = { model: item.model, parts: collectMeshes(item.model), owned: new Map(), metadata: new Map() };
  state.byId.set(instanceId, record);
  return record;
}

function updatePartShapes(world, instanceId) {
  const state = stateFor(world);
  if (state.disposed) return false;
  const item = itemFor(world, instanceId);
  if (!item) return false;
  const raw = state.draft.has(instanceId) ? state.draft.get(instanceId) : item.o?.partShapes;
  const regions = (modelPoseFor(item)?.regions || []).filter(({ rotation, translation }) =>
    rotation.some(Boolean) || translation.some(Boolean));
  const animated = !!item.o?.poseTrack?.keys.length;
  const prior = state.byId.get(instanceId);
  if (!raw?.length && !regions.length && !prior?.owned.size) return true;
  const record = recordFor(state, instanceId, item);
  const active = new Map();
  for (const candidate of Array.isArray(raw) ? raw : []) {
    const operation = readPartShape(candidate);
    if (operation && hasEffect(operation) && record.parts.has(operation.path))
      active.set(operation.path, { operation, regions: [] });
  }
  for (const region of regions) {
    if (!record.parts.has(region.path)) continue;
    if (!active.has(region.path)) active.set(region.path, { regions: [] });
    active.get(region.path).regions.push(region);
  }
  for (const [path, owned] of record.owned) {
    if (!active.has(path)) {
      clearGeometry(owned);
      record.owned.delete(path);
    }
  }
  for (const [path, recipe] of active) {
    const existing = record.owned.get(path);
    const key = JSON.stringify([animated, recipe]);
    if (existing?.key === key) continue;
    const mesh = record.parts.get(path);
    const original = existing?.original || mesh.geometry.userData.softSource || mesh.geometry;
    const transform = recipe.regions.length ? regionPoseTransform(recipe.regions) : null;
    const operationKey = JSON.stringify(recipe.operation);
    const positions = original.getAttribute("position");
    // Three caches morph textures against geometry identity. Use the normal
    // replacement path for those meshes so changing pose updates their morphs.
    const stream = animated && transform && !Object.values(original.morphAttributes).some((attributes) => attributes.length);
    if (stream && existing?.playback && existing.operationKey === operationKey) {
      deformGeometry(existing.baseShape || original, transform, positions, existing.playback);
      existing.key = key;
      setSkinBounds(mesh, "geometry", true);
      continue;
    }
    const shaped = recipe.operation && deformPartGeometry(original, recipe.operation);
    const playback = stream ? { changed: new Uint8Array(positions.count) } : null;
    const edited = transform ? deformGeometry(shaped || original, transform, positions, playback) : shaped;
    const baseShape = playback && shaped;
    if (shaped && shaped !== edited && !baseShape) shaped.dispose();
    if (existing) clearGeometry(existing);
    if (!edited) {
      record.owned.delete(path);
      continue;
    }
    const savedCulling = playback && !mesh.isSkinnedMesh ? mesh.frustumCulled : undefined;
    record.owned.set(path, { mesh, original, edited, key, playback, baseShape, operationKey, savedCulling });
    mesh.geometry = edited;
    if (savedCulling !== undefined) mesh.frustumCulled = false;
    setSkinBounds(mesh, "geometry", true);
  }
  return true;
}

function metadataFor(record, path) {
  if (record.metadata.has(path)) return record.metadata.get(path);
  const mesh = record.parts.get(path);
  if (!mesh) return null;
  const position = (record.owned.get(path)?.original || mesh.geometry).getAttribute("position");
  const bounds = new Box3().setFromBufferAttribute(position);
  const info = {
    path,
    name: mesh.name || mesh.geometry.name || `Mesh ${path}`,
    vertexCount: position.count,
    center: bounds.getCenter(new Vector3()).toArray(),
    size: bounds.getSize(new Vector3()).toArray(),
    min: bounds.min.toArray(),
    max: bounds.max.toArray(),
    skinned: !!mesh.isSkinnedMesh,
  };
  record.metadata.set(path, info);
  return info;
}

function listParts(instanceId) {
  const item = itemFor(this, instanceId);
  if (!item) return [];
  const record = recordFor(stateFor(this), instanceId, item);
  return [...record.parts.keys()].map((path) => metadataFor(record, path));
}

function describePart(instanceId, path) {
  const item = itemFor(this, instanceId);
  return item ? metadataFor(recordFor(stateFor(this), instanceId, item), path) : null;
}

function inspectPartMesh(instanceId, path) {
  const item = itemFor(this, instanceId);
  if (!item) return null;
  const record = recordFor(stateFor(this), instanceId, item);
  const mesh = record.parts.get(path);
  if (!mesh) return null;
  const source = record.owned.get(path)?.original || mesh.geometry;
  return { mesh, restPositions: source.getAttribute("position") };
}

function visibleUnder(mesh, node) {
  for (let next = mesh; next; next = next.parent) {
    if (!next.visible) return false;
    if (next === node) return true;
  }
  return false;
}

function pickPart(clientX, clientY, instanceId) {
  const item = itemFor(this, instanceId);
  const rect = this.renderer?.domElement?.getBoundingClientRect();
  if (!item || !this.cam || !rect?.width || !rect?.height) return null;
  const x = (clientX - rect.left) / rect.width;
  const y = (clientY - rect.top) / rect.height;
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null;
  const record = recordFor(stateFor(this), instanceId, item);
  item.node.updateWorldMatrix(true, true);
  this.cam.updateWorldMatrix(true, false);
  const meshes = [...record.parts.values()].filter((mesh) => visibleUnder(mesh, item.node));
  for (const mesh of meshes) {
    if (mesh.isSkinnedMesh) {
      mesh.boundingSphere = null;
      mesh.boundingBox = null;
    }
  }
  const ray = new Raycaster();
  ray.setFromCamera(new Vector2(2 * x - 1, 1 - 2 * y), this.cam);
  const hit = ray.intersectObjects(meshes, false)[0];
  if (!hit) return null;
  const path = [...record.parts].find(([, mesh]) => mesh === hit.object)?.[0];
  const metadata = metadataFor(record, path);
  if (!metadata) return null;
  const coordinates = hit.object.worldToLocal(hit.point.clone());
  if (hit.face && hit.barycoord) {
    const source = (record.owned.get(path)?.original || hit.object.geometry).getAttribute("position");
    const vertex = new Vector3();
    coordinates.set(0, 0, 0);
    for (const [index, key] of ["a", "b", "c"].entries()) {
      coordinates.addScaledVector(vertex.fromBufferAttribute(source, hit.face[key]), hit.barycoord.getComponent(index));
    }
  }
  return { ...metadata, point: coordinates.toArray(), joint: pickedBone(hit.object, hit.face, hit.barycoord) };
}

function disposePartShapes() {
  const state = worldStates.get(this);
  if (!state) return;
  state.epoch++;
  state.disposed = true;
  for (const record of state.byId.values()) clearRecord(record);
  state.byId.clear();
  state.draft.clear();
}

function partBounds(instanceId, path) {
  const item = itemFor(this, instanceId);
  if (!item) return null;
  item.node.updateWorldMatrix(true, true);
  if (path === undefined) return new Box3().setFromObject(item.node, true);
  const mesh = recordFor(stateFor(this), instanceId, item).parts.get(path);
  if (!mesh) return null;
  if (mesh.isInstancedMesh) {
    mesh.computeBoundingBox();
    return mesh.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
  }
  const bounds = new Box3();
  const point = new Vector3();
  const count = mesh.geometry.getAttribute("position").count;
  for (let index = 0; index < count; index++) {
    mesh.getVertexPosition(index, point).applyMatrix4(mesh.matrixWorld);
    bounds.expandByPoint(point);
  }
  return bounds;
}

export function installPartEditing(World) {
  const prototype = World.prototype;
  if (prototype[installed]) return;
  Object.defineProperty(prototype, installed, { value: true });
  const { populate, update, dispose } = prototype;
  Object.assign(prototype, {
    listParts,
    describePart,
    inspectPartMesh,
    pickPart,
    disposePartShapes,
    applyPartShapes(instanceId, draftOps) {
      const state = stateFor(this);
      if (draftOps === undefined) state.draft.delete(instanceId);
      else state.draft.set(instanceId, draftOps);
      return updatePartShapes(this, instanceId);
    },
    applyModelPose(instanceId, draft) {
      const item = itemFor(this, instanceId);
      if (!item) return false;
      setModelPoseDraft(item, draft);
      evaluateModelPose(item);
      return updatePartShapes(this, instanceId);
    },
    listPoseJoints(instanceId) {
      return poseJoints(itemFor(this, instanceId));
    },
    pickPoseJoint(clientX, clientY, instanceId) {
      const rect = this.renderer?.domElement?.getBoundingClientRect();
      return pickPoseJoint(itemFor(this, instanceId), this.cam, rect, clientX, clientY);
    },
    poseJointPosition(instanceId, path) {
      return poseJointPosition(itemFor(this, instanceId), path);
    },
    partBounds,
    updatePoseTrackGeometry(instanceId) {
      return updatePartShapes(this, instanceId);
    },
    async populate(...args) {
      const state = stateFor(this);
      disposePartShapes.call(this);
      state.disposed = false;
      const epoch = state.epoch;
      const result = await populate.apply(this, args);
      if (epoch === state.epoch) {
        for (const id of this.items.keys()) updatePartShapes(this, id);
      }
      return result;
    },
    update(id, ...args) {
      const result = update?.call(this, id, ...args);
      updatePartShapes(this, id);
      return result;
    },
  });
  if (dispose) prototype.dispose = function (...args) {
    disposePartShapes.call(this);
    return dispose.apply(this, args);
  };
}
