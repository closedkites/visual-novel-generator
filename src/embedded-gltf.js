import { LoadingManager } from "three";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { arrayBufferOf, dataUrlBytes } from "./data-url.js";

const manager = new LoadingManager();
manager.setURLModifier((url) => {
  if (!/^(data:|blob:)/.test(url))
    throw Error("Hãy nhúng toàn bộ texture và buffer vào GLB.");
  return url;
});
const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);

export async function readEmbeddedGlb(data) {
  const bytes = await dataUrlBytes(data);
  const gltf = await loader.parseAsync(arrayBufferOf(bytes), "");
  nameAnonymousNodes(gltf);
  const used = new Set();
  for (const [index, clip] of gltf.animations.entries()) {
    const base = clip.name || "Clip " + (index + 1);
    let name = base;
    let suffix = index + 1;
    while (used.has(name)) name = base + " #" + suffix++;
    used.add(name);
    clip.name = name;
  }
  return gltf;
}

// GLTFLoader binds tracks of unnamed nodes by uuid, which every clone of the
// model changes, so the clip silently stops moving anything. Give such nodes
// stable unique names and point their tracks at those names.
function nameAnonymousNodes(gltf) {
  const taken = new Set();
  gltf.scene.traverse((n) => n.name && taken.add(n.name));
  const targets = new Set();
  for (const clip of gltf.animations)
    for (const track of clip.tracks) targets.add(track.name.split(".")[0]);
  const renamed = new Map();
  let k = 0;
  gltf.scene.traverse((n) => {
    if (n.name || n === gltf.scene || !(n.isBone || targets.has(n.uuid))) return;
    let name;
    do name = (n.isBone ? "Bone_" : "Node_") + k++;
    while (taken.has(name));
    taken.add(name);
    renamed.set(n.uuid, name);
    n.name = name;
  });
  if (!renamed.size) return;
  for (const clip of gltf.animations)
    for (const track of clip.tracks) {
      const dot = track.name.indexOf(".");
      const target = dot < 0 ? track.name : track.name.slice(0, dot);
      if (renamed.has(target)) track.name = renamed.get(target) + track.name.slice(target.length);
    }
}
