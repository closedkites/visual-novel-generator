import {
  clipDuration,
  clipSpan,
  MAX_TIMELINE_TIME,
  objectTrack,
  placeClip,
  trimClip,
} from "./timeline.js";
import { drawPoseTracks } from "./pose-track-editor.js";

const states = new WeakMap();
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const rounded = (n) => Math.round(n * 1000) / 1000;
function el(tag, className, text, parent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  parent?.append(node);
  return node;
}
function button(label, title, parent) {
  const node = el("button", "timeline-button", label, parent);
  node.type = "button";
  node.title = title;
  node.setAttribute("aria-label", title);
  return node;
}

export function setTrackPlayhead(host, seconds) {
  const state = states.get(host);
  if (!state?.cursor) return;
  state.cursor.style.left =
    state.labelWidth + state.pixelsPerSecond * seconds + "px";
  if (state.clock && document.activeElement !== state.clock)
    state.clock.value =
      seconds === state.typedTime ? seconds : rounded(seconds);
}

export function focusTrack(host, objectId) {
  const state = states.get(host);
  if (state) {
    state.selected = null;
    if (state.pose) {
      state.pose.keyTime = null;
      state.pose.objectId = objectId;
      state.pose.pending = null;
    }
  }
  host.dataset.focusTimelineObject = objectId;
}

export function drawTracks(host, scene, project, duration, api) {
  let state = states.get(host);
  if (!state || state.scene !== scene.id) {
    state = { scene: scene.id, zoom: 1, rows: 0 };
    states.set(host, state);
  }
  const scrollLeft = state.viewport?.scrollLeft ?? 0;
  const scrollTop = state.viewport?.scrollTop ?? 0;
  state.labelWidth = 135;
  const horizon = Math.min(
    MAX_TIMELINE_TIME,
    Math.max(8, Math.ceil(Math.max(duration, api.time()) * 1.15)),
  );
  const width = Math.max(260, host.clientWidth - state.labelWidth - 30);
  state.pixelsPerSecond = Math.min(
    640,
    Math.max(width / horizon, 68) * state.zoom,
  );
  const innerWidth = horizon * state.pixelsPerSecond;
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]));
  const animated = scene.objects.filter(
    (object) => assets.get(object.asset)?.clips.length,
  );
  const models = scene.objects.filter(
    (object) => assets.get(object.asset)?.kind === "glb",
  );
  const redraw = () => drawTracks(host, scene, project, duration, api);
  const focus = host.dataset.focusTimelineObject;
  if (focus) {
    delete host.dataset.focusTimelineObject;
    const object = animated.find(({ id }) => id === focus);
    const clip = object && objectTrack(object, assets.get(object.asset))[0];
    state.selected = clip ? { id: focus, clipId: clip.id } : null;
    state.pose ??= {};
    state.pose.objectId = focus;
    state.pose.keyTime = null;
  }
  if (
    state.selected &&
    !animated.some(
      (object) =>
        object.id === state.selected.id &&
        objectTrack(object, assets.get(object.asset)).some(
          (clip) => clip.id === state.selected.clipId,
        ),
    )
  ) {
    state.selected = null;
  }

  host.replaceChildren();
  const header = el("div", "timeline-header", null, host);
  el("strong", null, "Timeline đa asset", header);
  const control = el("label", "timeline-inline", null, header);
  const loop = el("input", null, null, control);
  loop.type = "checkbox";
  loop.checked = scene.timeline
    ? scene.timeline.loop
    : scene.objects.some((object) => object.animationTrack || object.poseTrack);
  loop.setAttribute("aria-label", "Lặp cả sequence");
  control.append(" Lặp cả sequence");
  loop.onchange = () => {
    scene.timeline = { ...scene.timeline, loop: loop.checked };
    api.changed();
  };
  const clockLabel = el(
    "label",
    "timeline-inline timeline-clock",
    "Con trỏ (s)",
    header,
  );
  const clock = el("input", null, null, clockLabel);
  state.clock = clock;
  clock.type = "number";
  clock.min = "0";
  clock.max = MAX_TIMELINE_TIME;
  clock.step = "any";
  clock.onchange = () => {
    if (!clock.value || !clock.reportValidity()) {
      clock.value = api.time();
      return;
    }
    const position = clock.valueAsNumber;
    state.typedTime = position;
    api.seek(position);
    if (position > horizon) redraw();
    const view = state.viewport;
    const target = state.labelWidth + position * state.pixelsPerSecond;
    if (
      target - view.scrollLeft < state.labelWidth ||
      target - view.scrollLeft > view.clientWidth
    )
      view.scrollLeft = Math.max(0, target - view.clientWidth / 2);
  };
  clock.onkeydown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      clock.blur();
    }
  };
  const zoomLabel = el(
    "label",
    "timeline-inline timeline-zoom",
    "Thu phóng",
    header,
  );
  const zoom = el("input", null, null, zoomLabel);
  zoom.type = "range";
  zoom.min = ".35";
  zoom.max = "3";
  zoom.step = ".05";
  zoom.value = state.zoom;
  zoom.setAttribute("aria-label", "Thu phóng timeline");
  zoom.onchange = () => {
    state.zoom = zoom.valueAsNumber;
    drawTracks(host, scene, project, duration, api);
  };

  const details = el("div", "timeline-details", null, host);
  const viewport = el("div", "timeline-viewport", null, host);
  state.viewport = viewport;
  const canvas = el("div", "timeline-canvas", null, viewport);
  canvas.style.width = state.labelWidth + innerWidth + "px";
  canvas.style.setProperty("--timeline-label", state.labelWidth + "px");
  const ruler = el("div", "timeline-row timeline-ruler", null, canvas);
  el("div", "timeline-label", "Giây", ruler);
  const marks = el("div", "timeline-marks", null, ruler);
  const ideal = Math.max(62 / state.pixelsPerSecond, horizon / 160);
  const power = 10 ** Math.floor(Math.log10(ideal));
  const tick = ([1, 2, 5, 10].find((n) => power * n >= ideal) ?? 10) * power;
  canvas.style.setProperty(
    "--timeline-tick",
    tick * state.pixelsPerSecond + "px",
  );
  for (let time = 0; time <= horizon; time += tick) {
    const label = el("span", "timeline-tick", rounded(time) + "", marks);
    label.style.left = time * state.pixelsPerSecond + "px";
  }
  const xTime = (event, lane, limit = duration) =>
    clamp(
      (event.clientX - lane.getBoundingClientRect().left) /
        state.pixelsPerSecond,
      0,
      limit,
    );
  marks.onpointerdown = (event) => {
    if (event.button !== 0) return;
    marks.setPointerCapture(event.pointerId);
    api.seek(xTime(event, marks, horizon));
  };
  marks.onpointermove = (event) => {
    if (marks.hasPointerCapture(event.pointerId))
      api.seek(xTime(event, marks, horizon));
  };

  function drawBlock(lane, row, data, label, type) {
    const block = el("div", "timeline-block", null, lane);
    const control = button(
      label,
      label + " · " + rounded(data.at) + " s",
      block,
    );
    block.dataset.track = type;
    block.dataset.clipId = data.id;
    const left =
      type === "object"
        ? el("span", "timeline-edge timeline-edge-start", null, block)
        : null;
    const right =
      type === "object"
        ? el("span", "timeline-edge timeline-edge-end", null, block)
        : null;
    if (left) left.setAttribute("aria-hidden", "true");
    if (right) right.setAttribute("aria-hidden", "true");
    if (
      type === "object" &&
      state.selected?.id === row.id &&
      state.selected.clipId === data.id
    ) {
      control.setAttribute("aria-pressed", "true");
      block.classList.add("active");
    }
    const position = (value) => {
      block.style.left = value.at * state.pixelsPerSecond + "px";
      block.style.width =
        Math.max(
          9,
          (type === "object" ? clipSpan(value) : value.span) *
            state.pixelsPerSecond,
        ) + "px";
    };
    position(data);
    const activate = () => {
      if (type === "object") {
        state.selected = { id: row.id, clipId: data.id };
        if (api.object() !== row.id) api.select({ kind: "object", id: row.id });
        else drawTracks(host, scene, project, duration, api);
      } else {
        api.select({ kind: type, id: data.id });
      }
      api.seek(data.at);
    };
    control.onclick = (event) => {
      if (event.detail === 0) activate();
    };
    block.onpointerdown = (event) => {
      if (event.button !== 0) return;
      const start = event.clientX,
        scroll = viewport.scrollLeft;
      const edge =
        event.target === left ? "start" : event.target === right ? "end" : null;
      block.setPointerCapture(event.pointerId);
      let modified = null;
      block.onpointermove = (move) => {
        const delta = move.clientX - start + viewport.scrollLeft - scroll;
        if (Math.abs(delta) < 4 && !modified) return;
        const seconds = delta / state.pixelsPerSecond;
        if (type === "object") {
          const all = objectTrack(row, assets.get(row.asset));
          modified = edge
            ? trimClip(
                all,
                data,
                edge,
                rounded(
                  data.at + (edge === "end" ? clipSpan(data) : 0) + seconds,
                ),
                clipDuration(assets.get(row.asset), data.clip),
              )
            : placeClip(all, data, rounded(data.at + seconds));
        } else {
          modified = {
            ...data,
            at: clamp(rounded(data.at + seconds), 0, MAX_TIMELINE_TIME),
          };
        }
        if (modified) position(modified);
      };
      function finish(commit) {
        block.onpointermove = block.onpointerup = block.onpointercancel = null;
        if (!commit || !modified) {
          position(data);
          if (commit) activate();
          return;
        }
        if (type === "object") {
          state.selected = { id: row.id, clipId: data.id };
          commitClip(row, modified);
        } else {
          const item = (type === "sound" ? scene.sounds : scene.dialogue).find(
            ({ id }) => id === data.id,
          );
          item.at = modified.at;
          api.changed();
        }
      }
      block.onpointerup = () => finish(true);
      block.onpointercancel = () => finish(false);
    };
    return block;
  }

  function commitClip(object, clip, remove = false) {
    const clips = objectTrack(object, assets.get(object.asset)).filter(
      ({ id }) => id !== clip.id,
    );
    if (!remove) clips.push(clip);
    object.animationTrack = clips.sort((a, b) => a.at - b.at);
    scene.timeline ??= { loop: true };
    api.changed();
    if (!remove) api.seek(clip.at);
  }

  for (const object of animated) {
    const asset = assets.get(object.asset);
    const clips = objectTrack(object, asset);
    const row = el("div", "timeline-row", null, canvas);
    row.dataset.trackObject = object.id;
    const label = el("div", "timeline-label", null, row);
    const name = el("span", "timeline-name", object.name, label);
    name.title = object.name;
    const add = button("+", "Thêm clip · " + object.name, label);
    add.dataset.addTrackClip = object.id;
    add.onclick = () => {
      const source =
        asset.clips[
          (asset.clips.indexOf(clips.at(-1)?.clip) + 1) % asset.clips.length
        ];
      const candidate = {
        id: crypto.randomUUID(),
        clip: source,
        at: 0,
        start: 0,
        end: clipDuration(asset, source),
        repeat: 1,
        rate: 1,
      };
      const desired = Math.max(
        api.time(),
        ...clips.map((clip) => clip.at + clipSpan(clip)),
      );
      const result = placeClip(clips, candidate, desired);
      if (!result) return api.tell("Không đủ thời gian trống để thêm clip.");
      state.selected = { id: object.id, clipId: result.id };
      commitClip(object, result);
    };
    const lane = el("div", "timeline-lane", null, row);
    lane.onclick = (event) => {
      if (event.target === lane) api.seek(xTime(event, lane));
    };
    for (const clip of clips)
      drawBlock(
        lane,
        object,
        clip,
        clip.holdAt === undefined ? clip.clip : clip.clip + " · Giữ khung",
        "object",
      );
  }

  drawPoseTracks({
    dom: { el, button },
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
    horizon: Math.min(horizon, MAX_TIMELINE_TIME),
    duration,
    laneTime: xTime,
  });

  for (const [type, label, entries] of [
    [
      "sound",
      "Âm thanh",
      scene.sounds.map((a) => ({
        id: a.id,
        at: a.at,
        span: a.end - a.start,
        title: project.media.find((m) => m.id === a.media)?.name || "Âm thanh",
      })),
    ],
    [
      "talk",
      "Hội thoại",
      scene.dialogue.map((d) => ({
        id: d.id,
        at: d.at,
        span: d.length,
        title: [d.speaker, d.text].filter(Boolean).join(" · "),
      })),
    ],
  ]) {
    const row = el("div", "timeline-row", null, canvas);
    el("div", "timeline-label", label, row);
    const lane = el("div", "timeline-lane", null, row);
    lane.onclick = (event) => {
      if (event.target === lane) api.seek(xTime(event, lane));
    };
    const ends = [];
    for (const clip of entries.sort((a, b) => a.at - b.at)) {
      let level = ends.findIndex((end) => end <= clip.at);
      if (level < 0) level = ends.length;
      ends[level] = clip.at + clip.span;
      drawBlock(lane, null, clip, clip.title, type).style.top =
        3 + level * 24 + "px";
    }
    lane.style.minHeight = Math.max(30, ends.length * 24 + 6) + "px";
  }
  state.cursor = el("div", "timeline-cursor", null, canvas);
  state.cursor.setAttribute("aria-hidden", "true");
  setTrackPlayhead(host, api.time());
  viewport.scrollLeft = scrollLeft;
  viewport.scrollTop = scrollTop;

  const target = animated.find(({ id }) => id === state.selected?.id);
  if (!target) return;
  const asset = assets.get(target.asset);
  const clips = objectTrack(target, asset);
  const clip = clips.find(({ id }) => id === state.selected.clipId);
  if (!clip) return;
  const change = (next, move = false) => {
    const result = placeClip(clips, next, next.at);
    if (result && (move || Math.abs(result.at - next.at) < 1e-6))
      commitClip(target, result);
    else {
      api.tell("Không đủ thời gian trống cho độ dài clip này.");
      drawTracks(host, scene, project, duration, api);
    }
  };
  const title = el("label", "timeline-setting", "Clip", details);
  const choose = el("select", null, null, title);
  choose.setAttribute("aria-label", "Tên clip timeline");
  for (const name of asset.clips) choose.add(new Option(name, name));
  choose.value = clip.clip;
  choose.onchange = () => {
    const { holdAt, ...next } = clip;
    change({
      ...next,
      clip: choose.value,
      start: 0,
      end: clipDuration(asset, choose.value),
    });
  };
  function numberField(label, value, min, max, step, apply) {
    const wrap = el("label", "timeline-setting", label, details);
    const input = el("input", null, null, wrap);
    input.type = "number";
    input.min = min;
    input.max = max;
    input.step = step;
    input.value = rounded(value);
    input.setAttribute("aria-label", label);
    input.onchange = () => {
      if (input.value !== "" && input.reportValidity())
        apply(input.valueAsNumber);
      else input.value = rounded(value);
    };
  }
  const sourceEnd = clipDuration(asset, clip.clip);
  numberField("Vị trí clip (s)", clip.at, 0, MAX_TIMELINE_TIME, "any", (at) =>
    change({ ...clip, at }, true),
  );
  numberField(
    "Cắt từ (s)",
    clip.start,
    0,
    Math.max(0, clip.end - 0.000001),
    "any",
    (start) => change({ ...clip, start }),
  );
  numberField(
    "Cắt đến (s)",
    clip.end,
    clip.start + 0.000001,
    sourceEnd,
    "any",
    (end) => change({ ...clip, end }),
  );
  numberField("Lặp đoạn", clip.repeat, 1, 999, 1, (repeat) =>
    change({ ...clip, repeat }),
  );
  numberField("Tốc độ đoạn", clip.rate, 0.001, 999, "any", (rate) =>
    change({ ...clip, rate }),
  );
  const remove = button("Xóa clip", "Xóa clip đã chọn", details);
  remove.onclick = () => {
    state.selected = null;
    commitClip(target, clip, true);
  };
}
