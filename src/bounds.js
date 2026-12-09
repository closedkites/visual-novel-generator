import { Box3 } from "three";

// World bounds of a model in its current pose. Box3.setFromObject reuses the
// bounding box a SkinnedMesh cached the first time it was asked, which goes
// stale as soon as the skeleton moves or poses, so skinned meshes are
// measured again from their bones here.
export function modelBounds(root, { visibleOnly = false } = {}) {
  root.updateMatrixWorld(true);
  const box = new Box3();
  root.traverse((n) => {
    if (visibleOnly && !n.visible) return;
    if (n.isSkinnedMesh) {
      n.computeBoundingBox();
      box.union(n.boundingBox.clone().applyMatrix4(n.matrixWorld));
    } else if (n.geometry?.attributes?.position) {
      if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
      box.union(n.geometry.boundingBox.clone().applyMatrix4(n.matrixWorld));
    }
  });
  return box;
}
