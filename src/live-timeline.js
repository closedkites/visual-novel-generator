import { editPoseKey as openPoseKeyEditor } from "./edit-pose-key.js";
import { sceneLength } from "./composition.js";
import { EditHistory, restoreData } from "./edit-history.js";
import { drawTracks, focusTrack, setTrackPlayhead } from "./tracks.js";

// A playtest can be localized. Only copy timing fields back to its authored scene.
function copyTiming(from, to) {
  if (from.timeline) to.timeline = { ...from.timeline };
  for (const group of ["objects", "sounds", "dialogue"]) {
    const entries = new Map(from[group].map((entry) => [entry.id, entry]));
    for (const entry of to[group]) {
      const other = entries.get(entry.id);
      if (!other) continue;
      if (group === "objects") {
        if (other.animationTrack)
          entry.animationTrack = structuredClone(other.animationTrack);
        if (other.poseTrack?.keys.length)
          entry.poseTrack = structuredClone(other.poseTrack);
        else delete entry.poseTrack;
      } else entry.at = other.at;
    }
  }
}

export function editLiveTimeline({
  project,
  library,
  live,
  source,
  selected,
  modal,
  world,
  start,
  applied,
  tell,
}) {
  const draft = structuredClone(live);
  const draftProject = {
    ...project,
    poseClips: structuredClone(library.poseClips ?? []),
  };
  const history = new EditHistory();
  const readDraft = () => ({ scene: draft, poseClips: draftProject.poseClips });
  history.reset(readDraft());
  const byId = new Map(draft.objects.map((obj) => [obj.id, obj]));
  let duration = sceneLength(project, draft);
  let time = Math.min(start, duration),
    playing = false,
    raf = 0,
    last = 0;
  const el = (id) => document.getElementById(id);
  let dialog, host, play, clock, undo, redo;
  function preview() {
    const originalClip = world.interactionClip;
    const changed = [];
    try {
      world.interactionClip = null;
      for (const item of world.items.values()) {
        const candidate = byId.get(item.o.id);
        if (candidate) {
          changed.push([item, item.o]);
          item.o = candidate;
        }
      }
      world.frame(time, time);
    } finally {
      world.interactionClip = originalClip;
      for (const [item, original] of changed) item.o = original;
    }
    setTrackPlayhead(host, time);
    clock.textContent = time.toFixed(2) + " / " + duration.toFixed(2) + " s";
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(raf);
    play.textContent = "Phát thử";
  }
  function tick(now) {
    if (!playing || !dialog.open) return;
    const next = time + (now - last) / 1000;
    last = now;
    if (next >= duration && !draft.timeline?.loop) {
      time = duration;
      pause();
    } else time = next % duration;
    preview();
    if (playing) raf = requestAnimationFrame(tick);
  }
  function record() {
    history.record(readDraft());
  }
  function restore(direction) {
    const entry = history.step(direction);
    if (!entry) return;
    pause();
    restoreData(draft, entry.value.scene);
    restoreData(draftProject.poseClips, entry.value.poseClips);
    render();
  }
  function render() {
    undo.disabled = !history.canUndo;
    redo.disabled = !history.canRedo;
    duration = sceneLength(project, draft);
    drawTracks(host, draft, draftProject, duration, {
      time: () => time,
      object: () => selected,
      tell,
      seek(t) {
        pause();
        time = t;
        preview();
      },
      select(selection) {
        if (selection.kind === "object") selected = selection.id;
        render();
      },
      editPoseKey(actor, t) {
        pause();
        selected = actor.id;
        time = t;
        preview();
        // The pose editor reuses the studio dialog. Restore this same draft
        // after Save, Cancel, Escape, or the close button.
        if (
          openPoseKeyEditor({
            project: draftProject,
            scene: draft,
            object: actor,
            time,
            world,
            modal,
            error: (e) => tell(e?.message || String(e)),
            saved: record,
          })
        ) {
          dialog.addEventListener("close", () => queueMicrotask(open), {
            once: true,
          });
        }
      },
      changed() {
        record();
        render();
      },
    });
    preview();
  }
  function open() {
    modal(
      "Timeline của game scene",
      `<div class="live-timeline" id="liveTimeline">
    <div class="timeline-transport"><button type="button" class="outline" id="liveTimelinePlay">Phát thử</button>
    <output id="liveTimelineClock"></output>
    <div class="timeline-draft-history" role="group" aria-label="Lịch sử bản nháp timeline">
      <button type="button" class="outline" id="liveTimelineUndo" title="Hoàn tác (Ctrl hoặc ⌘ + Z)" aria-keyshortcuts="Control+Z Meta+Z">Hoàn tác</button>
      <button type="button" class="outline" id="liveTimelineRedo" title="Làm lại (Ctrl hoặc ⌘ + Shift + Z)" aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y Meta+Y">Làm lại</button>
    </div></div><div id="liveTimelineTracks"></div>
    <div class="dialogActions"><button type="button" class="outline" id="liveTimelineCancel">Hủy</button>
    <button type="button" class="accent" id="liveTimelineSave">Lưu timeline</button></div></div>`,
    );
    const panel = el("liveTimeline");
    dialog = panel.closest("dialog");
    host = el("liveTimelineTracks");
    play = el("liveTimelinePlay");
    clock = el("liveTimelineClock");
    undo = el("liveTimelineUndo");
    redo = el("liveTimelineRedo");
    undo.onclick = () => restore("undo");
    redo.onclick = () => restore("redo");
    function keyboard(event) {
      if (
        !panel.isConnected ||
        !panel.closest("dialog")?.open ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        !(event.ctrlKey || event.metaKey)
      )
        return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          target.closest(
            'textarea, select, input:not([type="button"]):not([type="checkbox"]):not([type="range"])',
          ))
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      restore(key === "y" || event.shiftKey ? "redo" : "undo");
    }
    document.addEventListener("keydown", keyboard, true);
    focusTrack(host, selected);
    play.onclick = () => {
      if (playing) return pause();
      if (time >= duration) time = 0;
      playing = true;
      last = performance.now();
      play.textContent = "Tạm dừng";
      raf = requestAnimationFrame(tick);
    };
    el("liveTimelineCancel").onclick = () => dialog.close();
    el("liveTimelineSave").onclick = () => {
      copyTiming(draft, source);
      if (draftProject.poseClips.length || library.poseClips)
        library.poseClips = structuredClone(draftProject.poseClips);
      dialog.close();
      applied();
    };
    dialog.addEventListener(
      "close",
      () => {
        document.removeEventListener("keydown", keyboard, true);
        pause();
      },
      { once: true },
    );
    render();
  }
  open();
}
