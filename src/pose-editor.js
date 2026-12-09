import { hasModelPose, POSE_ADJUSTMENTS } from "./model-pose-data.js";

const zero = () => [0, 0, 0];
const emptyPose = () => ({ joints: [], regions: [] });
const jointLabels = {
  hip: "Hông",
  thigh: "Đùi",
  knee: "Gối",
  foot: "Bàn chân",
  arm: "Cánh tay",
  elbow: "Khuỷu tay",
  hand: "Bàn tay",
};
const shortcuts = {
  hipRise: ["Nâng hông", "%", "hip"],
  legSpread: ["Dạng chân", "°", "thigh"],
  kneeOpening: ["Mở hai gối", "°", "knee"],
  armRaise: ["Nâng cánh tay", "°", "arm"],
};

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function addButton(host, label, action) {
  const button = element("button", "", label);
  button.type = "button";
  button.addEventListener("click", action);
  host.append(button);
  return button;
}

function caption(text) {
  return element("p", "pose-editor-note", text);
}

function section(host, label) {
  const node = element("section", "pose-editor-section");
  node.append(element("h4", "", label));
  host.append(node);
  return node;
}

export function createPoseEditor({
  host,
  object,
  preview,
  onChange,
  onCommitGesture,
  onCancelGesture,
  onSelection,
}) {
  let draft = emptyPose(),
    joints = [],
    part = null,
    point = null;
  let activeJoint = null,
    activeRegion = null,
    mode = null,
    layout = "";
  let refreshInputs = [];
  let jointDrag = null;
  host.classList.add("pose-editor");

  const rowForJoint = () =>
    draft.joints.find(({ path }) => path === activeJoint);
  const rowForRegion = () =>
    draft.regions.find(({ id }) => id === activeRegion);

  function publish(gesture) {
    onChange(hasModelPose(draft) ? structuredClone(draft) : null, gesture);
    render();
  }

  function commit() {
    onCommitGesture?.();
  }

  function choose() {
    render();
    onSelection?.();
  }

  function track(node, getter, setter, key) {
    refreshInputs.push(() => {
      if (document.activeElement !== node || node.type === "range") {
        const next = String(getter());
        if (node.value !== next) node.value = next;
      }
    });
    node.value = getter();
    node.addEventListener("input", () => setter(node.value, key));
    node.addEventListener("change", commit);
    node.addEventListener("blur", commit);
  }

  function slider(
    parent,
    label,
    unit,
    getter,
    setter,
    key,
    { min, max, step },
  ) {
    const wrapper = element("label", "pose-editor-slider");
    const name = element("span", "", label);
    const range = element("input");
    range.type = "range";
    const number = element("input");
    number.type = "number";
    range.setAttribute("aria-label", label);
    number.setAttribute(
      "aria-label",
      label + " dạng số" + (unit ? " (" + unit + ")" : ""),
    );
    const current = getter();
    for (const input of [range, number]) {
      input.min = Math.min(min, current);
      input.max = Math.max(max, current);
      input.step = step;
      track(
        input,
        getter,
        (value, gesture) => {
          if (value === "" || !Number.isFinite(Number(value))) return;
          setter(
            Math.min(
              Number(input.max),
              Math.max(Number(input.min), Number(value)),
            ),
            gesture,
          );
        },
        key,
      );
    }
    wrapper.append(name, range, number);
    if (unit) wrapper.append(element("small", "", unit));
    parent.append(wrapper);
  }

  function bodyOf(parent, row, prefix, setRow, extent) {
    for (const [kind, heading, unit, limit, step] of [
      ["rotation", "Xoay", "°", 360, 1],
      [
        "translation",
        "Dịch chuyển",
        "",
        extent,
        Math.max(0.0001, extent / 200),
      ],
    ]) {
      const group = element("div", "pose-editor-vector");
      group.append(element("strong", "", heading));
      ["X", "Y", "Z"].forEach((axis, index) =>
        slider(
          group,
          heading + " " + axis,
          unit,
          () => row()?.[kind][index] ?? 0,
          (value, key) => {
            setRow()[kind][index] = value;
            publish(key);
          },
          prefix + kind + axis,
          { min: -limit, max: limit, step },
        ),
      );
      parent.append(group);
    }
  }

  function displayJoint(joint) {
    if (!jointLabels[joint.group]) return joint.name;
    const side =
      joint.side === "left" ? " trái" : joint.side === "right" ? " phải" : "";
    return jointLabels[joint.group] + side + " · " + joint.name;
  }

  function drawRig() {
    const quick = Object.entries(shortcuts).filter(([, [, , group]]) =>
      joints.some((joint) => joint.group === group),
    );
    if (quick.length) {
      const body = section(host, "Chỉnh nhanh");
      for (const [key, [label, unit]] of quick) {
        slider(
          body,
          label,
          unit,
          () => draft.adjustments?.[key] || 0,
          (value, gesture) => {
            draft.adjustments ??= {};
            draft.adjustments[key] = value;
            publish(gesture);
          },
          key,
          { ...POSE_ADJUSTMENTS[key], step: 1 },
        );
      }
      addButton(body, "Đặt lại chỉnh nhanh", () => {
        delete draft.adjustments;
        publish();
        commit();
      });
    }
    const body = section(host, "Chỉnh từng khớp");
    body.append(
      caption("Chọn khớp trong danh sách hoặc bấm gần khớp trên mô hình."),
    );
    const select = element("select");
    select.setAttribute("aria-label", "Khớp");
    for (const joint of joints) {
      const option = element("option", "", displayJoint(joint));
      option.value = joint.path;
      select.append(option);
    }
    select.value = activeJoint;
    select.addEventListener("change", () => {
      commit();
      activeJoint = select.value;
      choose();
    });
    body.append(select);
    bodyOf(
      body,
      rowForJoint,
      activeJoint,
      () => {
        const current = rowForJoint();
        if (current) return current;
        const row = {
          path: activeJoint,
          rotation: zero(),
          translation: zero(),
        };
        draft.joints.push(row);
        return row;
      },
      2,
    );
    addButton(body, "Đặt lại khớp này", () => {
      draft.joints = draft.joints.filter(({ path }) => path !== activeJoint);
      publish();
      commit();
    });
  }

  function newRegionFromPart(name) {
    const size = part.size.map((v) => Math.max(v * 0.33, 0.0001));
    const center = point?.length === 3 ? [...point] : [...part.center];
    const row = {
      id: crypto.randomUUID(),
      path: part.path,
      name,
      region: { center, size, falloff: 0.12 },
      pivot: [...center],
      rotation: zero(),
      translation: zero(),
    };
    draft.regions.push(row);
    activeRegion = row.id;
    publish();
    commit();
    onSelection?.();
  }

  function drawRegions() {
    const body = section(host, "Tư thế theo vùng");
    body.append(
      caption(
        "Chọn vị trí trên mô hình rồi thêm vùng. Dùng các tay nắm trong khung 3D để chỉnh vùng tác động.",
      ),
    );
    if (!part) {
      body.append(caption("Chọn một mesh để bắt đầu."));
      return;
    }
    const rows = draft.regions.filter(({ path }) => path === part.path);
    const select = element("select");
    select.setAttribute("aria-label", "Vùng tư thế hiện tại");
    if (!rows.length) {
      const option = element("option", "", "Chưa có vùng trên mesh này");
      select.append(option);
      select.disabled = true;
    }
    for (const row of rows) {
      const option = element("option", "", row.name || "Vùng tư thế");
      option.value = row.id;
      select.append(option);
    }
    select.value = activeRegion || select.options[0]?.value;
    select.addEventListener("change", () => {
      commit();
      activeRegion = select.value;
      choose();
    });
    const type = element("select");
    type.setAttribute("aria-label", "Bộ phận cho vùng mới");
    for (const name of [
      "Vùng tùy chỉnh",
      "Hông",
      "Tay trái",
      "Tay phải",
      "Chân trái",
      "Chân phải",
      "Gối trái",
      "Gối phải",
    ]) {
      const option = element("option", "", name);
      type.append(option);
    }
    const add = element("div", "pose-editor-actions");
    add.append(type);
    addButton(add, "Thêm vùng", () => newRegionFromPart(type.value));
    body.append(select, add);
    if (!activeRegion) return;
    const regionSettings = element("div", "pose-editor-actions");
    const pivot = addButton(
      regionSettings,
      "Đặt tâm xoay tại điểm chọn",
      () => {
        rowForRegion().pivot = [...point];
        publish();
        commit();
      },
    );
    pivot.disabled = !point;
    refreshInputs.push(() => {
      pivot.disabled = !point;
    });
    addButton(regionSettings, "Xóa vùng này", () => {
      draft.regions = draft.regions.filter(({ id }) => id !== activeRegion);
      activeRegion =
        draft.regions.find(({ path }) => path === part.path)?.id || null;
      publish();
      commit();
      onSelection?.();
    });
    body.append(regionSettings);
    const extent = Math.max(0.001, ...part.size);
    bodyOf(body, rowForRegion, activeRegion, rowForRegion, extent);
  }

  function render() {
    const key = JSON.stringify([
      mode,
      joints.map(({ path }) => path),
      activeJoint,
      part?.path,
      activeRegion,
      draft.regions.map(({ id, name }) => [id, name]),
    ]);
    if (key === layout) {
      refreshInputs.forEach((refresh) => refresh());
      return;
    }
    layout = key;
    host.replaceChildren();
    refreshInputs = [];
    if (joints.length) {
      const nav = element("div", "pose-editor-actions");
      for (const [value, label] of [
        ["rig", "Khớp xương"],
        ["regions", "Vùng mesh"],
      ]) {
        const button = addButton(nav, label, () => {
          commit();
          mode = value;
          choose();
        });
        button.setAttribute("aria-pressed", String(mode === value));
      }
      host.append(nav);
    }
    if (mode === "rig") drawRig();
    else drawRegions();
  }

  function jointHandles() {
    if (mode !== "rig") return [];
    return joints.flatMap((joint) => {
      const { path, group, side } = joint;
      const adjustment =
        group === "hip"
          ? "hipRise"
          : group === "knee" && side
            ? "kneeOpening"
            : null;
      if (
        !adjustment ||
        !preview?.canDragPoseJoint?.(object.id, path, adjustment)
      )
        return [];
      const hip = adjustment === "hipRise";
      const jointName = hip
        ? "Hông"
        : side === "left"
          ? "Gối trái"
          : "Gối phải";
      return [
        {
          path,
          adjustment,
          side,
          label: hip ? "Tay nắm hông" : "Tay nắm " + jointName.toLowerCase(),
          hint: hip
            ? "Kéo lên hoặc xuống"
            : "Kéo sang bên để mở hoặc khép hai gối",
          direction: hip ? "vertical" : "horizontal",
          value: draft.adjustments?.[adjustment] || 0,
          ...POSE_ADJUSTMENTS[adjustment],
        },
      ];
    });
  }

  function changeJoint(phase, handle, token, delta = 0) {
    if (phase === "start") {
      commit();
      activeJoint = handle.path;
      jointDrag = { token, start: draft.adjustments?.[handle.adjustment] || 0 };
      choose();
      return;
    }
    if (jointDrag?.token !== token) return;
    if (phase === "move") {
      const { adjustment, min, max } = handle;
      const value = Math.min(
        max,
        Math.max(min, Math.round(jointDrag.start + delta)),
      );
      if ((draft.adjustments?.[adjustment] || 0) === value) return;
      draft.adjustments ??= {};
      draft.adjustments[adjustment] = value;
      publish(token);
      return;
    }
    jointDrag = null;
    if (phase === "cancel") onCancelGesture?.(token);
    commit();
  }

  return {
    sync(pose, options = {}) {
      draft = pose ? structuredClone(pose) : emptyPose();
      if ("part" in options) part = options.part;
      if ("point" in options)
        point = Array.isArray(options.point)
          ? options.point
          : options.point?.toArray?.();
      joints = preview?.listPoseJoints?.(object.id) || [];
      if (!mode || (mode === "rig" && !joints.length))
        mode = joints.length ? "rig" : "regions";
      if (!joints.some(({ path }) => path === activeJoint))
        activeJoint =
          joints.find(({ group }) => group === "hip")?.path ||
          joints[0]?.path ||
          null;
      if (rowForRegion()?.path !== part?.path)
        activeRegion =
          draft.regions.find(({ path }) => path === part?.path)?.id || null;
      render();
    },
    region() {
      return mode === "regions" ? rowForRegion()?.region || null : null;
    },
    changeRegion(region, gesture) {
      const row = rowForRegion();
      if (!row) return;
      row.region = structuredClone(region);
      publish(gesture);
    },
    joint() {
      return mode === "rig" ? activeJoint : null;
    },
    jointHandles,
    changeJoint,
    selectAt(x, y) {
      if (mode !== "rig") return false;
      const path = preview?.pickPoseJoint?.(x, y, object.id);
      if (path === null || path === undefined) return false;
      commit();
      activeJoint = path;
      choose();
      return true;
    },
    dispose() {
      host.replaceChildren();
    },
  };
}
