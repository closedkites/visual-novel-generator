import {
  Float32BufferAttribute,
  MeshBasicMaterial,
  Raycaster,
  Vector2,
  Vector3,
  DoubleSide,
} from "three";
import { paintedWeights, vertexAtHit } from "./soft-body-paint.js";
import { boneInfluence } from "./part-region-weight.js";

// Preserve relative contributions of the other joints, reserving one of the
// four GLB influences for the edited joint. Never leave an unbound vertex.
export function setJointWeight(geometry, i, bone, value, fallback) {
  const { skinIndex, skinWeight } = geometry.attributes;
  const others = new Map();
  for (let k = 0; k < 4; k++) {
    const id = skinIndex.getComponent(i, k);
    const weight = skinWeight.getComponent(i, k);
    if (id !== bone && weight > 0)
      others.set(id, (others.get(id) || 0) + weight);
  }
  if (!others.size && fallback != null && fallback !== bone)
    others.set(fallback, 1);
  const kept = [...others]
    .sort((a, b) => b[1] - a[1])
    .slice(0, value > 0 ? 3 : 4);
  const sum = kept.reduce((s, row) => s + row[1], 0);
  const w = sum ? Math.max(0, Math.min(1, value)) : 1;
  const rows = kept.map(([id, weight]) => [id, (weight * (1 - w)) / sum]);
  if (w > 0) rows.push([bone, w]);
  rows.sort((a, b) => b[1] - a[1]);
  for (let k = 0; k < 4; k++) {
    skinIndex.setComponent(i, k, rows[k]?.[0] ?? 0);
    skinWeight.setComponent(i, k, rows[k]?.[1] ?? 0);
  }
}

export function weightBrush({
  work,
  cam,
  canvas,
  markDirty,
  hint,
  stopPreview,
}) {
  const painted = new Map();
  const undo = [];
  let ui;
  function leave() {
    for (const [mesh, previous] of painted) {
      mesh.material.dispose();
      mesh.material = previous.material;
      if (previous.color) mesh.geometry.setAttribute("color", previous.color);
      else mesh.geometry.deleteAttribute("color");
    }
    painted.clear();
    if (ui) ui.enabled.checked = false;
  }
  function tint() {
    for (const [mesh] of painted) {
      const { color } = mesh.geometry.attributes;
      const bone = mesh.skeleton.bones.findIndex(
        (b) => b.name === ui.joint.value,
      );
      for (let i = 0; i < color.count; i++) {
        const w = boneInfluence(mesh.geometry, bone, i);
        color.setXYZ(
          i,
          0.04 + w * 0.94,
          0.1 + 0.6 * Math.sin(w * Math.PI),
          0.28 * (1 - w),
        );
      }
      color.needsUpdate = true;
    }
  }
  function mount(host, names, initial) {
    leave();
    undo.length = 0;
    const section = document.createElement("section");
    section.className = "aeSec";
    section.innerHTML =
      '<h3>Trọng số da</h3><label class="aeCheck"><input id="weightMode" type="checkbox"> Tô trọng số theo xương</label>' +
      '<label class="vnField">Xương<select id="weightJoint"></select></label>' +
      '<div class="aeRow"><label class="vnField">Bán kính (%)<input id="weightRadius" type="number" min="0.2" max="25" step="0.1" value="3"></label>' +
      '<label class="vnField">Trọng số (%)<input id="weightValue" type="number" min="0" max="100" value="85"></label></div>' +
      '<button type="button" class="outline" id="weightUndo" disabled>Hoàn tác nét</button><p class="meta">Chạm để đặt trọng số. Đỏ là 100%, xanh đậm là 0%. Kéo để xoay góc nhìn.</p>';
    host.after(section);
    const get = (id) => section.querySelector("#" + id);
    ui = {
      enabled: get("weightMode"),
      joint: get("weightJoint"),
      radius: get("weightRadius"),
      value: get("weightValue"),
      back: get("weightUndo"),
    };
    for (const name of new Set(names)) ui.joint.add(new Option(name, name));
    if (names.includes(initial)) ui.joint.value = initial;
    ui.joint.onchange = tint;
    ui.enabled.onchange = () => {
      if (!ui.enabled.checked) return leave();
      stopPreview();
      work.updateMatrixWorld(true);
      work.traverseVisible((mesh) => {
        if (!mesh.isSkinnedMesh) return;
        const geometry = mesh.geometry;
        const old = geometry.attributes.color;
        painted.set(mesh, { material: mesh.material, color: old });
        geometry.setAttribute(
          "color",
          new Float32BufferAttribute(
            new Float32Array(geometry.attributes.position.count * 3),
            3,
          ),
        );
        mesh.material = new MeshBasicMaterial({
          vertexColors: true,
          side: DoubleSide,
        });
        mesh.boundingBox = mesh.boundingSphere = null;
      });
      tint();
      hint("Bấm trên bề mặt để tô. Tắt cọ để xem lại vật liệu.");
    };
    ui.back.onclick = () => {
      const edit = undo.pop();
      if (!edit) return;
      const { skinIndex, skinWeight } = edit.geometry.attributes;
      for (const [i, indices, weights] of edit.before) {
        skinIndex.setXYZW(i, ...indices);
        skinWeight.setXYZW(i, ...weights);
      }
      skinIndex.needsUpdate = skinWeight.needsUpdate = true;
      ui.back.disabled = !undo.length;
      tint();
    };
  }
  function stamp(event) {
    if (!painted.size) return false;
    if (
      ![ui.radius, ui.value].every(
        (input) => input.value && input.reportValidity(),
      )
    )
      return true;
    const rect = canvas.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(
      new Vector2(
        (2 * (event.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (event.clientY - rect.top)) / rect.height,
      ),
      cam,
    );
    const hit = ray.intersectObjects([...painted.keys()], false)[0];
    if (!hit?.face) return true;
    const mesh = hit.object,
      geometry = mesh.geometry;
    const joints = mesh.skeleton.bones;
    const bone = joints.findIndex((b) => b.name === ui.joint.value);
    if (bone < 0) {
      hint("Mesh này dùng bộ xương khác.");
      return true;
    }
    const parent = joints.indexOf(joints[bone].parent);
    const fallback =
      parent >= 0 ? parent : joints.findIndex((b) => b.parent === joints[bone]);
    const { position, skinIndex, skinWeight } = geometry.attributes;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const radius =
      (geometry.boundingBox.getSize(new Vector3()).length() *
        ui.radius.valueAsNumber) /
      100;
    const positions = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      positions[3 * i] = position.getX(i);
      positions[3 * i + 1] = position.getY(i);
      positions[3 * i + 2] = position.getZ(i);
    }
    const mask = paintedWeights(
      { mesh, positions, count: position.count },
      [{ mesh: mesh.userData.formaSoftMesh, vertex: vertexAtHit(hit), radius }],
      0.8,
    );
    const before = [];
    for (let i = 0; i < position.count; i++) {
      if (!mask[i]) continue;
      const prior = boneInfluence(geometry, bone, i);
      const next = prior + (ui.value.valueAsNumber / 100 - prior) * mask[i];
      if (Math.abs(prior - next) < 1e-6) continue;
      const row = (attr) => [
        attr.getX(i),
        attr.getY(i),
        attr.getZ(i),
        attr.getW(i),
      ];
      before.push([i, row(skinIndex), row(skinWeight)]);
      setJointWeight(geometry, i, bone, next, fallback >= 0 ? fallback : null);
    }
    if (before.length) {
      skinIndex.needsUpdate = skinWeight.needsUpdate = true;
      undo.push({ geometry, before });
      if (undo.length > 20) undo.shift();
      ui.back.disabled = false;
      markDirty();
      tint();
    }
    hint(ui.joint.value + " · Đã chỉnh " + before.length + " đỉnh.");
    return true;
  }
  return { mount, leave, stamp };
}
