import { Scene } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { bytesToDataUrl } from "./data-url.js";

// Export objects (moved under a temporary Scene so no wrapper node is added)
// and clips as an embedded GLB data URL.
export async function exportGlbDataUrl(objects, animations = []) {
  const scene = new Scene();
  const parents = objects.map((o) => [o, o.parent]);
  for (const o of objects) scene.add(o);
  try {
    const buffer = await new GLTFExporter().parseAsync(scene, {
      binary: true,
      animations,
      onlyVisible: false,
    });
    return bytesToDataUrl(new Uint8Array(buffer), "model/gltf-binary");
  } finally {
    for (const [o, parent] of parents) parent?.add(o);
  }
}
