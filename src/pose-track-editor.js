import {
  applyPoseClip,
  buildPoseClip,
  deletePoseKey,
  poseTrackEnd,
  upsertPoseKey,
} from "./pose-track.js";
import { applyClipMotion, captureClipMotion } from "./pose-clip-motion.js";
import { MAX_TIMELINE_TIME, objectTrack } from "./timeline.js";

const pickedTime = (time) =>
  Math.min(MAX_TIMELINE_TIME, Math.max(0, Math.round(time * 1000) / 1000));
const within = (time, from, to) => time >= from && time <= to;
const seconds = (time) =>
  new Intl.NumberFormat("vi", { maximumFractionDigits: 9 }).format(time);
const setTrack = (object, track) => {
  if (track.keys.length) object.poseTrack = track;
  else delete object.poseTrack;
};

export function drawPoseTracks({
  dom,
  header,
  details,
  canvas,
  viewport,
  project,
  assets,
  models,
  state,
  redraw,
  api,
  horizon,
  duration,
  laneTime,
}) {
  const { el, button } = dom;
  const panel = (state.pose ??= {});
  if (!models.length && !project.poseClips?.length) return;

  const active =
    models.find((object) => object.id === api.object()) ??
    models.find((object) => object.id === panel.objectId) ??
    models[0];
  if (panel.pending && panel.pending.objectId !== active?.id)
    panel.pending = null;
  const library = button("Thư viện tư thế", "Thư viện tư thế", header);
  library.dataset.poseLibrary = "";
  library.setAttribute("aria-expanded", String(!!panel.open));
  library.onclick = () => {
    panel.open = !panel.open;
    panel.pending = null;
    redraw();
  };

  const visible = models.filter(
    (object) =>
      object === active ||
      object.poseTrack?.keys.length ||
      assets.get(object.asset)?.clips.length,
  );
  if (visible.length !== models.length) {
    const show = button(
      panel.showAll ? "Ẩn GLB chưa dùng" : "Hiện mọi GLB",
      "Hiện các GLB chưa có key hoặc hoạt ảnh",
      header,
    );
    show.setAttribute("aria-pressed", String(!!panel.showAll));
    show.onclick = () => {
      panel.showAll = !panel.showAll;
      redraw();
    };
  }
  const currentTime = (object) => {
    const time = api.time();
    return time === state.typedTime ||
      object.poseTrack?.keys.some((item) => item.time === time)
      ? time
      : pickedTime(time);
  };

  function select(object, keyTime) {
    state.selected = null;
    panel.objectId = object.id;
    panel.keyTime = keyTime;
    panel.pending = null;
    if (api.object() !== object.id)
      api.select({ kind: "object", id: object.id });
    else redraw();
  }

  function edit(object, time) {
    if (!api.editPoseKey) return;
    const key = object.poseTrack?.keys.find((item) => item.time === time);
    const position = key?.time ?? time;
    select(object, position);
    api.seek(position);
    api.editPoseKey(object, position, { isExisting: !!key });
  }

  function move(object, key, to) {
    if (key.time === to) return;
    if (
      object.poseTrack.keys.some((item) => item !== key && item.time === to)
    ) {
      api.tell("Thời điểm này đã có key tư thế. Hãy chọn thời điểm khác.");
      redraw();
      return;
    }
    try {
      const without = deletePoseKey(object.poseTrack, key.time);
      setTrack(object, upsertPoseKey(without, to, key.pose));
      state.selected = null;
      panel.objectId = object.id;
      panel.keyTime = to;
      panel.pending = null;
      if (api.object() !== object.id)
        api.select({ kind: "object", id: object.id });
      api.changed();
      api.seek(to);
    } catch (error) {
      api.tell(error.message);
      redraw();
    }
  }

  for (const object of panel.showAll ? models : visible) {
    const row = el("div", "timeline-row timeline-pose-row", null, canvas);
    row.dataset.poseRow = object.id;
    const clipRow = Array.from(canvas.children).find(
      (element) => element.dataset.trackObject === object.id,
    );
    if (clipRow) clipRow.after(row);
    const label = el("div", "timeline-label", null, row);
    const name = el("span", "timeline-name", "Tư thế · " + object.name, label);
    name.title = name.textContent;
    if (api.editPoseKey) {
      const add = button(
        "+",
        "Thêm key tư thế tại con trỏ · " + object.name,
        label,
      );
      add.dataset.addPoseKey = object.id;
      add.onclick = () => edit(object, currentTime(object));
    }
    const lane = el("div", "timeline-lane timeline-pose-lane", null, row);
    lane.onclick = (event) => {
      if (event.target !== lane) return;
      const time = pickedTime(laneTime(event, lane, horizon));
      select(object, null);
      api.seek(time);
    };
    for (const key of object.poseTrack?.keys ?? []) {
      const caption =
        (key.pose ? "Key tư thế" : "Key tư thế gốc") +
        " · " +
        object.name +
        " · " +
        seconds(key.time) +
        " s";
      const marker = button("", caption, lane);
      marker.classList.add("timeline-pose-key");
      marker.classList.toggle("timeline-rest-key", key.pose === null);
      marker.dataset.poseKeyTime = key.time;
      marker.setAttribute(
        "aria-pressed",
        String(
          active === object &&
            panel.objectId === object.id &&
            panel.keyTime === key.time &&
            !state.selected,
        ),
      );
      const position = (time) => {
        marker.style.left = time * state.pixelsPerSecond + "px";
        marker.classList.toggle("timeline-origin-key", time === 0);
      };
      const activate = () => {
        select(object, key.time);
        api.seek(key.time);
      };
      position(key.time);
      marker.onclick = (event) => {
        if (event.detail === 0) activate();
      };
      marker.onpointerdown = (event) => {
        if (event.button !== 0) return;
        const x = event.clientX,
          scroll = viewport.scrollLeft;
        marker.setPointerCapture(event.pointerId);
        let time = key.time;
        marker.onpointermove = (next) => {
          const distance = next.clientX - x + viewport.scrollLeft - scroll;
          if (Math.abs(distance) < 4 && time === key.time) return;
          time = pickedTime(key.time + distance / state.pixelsPerSecond);
          position(time);
        };
        function done(commit) {
          marker.onpointermove =
            marker.onpointerup =
            marker.onpointercancel =
              null;
          position(key.time);
          if (!commit) return;
          if (time === key.time) activate();
          else move(object, key, time);
        }
        marker.onpointerup = () => done(true);
        marker.onpointercancel = () => done(false);
      };
    }
  }

  const key =
    !state.selected &&
    panel.objectId === active?.id &&
    active?.poseTrack?.keys.find((item) => item.time === panel.keyTime);
  if (key) {
    details.classList.add("timeline-pose-details");
    const field = el("label", "timeline-setting", "Thời điểm key (s)", details);
    const input = el("input", null, null, field);
    input.type = "number";
    input.min = "0";
    input.max = MAX_TIMELINE_TIME;
    input.step = "any";
    input.value = key.time;
    input.dataset.poseKeyTimeInput = "";
    input.onchange = () => {
      if (input.value && input.reportValidity())
        move(active, key, input.valueAsNumber);
      else input.value = key.time;
    };
    if (api.editPoseKey) {
      const change = button(
        "Sửa tư thế",
        "Sửa tư thế tại key đã chọn",
        details,
      );
      change.dataset.editPoseKey = "";
      change.onclick = () => edit(active, key.time);
    }
    const remove = button("Xóa key", "Xóa key tư thế đã chọn", details);
    remove.dataset.deletePoseKey = "";
    remove.onclick = () => {
      setTrack(active, deletePoseKey(active.poseTrack, key.time));
      panel.keyTime = null;
      panel.pending = null;
      api.changed();
    };
  }
  if (!panel.open) return;

  const shelves = el("div", "timeline-pose-library", null, null);
  header.after(shelves);
  const choose = el(
    "label",
    "timeline-setting timeline-pose-target",
    "Asset nhận clip tư thế",
    shelves,
  );
  const target = el("select", null, null, choose);
  target.setAttribute("aria-label", "Asset nhận clip tư thế");
  for (const object of models) target.add(new Option(object.name, object.id));
  if (active) target.value = active.id;
  else {
    target.add(new Option("Scene này chưa có GLB", ""));
    target.disabled = true;
  }
  target.onchange = () =>
    select(
      models.find((object) => object.id === target.value),
      null,
    );

  const asset = assets.get(active?.asset);
  const author = el("form", "timeline-pose-form", null, shelves);
  const naming = el(
    "label",
    "timeline-setting timeline-pose-name",
    "Tên clip mới",
    author,
  );
  const clipName = el("input", null, null, naming);
  clipName.type = "text";
  clipName.maxLength = 120;
  clipName.required = true;
  clipName.value = panel.name ?? "";
  clipName.oninput = () => {
    panel.name = clipName.value;
  };
  const includeLabel = el("label", "timeline-inline", null, author);
  const include = el("input", null, null, includeLabel);
  include.type = "checkbox";
  include.disabled = !objectTrack(active, asset).length;
  include.checked = !include.disabled && (panel.includeMotion ?? true);
  include.onchange = () => {
    panel.includeMotion = include.checked;
  };
  includeLabel.append(" Kèm hoạt ảnh nền");
  const save = button(
    "Lưu clip",
    "Lưu các key của asset thành clip tư thế",
    author,
  );
  save.type = "submit";
  save.disabled = !active?.poseTrack?.keys.length;
  author.onsubmit = (event) => {
    event.preventDefault();
    if (!active?.poseTrack?.keys.length) return;
    const name = clipName.value.trim();
    if (!name) return api.tell("Hãy nhập tên clip tư thế.");
    try {
      const clip = buildPoseClip(active.poseTrack, active.modelPose, {
        id: crypto.randomUUID(),
        name,
        assetId: active.asset,
      });
      if (include.checked) {
        const motion = captureClipMotion(active, asset, poseTrackEnd(clip));
        if (motion) clip.motion = motion;
      }
      (project.poseClips ??= []).push(clip);
      panel.clipId = clip.id;
      panel.name = "";
      panel.pending = null;
      api.changed();
      api.tell("Đã lưu clip tư thế “" + name + "”.");
    } catch (error) {
      api.tell(error.message);
    }
  };

  const use = el("div", "timeline-pose-form", null, shelves);
  const pick = el(
    "label",
    "timeline-setting timeline-pose-name",
    "Clip đã lưu",
    use,
  );
  const clipSelect = el("select", null, null, pick);
  clipSelect.setAttribute("aria-label", "Clip đã lưu");
  const clips = project.poseClips ?? [];
  const compatible = clips.filter((clip) => clip.assetId === asset?.id);
  clipSelect.add(
    new Option(clips.length ? "Chọn clip" : "Chưa có clip đã lưu", ""),
  );
  for (const clip of clips) {
    const related = clip.assetId === asset?.id;
    const option = new Option(
      clip.name +
        " · " +
        seconds(poseTrackEnd(clip)) +
        " s" +
        (related ? "" : " · GLB khác"),
      clip.id,
    );
    option.disabled = !related;
    clipSelect.add(option);
  }
  const chosen =
    panel.clipId === ""
      ? undefined
      : (compatible.find((clip) => clip.id === panel.clipId) ?? compatible[0]);
  clipSelect.value = chosen?.id ?? "";
  clipSelect.disabled = !compatible.length;
  const apply = button(
    "Áp dụng tại con trỏ",
    "Áp dụng clip tư thế tại con trỏ",
    use,
  );
  apply.dataset.applyPoseClip = "";
  apply.disabled = !clipSelect.value;
  clipSelect.onchange = () => {
    panel.clipId = clipSelect.value;
    panel.pending = null;
    redraw();
  };

  function paste(clip, at, accept = false) {
    const end = at + poseTrackEnd(clip);
    if (end > MAX_TIMELINE_TIME)
      return api.tell("Clip vượt quá thời lượng tối đa của timeline.");
    const overlaps =
      active.poseTrack?.keys.filter((item) => within(item.time, at, end)) ?? [];
    // Existing GLB motion holds a frame across timeline gaps, too.
    const motionConflict =
      !!clip.motion && objectTrack(active, asset).length > 0;
    if (!accept && (overlaps.length || motionConflict)) {
      panel.pending = {
        clipId: clip.id,
        objectId: active.id,
        at,
        end,
        count: overlaps.length,
        motionConflict,
      };
      redraw();
      return;
    }
    try {
      const next = applyPoseClip(active.poseTrack, clip, at);
      applyClipMotion(active, clip, at, asset, duration);
      setTrack(active, next);
      state.selected = null;
      panel.objectId = active.id;
      panel.keyTime = at;
      panel.pending = null;
      api.changed();
      api.seek(at);
      api.tell("Đã áp dụng clip tư thế “" + clip.name + "”.");
    } catch (error) {
      api.tell(error.message);
    }
  }

  apply.onclick = () => {
    const clip = compatible.find((item) => item.id === clipSelect.value);
    if (active && clip) paste(clip, currentTime(active));
  };

  if (
    panel.pending &&
    panel.pending.objectId === active?.id &&
    panel.pending.clipId === chosen?.id
  ) {
    const { at, end, count, motionConflict } = panel.pending;
    const notice = el("div", "timeline-pose-confirm", null, shelves);
    const conflict = [
      count && count + " key tư thế",
      motionConflict && "hoạt ảnh nền",
    ]
      .filter(Boolean)
      .join(" và ");
    el(
      "span",
      null,
      "Thay " +
        conflict +
        " của " +
        active.name +
        " từ " +
        seconds(at) +
        " đến " +
        seconds(end) +
        " s?",
      notice,
    );
    const approve = button("Thay đoạn", "Xác nhận thay đoạn timeline", notice);
    approve.dataset.confirmPoseClip = "";
    approve.onclick = () => paste(chosen, at, true);
    const cancel = button("Hủy", "Hủy áp dụng clip tư thế", notice);
    cancel.onclick = () => {
      panel.pending = null;
      redraw();
    };
  }
}
