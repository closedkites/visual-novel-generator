import { scenePackage, playerParts, readBoot } from "./player-export.js";
import { EditHistory, restoreData } from "./edit-history.js";
import { editPoseKey as openPoseKeyEditor } from "./edit-pose-key.js";
import { editLiveTimeline } from "./live-timeline.js";
import { quickTransformPanel, bindQuickTransform } from "./transform-panel.js";
import { pickLiveAsset, editLiveCamera } from "./live-asset-tools.js";
import {
  editModelParts,
  snowmanSampleAsset,
  addSnowmanSample,
} from "./part-editor.js";
import { createAssetStudioTools } from "./asset-studio-tools.js";
import { installPartEditing } from "./part-shapes.js";
import { SceneInteraction } from "./scene-interaction.js";
import {
  pickSceneTemplate,
  editSceneTemplate,
  sceneTemplateUsesScene,
  sceneTemplateUsesObject,
} from "./scene-templates.js";
import { hasSceneFailureRoute, gainAffection } from "./summer-rules.js";
import { GameShell, editGameShell } from "./game-shell.js";
import { editLiveContext } from "./summer-live-editor.js";
import { localizeProject, localizePlayerDOM } from "./localization.js";
import { editTranslations } from "./localization-editor.js";
import { attachLiveDrag, editActorPose, editStoryLine } from "./live-stage.js";
import { captureScene, restoreScene } from "./game-progress.js";
import {
  summerProject,
  familyMarks,
  summerProjectId,
  openStudioProject,
} from "./summer-project.js";
import { SummerPlayer } from "./summer-player.js";
import { editSummerCalendar, editTasks } from "./summer-editor.js";
import { artSrc } from "./story-art.js";
import { Novel } from "./novel.js";
import { prepareProject, storyNode } from "./story-model.js";
import {
  projects,
  currentProject,
  loadProject,
  storeProject,
  ensureLibraryProject,
  deleteProject,
} from "./project-store.js";
import roomSheet from "./room-sheet.jpg";
import { drawTracks, focusTrack, setTrackPlayhead } from "./tracks.js";
import { hasSceneTimeline, timelineTime, timelineWrapped } from "./timeline.js";
import { roomCatalog, createRoom, roomKinds } from "./interiors.js";
import { Soundtrack, Overlay } from "./media.js";
import { Director, editCuts } from "./director.js";
import { duplicate, sceneLength } from "./composition.js";
import { World, inspect, parsedGlb, releaseParsed } from "./world.js";
import { installSoftBodies } from "./soft-body-world.js";
import { openAssetEditor } from "./asset-editor.js";
import { readEmbeddedGlb } from "./embedded-gltf.js";
import { jsonParts, parseJsonBlob } from "./big-json.js";
import { roomForFiles } from "./storage-health.js";
import { longPress } from "./touch.js";
import { contactPartners, connectCharacters } from "./contacts.js";
import { rigOf } from "./ik-pins.js";
import { autoMapBones, rigBones, missingCore } from "./humanoid.js";
import {
  example,
  novelDemo,
  stage,
  instance,
  uid,
  validate,
  Session,
} from "./model.js";
const $ = (id) => document.getElementById(id),
  esc = (v) =>
    String(v).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const paths = {
  camera: "M3 7h4l2-3h6l2 3h4v13H3z M15 13a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  cube: "m12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5 M12 12v10 M7.4 4.6l9.2 5.1",
  layers: "m12 3 10 6-10 6L2 9z M3 13l9 5 9-5 M3 17l9 5 9-5",
  blocks: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  play: "m7 4 12 8-12 8z",
  pause: "M8 5v14 M16 5v14",
  export: "M12 15V3 m-4 4 4-4 4 4 M4 14v6h16v-6",
  import: "M12 3v12 m-4-4 4 4 4-4 M4 16v5h16v-5",
  edit: "m4 16-1 5 5-1L20 8l-4-4z M14 6l4 4",
  grid: "M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18 M15 3v18",
  frame: "M9 3H3v6 M15 3h6v6 M21 15v6h-6 M3 15v6h6",
  sequence: "M2 6h7v12H2z M15 6h7v12h-7z M9 12h6",
  sliders: "M3 6h4m4 0h10 M3 12h11m4 0h3 M3 18h6m4 0h8 M7 3v6 M14 9v6 M9 15v6",
  close: "m5 5 14 14 M19 5 5 19",
  eye: "M2 12q10-14 20 0-10 14-20 0z M14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  off: "m3 3 18 18 M3 11q3-4 5-5 M12 5q6 0 10 7l-3 4 M3 12q4 8 13 7",
  actor: "M8 6a4 4 0 1 0 8 0 4 4 0 0 0-8 0 M4 21v-3q0-6 8-6t8 6v3z",
  chev: "m8 10 4 4 4-4",
  move: "M12 2v20 M2 12h20 M9 5l3-3 3 3 M9 19l3 3 3-3 M5 9l-3 3 3 3 M19 9l3 3-3 3",
  rotate: "M4 9a8 8 0 1 1 1 9 M4 3v6h6",
  scale: "M3 13h8v8H3z M14 3h7v7 M21 3 11 13",
  select: "m5 3 15 10-8 1-4 7z",
  anim: "M3 6h18v14H3z M3 10h18 M7 6l3 4 M13 6l3 4",
  stop: "M5 5h14v14H5z",
  folder: "M2 6h8l2 2h10v12H2z",
  lock: "M6 10h12v10H6z M8 10V7a4 4 0 0 1 8 0v3",
  unlock: "M6 10h12v10H6z M8 10V7a4 4 0 0 1 7.5-2",
  pose: "M12 5a2 2 0 1 0 0-.01 M12 7v6 M12 13l-3 7 M12 13l3 7 M12 9l-5-3 M12 9l5 2",
  check: "m4 12 5 5L20 6",
  trash: "M4 6h16 M7 6l1 15h8l1-15 M9 6V3h6v3",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
const boot = readBoot(document),
  embedded = !!boot;
const pristine = embedded ? "" : "<!doctype html>" + document.documentElement.outerHTML;
let project = boot ? openStudioProject(boot.project || boot) : null,
  index = 0,
  selected,
  world,
  session,
  tab = "object",
  mode = "translate",
  moving = true,
  status = "",
  saveVersion = 0,
  toastTimer,
  last = performance.now(),
  pending = 0,
  sceneLoad = 0;
const scene = () => project.scenes[index],
  object = () => scene().objects.find((o) => o.id === selected),
  asset = (id) => project.assets.find((a) => a.id === id);
let playhead = 0,
  extent = 5;
const audio = new Soundtrack(error);
function seek(time) {
  playhead = Math.max(0, time);
  moving = false;
  audio.clear();
  hdr();
  updateTime();
  world?.frame(playhead);
  overlay.frame(playhead, session, director.previewLocked);
}
function updateTime() {
  if (!session) {
    $("scrub").max = Math.max(extent, playhead);
    $("scrub").value = playhead;
    $("clock").textContent = playhead.toFixed(2) + " s";
    setTrackPlayhead($("timeTracks"), playhead);
  }
}
function rebuildOverlay() {
  overlay.rebuild(scene(), project, !!session);
  extent = sceneLength(project, scene());
  overlay.frame(playhead, session, director.previewLocked);
}
const api = {
  scene,
  project: () => project,
  time: () => Math.round(playhead * 100) / 100,
  seek,
  save,
  tell,
  modal,
  confirm: removeConfirm,
  renderInspector: inspector,
  overlay: rebuildOverlay,
  previewOverlay: () =>
    overlay.frame(playhead, session, director.previewLocked),
  audio,
  mark: (id) => overlay.mark(id),
  openDirector: () => {
    tab = "director";
    inspector();
  },
};
const director = new Director(api);
const overlay = new Overlay(
  $("overlays"),
  (id) => director.chooseLayer(id),
  () => {
    inspector();
    save();
  },
  (action) => {
    if (!session) return;
    if (action === "hit") hit();
    if (action === "next" && index < session.unlocked) playScene(index + 1);
    if (action === "rest") toggleRest();
  },
);
function audioControl() {
  if (sourceProject && runStarted) {
    shell.setPreference({ sound: !shell.preferences.sound });
    return;
  }
  if (audio.enabled) {
    audio.enabled = false;
    audio.clear();
    audioButtons();
    return;
  }
  audio.enable().then(audioButtons);
}
function audioButtons() {
  for (const id of ["audioOn", "playAudio"])
    if ($(id)) $(id).textContent = audio.enabled ? "Tắt âm" : "Bật âm";
}
$("audioOn").onclick = audioControl;
$("scrub").oninput = (e) => seek(e.target.valueAsNumber);
function refreshTracks() {
  if ($("timeTracks").hidden || session) return;
  extent = sceneLength(project, scene());
  drawTracks($("timeTracks"), scene(), project, extent, {
    seek, tell,
    time: () => playhead,
    object: () => selected,
    editPoseKey(actor, time) {
      seek(time);
      openPoseKeyEditor({ project, scene: scene(), object: actor, time, world, modal, error,
        saved() { refreshTracks(); seek(time); save(); },
      });
    },
    select(b) {
      if (b.kind === "object") choose(b.id, false);
      else {
        director.kind = b.kind;
        director.id = b.id;
        tab = "director";
        inspector();
      }
    },
    changed() {
      audio.clear();
      refreshTracks();
      playhead = Math.min(playhead, extent);
      updateTime();
      world?.frame(playhead);
      save();
    },
  });
}
function showObjectTrack() {
  focusTrack($("timeTracks"), selected);
  $("timeTracks").hidden = false;
  $("showTracks").setAttribute("aria-expanded", "true");
  refreshTracks();
}
$("showTracks").onclick = () => {
  const panel = $("timeTracks");
  panel.hidden = !panel.hidden;
  $("showTracks").setAttribute("aria-expanded", String(!panel.hidden));
  refreshTracks();
};
let view = "story";
const temporaryProjects = new Map();
const novel = new Novel({
  project: () => project,
  localize: translateSurface,
  save,
  tell,
  modal,
  confirm: removeConfirm,
  download,
  editScene: (id) => showScenes(project.scenes.findIndex((s) => s.id === id)),
  storyMode: (running) => showStory(running),
  runScenes: (a, b) => beginStoryGame(a, b),
  complete: () =>
    eventToHost("complete", { mode: "story", nodeId: novel.current }),
});
let summerRoomSet;
const summer = new SummerPlayer({
  devEditing: editActive,
  editContext: contextEdit,
  openMenu: openGameMenu,
  soundPreference: (sound) => shell.setPreference({ sound }),
  language: () => runtimeLanguage,
  translate: translateSurface,
  setSound(on) {
    if (on) {
      audio.enable().then(audioButtons);
    } else {
      audio.enabled = false;
      audio.clear();
      audioButtons();
    }
  },
  project: () => project,
  showRoom: (id, people, room, shift) => {
    const authored = project.story.nodes.find(
      (n) => n.id === "visit-" + room?.id,
    );
    const isHome = id === room?.sceneId;
    const threshold = id === room?.sceneId + "#threshold";
    const cover = summer.view === "title" || summer.view === "restart";
    summerRoomSet = project.scenes.find((sc) => sc.id === id);
    if (novel.stage)
      novel.stage.onPersonPick = (who) => summer.interactWithPerson(who);
    novel.stage?.set(project, {
      ...authored,
      type: "line",
      room: isHome ? authored?.room || room?.template : room?.template,
      background: isHome ? authored?.background || "" : "",
      threshold,
      cameraFx:
        isHome && !cover ? (room?.cameraFx ?? authored?.cameraFx) : undefined,
      cameraFxOff:
        isHome &&
        (room?.cameraFxOff || (!room?.cameraFx && authored?.cameraFxOff)),
      cameraEntryKey: "summer:" + room.id,
      suppressCamera: cover || summer.view !== "play" || !isHome,
      setId: threshold
        ? room.sceneId
        : isHome && authored
          ? authored.setId
          : id,
      occupants: people || [],
      shift,
      cast: {
        ...authored?.cast,
        center: { x: -1.48, y: 0.04, z: 1.06, yaw: -30, scale: 0.96 },
        ...Object.fromEntries(
          (people || []).flatMap((who, i) => {
            const pose = room?.cast?.[who];
            return pose ? [[["left", "right", "center"][i], pose]] : [];
          }),
        ),
        ...(cover
          ? {
              left: familyMarks[0],
              right: familyMarks[1],
              center: familyMarks[2],
            }
          : {}),
      },
    });
  },
  launch: (id) => beginStoryGame(id, id),
  exit: () => (sourceProject ? exitRun() : stop()),
  complete: (state) => {
    const sceneId = project.summer.endings.find(
      (e) => e.id === state.endingId,
    )?.sceneId;
    const sceneIndex = project.scenes.findIndex((s) => s.id === sceneId);
    eventToHost("complete", {
      mode: "summer",
      ending: state.endingId,
      sceneId,
      sceneIndex,
      sceneName: project.scenes[sceneIndex]?.name,
    });
  },
});
let sourceProject = null,
  runtimeMode = "story",
  runtimeLanguage = "en",
  devSession = false,
  liveEditing = false,
  runStarted = false;
let editorView = "story",
  editorIndex = 0,
  lastProgressWrite = 0;
const checkpointCache = new Map(),
  wiredWorlds = new WeakSet();
const authoredProject = () => sourceProject || project;
const sceneHistory = new EditHistory();
let historyOwner,
  editOrigin,
  runNumber = 0;
function editingScene() {
  return (
    !embedded && view === "scene" && (sourceProject ? editActive() : !session)
  );
}
function editLocation() {
  return {
    sceneId: scene().id,
    selected,
    tab,
    directorKind: director.kind,
    layer: director.id,
    previewLocked: director.previewLocked,
    time: playhead,
    moving,
  };
}
function historyAvailable(direction) {
  const change = sceneHistory.peek(direction)?.metadata;
  if (!change) return false;
  return (
    !sourceProject ||
    (change.run === runNumber &&
      change.before.sceneId === scene().id &&
      change.after.sceneId === scene().id)
  );
}
function syncHistoryControls() {
  const group = $("sceneHistory");
  group.hidden = !editingScene();
  if (group.hidden) return;
  const owner = authoredProject();
  if (historyOwner !== owner) {
    sceneHistory.reset(owner);
    historyOwner = owner;
    editOrigin = null;
  }
  const parent = sourceProject
    ? $("liveAssets").parentNode
    : $("rename").parentNode;
  if (group.parentNode !== parent) {
    if (sourceProject) parent.insertBefore(group, $("liveAssets"));
    else parent.append(group);
  }
  $("sceneUndo").disabled = !historyAvailable("undo");
  $("sceneRedo").disabled = !historyAvailable("redo");
}
function rememberEditLocation() {
  if (project && editingScene()) editOrigin = editLocation();
}
document.addEventListener("pointerdown", rememberEditLocation, true);
document.addEventListener("keydown", rememberEditLocation, true);
function captureSceneEdit(owner) {
  if (editingScene()) {
    syncHistoryControls();
    const after = editLocation();
    sceneHistory.record(owner, {
      before: editOrigin || after,
      after,
      run: sourceProject ? runNumber : 0,
    });
    editOrigin = after;
    syncHistoryControls();
  } else if (historyOwner === owner) {
    sceneHistory.sync(owner);
  }
}
function stepSceneHistory(direction) {
  if (
    !editingScene() ||
    $("dialog").open ||
    world?.transform.dragging ||
    !historyAvailable(direction)
  )
    return;
  const { value, metadata } = sceneHistory.step(direction);
  const location = direction === "undo" ? metadata.before : metadata.after;
  const oldId = scene().id,
    oldCamera = JSON.stringify(scene().camera);
  const orbit = world?.cameraPose();
  // An edited GLB can keep its ID but have different bytes. The parsed
  // model cache is keyed by asset identity, so replace changed assets.
  const restoredAssets = new Map(value.assets.map(a => [a.id, a]));
  const owner = authoredProject();
  owner.assets = owner.assets.filter(a => a.kind !== "glb" || a.data === restoredAssets.get(a.id)?.data);
  restoreData(owner, value);
  editOrigin = null;
  if (sourceProject) {
    applyLanguage(runtimeLanguage, true);
    hdr();
    checkpoint();
  } else {
    const target = project.scenes.findIndex((s) => s.id === location.sceneId);
    const dest =
      target >= 0 ? target : Math.min(index, project.scenes.length - 1);
    const sameCamera =
      oldId === project.scenes[dest].id &&
      oldCamera === JSON.stringify(project.scenes[dest].camera);
    tab = location.tab;
    moving = location.moving;
    library();
    go(dest, location, sameCamera ? orbit : null);
  }
  save(false, false);
}
$("sceneUndo").onclick = () => stepSceneHistory("undo");
$("sceneRedo").onclick = () => stepSceneHistory("redo");
let sceneFacts = { affection: {}, quests: [] };
let sceneEntry;
function interactionContext() {
  if (!summer.active || !summer.state) return sceneFacts;
  return {
    affection: { ...sceneFacts.affection, ...summer.state.affection },
    quests: [
      ...new Set([
        ...sceneFacts.quests,
        ...(summer.state.sceneQuests || []),
        ...summer.state.completedActivities,
      ]),
    ],
  };
}
const interaction = new SceneInteraction({
  language: () => runtimeLanguage,
  context: interactionContext,
  setContext(next) {
    sceneFacts = next;
    if (summer.active && summer.state) {
      const state = summer.state;
      const deltas = Object.fromEntries(
        Object.entries(state.affection).flatMap(([id, value]) =>
          Number.isFinite(next.affection[id]) && next.affection[id] !== value
            ? [[id, next.affection[id] - value]]
            : [],
        ),
      );
      summer.state = {
        ...state,
        ...(Object.keys(deltas).length
          ? gainAffection(summer.config, state, deltas)
          : {}),
        sceneQuests: next.quests,
      };
      summer.save();
    }
  },
  setTouch(spec) {
    world?.setTouchZones(
      spec && {
        ...spec,
        onTouch: ({ zoneId, kind }) => interaction.touchZone(zoneId, kind),
      },
    );
  },
  image: (id) =>
    project.media.find((m) => m.id === id && m.kind === "image")?.data || "",
  playClip(actorId, clip) {
    if (world)
      world.interactionClip =
        actorId && clip ? { actorId, clip, start: playhead } : null;
  },
  outcome({ result, from, nextSceneId, choiceId, text }) {
    if (!session) return;
    if (choiceId) session.selectedResponse = choiceId;
    if (result === "branch") {
      const dest = project.scenes.findIndex((s) => s.id === nextSceneId);
      if (dest < 0) return tell("Không tìm thấy scene đích.");
      start(dest, dest, true);
      eventToHost("scenechange");
    } else {
      const previous = session;
      handleResult(result, from ?? index);
      if (text && session === previous) {
        status = text;
        updateHud();
      }
    }
    checkpoint();
  },
  changed: () => checkpoint(),
});
function editActive() {
  return !embedded && devSession && liveEditing && runStarted && !shell.isOpen;
}
function checkpointKey() {
  return [
    "vn-progress",
    embedded ? "game" : "studio",
    authoredProject()?.projectId,
    runtimeMode,
  ].join(":");
}
function readCheckpoint() {
  const key = checkpointKey();
  try {
    return JSON.parse(localStorage.getItem(key)) || checkpointCache.get(key);
  } catch {
    return checkpointCache.get(key);
  }
}
function hasGameSave() {
  if (runtimeMode === "story" && authoredProject().summer) {
    const key =
      "vn-summer:1:" +
      (embedded ? "export" : "preview") +
      ":" +
      authoredProject().projectId;
    try {
      if (JSON.parse(localStorage.getItem(key))?.state) return true;
    } catch {}
    return !!(summer.saveKey === key && summer.saved?.state);
  }
  return !!readCheckpoint();
}
function checkpoint() {
  if (!sourceProject || !runStarted || runtimeMode === "scene-preview") return;
  if (summer.active) summer.save();
  const record = {
    node: novel.running ? novel.current : null,
    finished: novel.running && novel.finished,
    scene: captureScene(session, playhead),
    sceneEntry: session ? sceneEntry : null,
    interaction: session && interaction.active ? interaction.snapshot() : null,
    sceneFacts,
    novelRoute: novel.sceneRouteSnapshot(),
    summerActivity: summer.state?.activityId || null,
  };
  const key = checkpointKey();
  checkpointCache.set(key, record);
  try {
    localStorage.setItem(key, JSON.stringify(record));
  } catch {}
}
function setupGame(scope) {
  editGameShell(authoredProject(), {
    scope,
    modal,
    save,
    error,
    onChange: () => {
      shell.refresh();
    },
  });
}
function translateSurface(el) {
  if (sourceProject && el) localizePlayerDOM(el, runtimeLanguage);
}
function applyLanguage(lang, force = false) {
  if (!sourceProject || (!force && lang === runtimeLanguage)) return;
  runtimeLanguage = lang;
  project = localizeProject(sourceProject, lang);
  project.assets = sourceProject.assets;
  project.media = sourceProject.media;
  document.documentElement.lang = lang;
  if (summer.active) {
    summer.bindProject(project);
    if (summer.state && summer.view !== "activity") summer.paint();
  } else if (novel.running && view === "story") {
    novel.draw();
  }
  if (session) {
    session.scenes = project.scenes;
    const time = playhead;
    go(session.i);
    playhead = time;
    hud();
  }
  if (novel.running && !summer.active) translateSurface($("vnLayer"));
}
function afterLiveEdit() {
  applyLanguage(runtimeLanguage, true);
  hdr();
  checkpoint();
  save();
}
function contextEdit(context) {
  if (!editActive()) return;
  editLiveContext(authoredProject(), context, {
    modal,
    save,
    error,
    onApplied: () => {
      applyLanguage(runtimeLanguage, true);
      hdr();
      checkpoint();
    },
  });
}
function liveSceneSet(source) {
  const id = view === "scene" ? scene().id : novel.stage?.poseRoom?.id;
  return source.scenes.find((s) => s.id === id);
}
function liveWorld() {
  return view === "scene" ? world : novel.stage?.world;
}
function liveRoom(source) {
  return (
    view === "story" &&
    summer.active &&
    source.summer?.rooms.find((r) => r.id === summer.roomId)
  );
}
function editableItems() {
  const set = liveSceneSet(authoredProject());
  return [...(liveWorld()?.items.values() || [])].filter(
    (item) =>
      item.node.visible &&
      (item.o.personId || set?.objects.some((o) => o.id === item.o.id)),
  );
}
function chooseLiveAsset() {
  if (!editActive()) return;
  const src = authoredProject(),
    set = liveSceneSet(src);
  const items = editableItems().sort(
    (a, b) =>
      Number(!!b.o.personId || b.o.id === selected) -
      Number(!!a.o.personId || a.o.id === selected),
  );
  pickLiveAsset(items, {
    modal,
    pick: (item) => castEdit(item),
    add:
      set &&
      (() => {
        const o = addSnowmanSample(src, set);
        afterLiveEdit();
        tell("Đã thêm người tuyết vào " + set.name + ".");
      }),
  });
}
function editCameraFor(item) {
  const src = authoredProject(),
    set = liveSceneSet(src),
    room = liveRoom(src);
  const owner =
    view === "scene"
      ? set
      : room || src.story.nodes.find((n) => n.id === novel.current);
  if (!owner) return;
  const dynamicId = (o) => (o.personId ? "person:" + o.personId : o.id);
  const objects = editableItems().map(({ o }) => ({
    id: dynamicId(o),
    name: o.name,
  }));
  const liveOwner =
    view === "scene"
      ? scene()
      : room
        ? project.summer.rooms.find((r) => r.id === owner.id)
        : project.story.nodes.find((n) => n.id === owner.id);
  const visit =
    room && src.story.nodes.find((n) => n.id === "visit-" + room.id);
  const inherited = visit?.cameraFxOff
    ? undefined
    : (visit?.cameraFx ?? set?.cameraFx);
  const stop = () =>
    view === "scene" ? assetStudio.stop() : novel.stage?.stopCamera();
  editLiveCamera({
    modal,
    tell,
    objects,
    selectedId: dynamicId(item.o),
    name: owner.name || owner.title || set?.name || item.o.name,
    current: owner.cameraFxOff ? undefined : (owner.cameraFx ?? inherited),
    stop,
    commit(fx) {
      for (const target of new Set([owner, liveOwner].filter(Boolean))) {
        if (fx) {
          target.cameraFx = { ...fx };
          delete target.cameraFxOff;
        } else {
          delete target.cameraFx;
          if (view === "story") target.cameraFxOff = true;
        }
      }
      save();
    },
    preview: (fx) =>
      view === "scene" ? assetStudio.preview() : novel.stage?.previewCamera(fx),
  });
}
function castEdit(item, gesture) {
  if (!editActive()) return;
  const src = authoredProject(),
    o = item.o;
  const set = liveSceneSet(src);
  const record = set?.objects.find((v) => v.id === o.id);
  const character = src.story.characters.find((c) => c.id === o.personId);
  const room = liveRoom(src);
  const node = src.story.nodes.find((n) => n.id === novel.current);
  if (!record && (!character || (!room && !node))) return;
  const pose = {
    x: o.p[0],
    y: o.p[1],
    z: o.p[2],
    yaw: o.r[1],
    scale: o.s[1],
    anim: o.clip,
    speed: o.speed,
  };
  const write = (v) => {
    if (record) {
      record.p = [v.x, v.y, v.z];
      if (!gesture || gesture.yaw !== undefined || gesture.scale !== undefined) {
        record.r[1] = v.yaw;
        const ratio = record.s[1] ? v.scale / record.s[1] : 1;
        record.s = record.s.map((n) => n * ratio);
        if (record.clip !== v.anim) delete record.cuts;
        record.clip = v.anim;
        record.speed = v.speed;
      }
    } else {
      const container = room || node,
        key = room ? character.id : o.castSide;
      const map = (container.cast ??= {});
      const previous = map[key] || {};
      map[key] = { ...previous, ...v };
      if ("model" in v && (previous.model || "") !== v.model) {
        delete map[key].partShapes;
        delete map[key].partShapeModel;
        delete map[key].modelPose;
        delete map[key].modelPoseModel;
        delete map[key].poseTrack;
      }
      if (
        v.model &&
        v.model === sample?.id &&
        !src.assets.some((a) => a.id === v.model)
      )
        src.assets.push(sample);
    }
    afterLiveEdit();
  };
  if (gesture) {
    write({ ...pose, ...gesture });
    return;
  }
  const activeModel = src.assets.find((v) => v.id === o.asset);
  const sample = !record && character ? snowmanSampleAsset(src) : null;
  const models =
    !record && character
      ? [
          {
            id: "",
            name: "Theo thư viện nhân vật",
            clips: src.assets.find((a) => a.id === character.model)?.clips || [
              "Đứng chờ",
              "Nói chuyện",
            ],
          },
          ...src.assets.filter((a) => a.kind === "glb" && !a.interiorModel),
          ...(sample && !src.assets.some((a) => a.id === sample.id)
            ? [sample]
            : []),
        ]
      : null;
  const model =
    room?.cast?.[o.personId]?.model || node?.cast?.[o.castSide]?.model || "";
  editActorPose({
    name: record?.name || character.name,
    pose,
    model,
    models,
    clips: activeModel?.clips || models?.[0].clips || [],
    onApply: write,
    onCamera:
      view === "scene" ||
      !summer.active ||
      (summer.view === "play" && summerRoomSet?.id === room?.sceneId)
        ? () => editCameraFor(item)
        : undefined,
    onTimeline:
      view === "scene" && set && world && (activeModel?.kind === "glb" || activeModel?.clips?.length || o.clip)
        ? () => editLiveTimeline({
            project, library: src, live: scene(), source: set, selected: o.id, world,
            start: timelineTime(scene(), playhead, extent), modal, tell,
            applied: afterLiveEdit,
          })
        : undefined,
    onParts:
      activeModel?.kind === "glb"
        ? () => {
            const draft = structuredClone(record || o);
            editModelParts(src, set || scene(), draft, {
              modal,
              error,
              world: liveWorld(),
              onApplied: () => {
                let owner = record;
                if (!record) {
                  const container = room || node,
                    key = room ? character.id : o.castSide;
                  container.cast ??= {};
                  owner = container.cast[key] ??= { ...pose };
                }
                if (draft.partShapes?.length) {
                  owner.partShapes = structuredClone(draft.partShapes);
                  if (!record) owner.partShapeModel = o.asset;
                } else {
                  delete owner.partShapes;
                  delete owner.partShapeModel;
                }
                if (draft.modelPose) {
                  owner.modelPose = structuredClone(draft.modelPose);
                  if (!record) owner.modelPoseModel = o.asset;
                } else {
                  delete owner.modelPose;
                  delete owner.modelPoseModel;
                }
                afterLiveEdit();
              },
            });
          }
        : undefined,
    modal,
  });
}
function wireLiveWorld(w) {
  if (!w || wiredWorlds.has(w)) return;
  wiredWorlds.add(w);
  attachLiveDrag(w, {
    enabled: editActive,
    mode: () => $("liveDragPlane").value,
    selectable: (item) =>
      view === "scene" ||
      !!item.o.personId ||
      !!liveSceneSet(project)?.objects.some((o) => o.id === item.o.id),
    inspect: (item) => castEdit(item),
    drop: castEdit,
  });
}
function setEditing(on) {
  liveEditing = on;
  document.body.classList.toggle("live-editing", on);
  $("devPlay").setAttribute("aria-pressed", String(on));
  if (summer.active && summer.state && summer.view !== "activity")
    summer.paint();
  if (session) hud();
  hdr();
}
function exitRun() {
  novel.stage?.resetCameraEntrance?.();
  checkpoint();
  shell.close();
  if (summer.active) summer.leave();
  novel.running = false;
  novel.finished = false;
  session = null;
  runStarted = false;
  if (world) world.playMode = false;
  project = authoredProject();
  sourceProject = null;
  devSession = false;
  liveEditing = false;
  document.documentElement.lang = "vi";
  document.body.classList.remove(
    "live-editing",
    "playing",
    "vnRunning",
    "storySceneRun",
    "summerActivity",
  );
  $("runtimeMenu").hidden = true;
  $("playHud").hidden = true;
  audio.clear();
  novel.reset();
  if (editorView === "scene") showScenes(editorIndex);
  else showStory();
}
function openRun(mode, dev = false) {
  runNumber++;
  editorView = view;
  editorIndex = index;
  sourceProject = project;
  runtimeMode = mode;
  runtimeLanguage = "";
  devSession = dev;
  liveEditing = dev;
  runStarted = false;
  document.body.classList.toggle("live-editing", dev);
  shell.open();
}
function previewSelected(dev = false) {
  if (!world) return tell("Cần WebGL 2 để chơi minigame.");
  runNumber++;
  editorView = view;
  editorIndex = index;
  sourceProject = project;
  runtimeMode = "scene-preview";
  devSession = dev;
  liveEditing = dev;
  sceneFacts = { affection: {}, quests: [] };
  runtimeLanguage = "vi";
  project = localizeProject(sourceProject, runtimeLanguage);
  project.assets = sourceProject.assets;
  project.media = sourceProject.media;
  runStarted = true;
  wireLiveWorld(world);
  document.body.classList.toggle("live-editing", dev);
  start(index, index);
}
function launchRun(resume, preferences) {
  novel.stage?.resetCameraEntrance?.();
  if (resume && !hasGameSave()) return false;
  const saved = resume ? readCheckpoint() : null;
  if (summer.active) summer.leave();
  sceneFacts = saved?.sceneFacts || { affection: {}, quests: [] };
  session = null;
  novel.running = false;
  novel.finished = false;
  applyLanguage(preferences.language, true);
  runStarted = true;
  if (runtimeMode === "story" && project.summer) {
    showStory(true, false);
    novel.ensureStage();
    wireLiveWorld(novel.stage?.world);
    summer.soundOn = preferences.sound;
    summer.start();
    if (resume && !summer.saved) {
      summer.leave();
      runStarted = false;
      return false;
    }
    summer.startRun(resume ? summer.saved : null);
  } else if (runtimeMode === "story") {
    novel.run(
      resume && project.story.nodes.some((n) => n.id === saved?.node)
        ? saved.node
        : project.story.entry,
      saved?.novelRoute,
    );
    if (resume && saved?.finished) novel.visit("");
    wireLiveWorld(novel.stage?.world);
  } else {
    view = "scene";
    ensureWorld();
    document.body.classList.remove("vnMode");
    if (runtimeMode === "single") start(0, 0);
    else start();
  }
  if (
    resume &&
    session &&
    saved?.scene &&
    (!summer.active || saved.summerActivity === summer.state.activityId)
  ) {
    if (
      saved.sceneEntry &&
      saved.sceneEntry.first === sceneEntry.first &&
      saved.sceneEntry.last === sceneEntry.last &&
      (saved.scene.first !== sceneEntry.first ||
        saved.scene.last !== sceneEntry.last)
    ) {
      const target = project.scenes.findIndex(
        (s) => s.id === saved.scene.first,
      );
      if (target >= 0 && saved.scene.last === saved.scene.first)
        start(target, target, true);
    }
    if (restoreScene(session, saved.scene)) {
      go(session.i);
      playhead = Math.max(0, Number(saved.scene.time) || 0);
      hud();
      if (saved.interaction && interaction.active)
        interaction.restore(saved.interaction);
    }
  }
  if (preferences.sound) audio.enable().then(audioButtons);
  else {
    audio.enabled = false;
    audio.clear();
  }
  hdr();
  translateSurface($("vnLayer"));
  checkpoint();
}
const shell = new GameShell({
  project: authoredProject,
  title: () =>
    (runtimeMode === "story" && project?.summer?.title) || project?.name,
  mode: () => runtimeMode,
  description: () =>
    (runtimeMode === "story" && project?.summer?.intro) ||
    project?.description ||
    "",
  dev: () => devSession,
  hasSave: hasGameSave,
  start: (p) => launchRun(false, p),
  load: (p) => launchRun(true, p),
  settings: (p) => {
    applyLanguage(p.language);
    if (!runStarted) return;
    summer.soundOn = p.sound;
    if (p.sound) audio.enable().then(audioButtons);
    else {
      audio.enabled = false;
      audio.clear();
      audioButtons();
    }
  },
  author: (scope) => setupGame(scope),
  exit: !embedded ? exitRun : undefined,
  onClose: () => {
    if (project) hdr();
    if (summer.active && summer.state && summer.view !== "activity")
      summer.paint();
  },
});
function openGameMenu() {
  checkpoint();
  shell.open({ inGame: true });
}
$("runtimeMenu").onclick = openGameMenu;
$("gameSetup").onclick = () => setupGame("settings");
$("gameLanguages").onclick = () =>
  editTranslations(authoredProject(), {
    modal,
    save,
    onApplied: () => {
      if (sourceProject) afterLiveEdit();
    },
  });
$("liveTranslations").onclick = () => $("gameLanguages").click();
$("devPlay").onclick = () => {
  if (!sourceProject)
    view === "scene" ? previewSelected(true) : openRun("story", true);
  else if (runStarted) {
    devSession = true;
    setEditing(!liveEditing);
  }
};
window.addEventListener("pagehide", checkpoint);
// Warn before closing the tab when the browser could not store the project,
// otherwise the only copy of the edits is lost with the page.
window.addEventListener("beforeunload", (e) => {
  if (embedded || !temporaryProjects.has(authoredProject()?.projectId)) return;
  e.preventDefault();
  e.returnValue = "";
});

function backToSummer(
  success,
  choiceId,
  outcome = success ? "success" : "cancel",
) {
  audio.clear();
  showStory(true, false);
  summer.resumeScene({ success, choiceId, outcome });
  hdr();
}
async function save(activate = false, capture = true) {
  if (embedded) return;
  const owner = authoredProject(),
    v = ++saveVersion;
  if (capture) captureSceneEdit(owner);
  $("saveStatus").textContent = "Đang lưu…";
  try {
    await storeProject(owner, activate);
    temporaryProjects.delete(owner.projectId);
    if (owner === authoredProject() && v === saveVersion)
      $("saveStatus").textContent = "✓ Đã lưu trên máy";
    return true;
  } catch {
    temporaryProjects.set(owner.projectId, owner);
    $("saveStatus").textContent = "Chưa lưu · hãy xuất JSON";
    tell(
      "Trình duyệt chưa lưu được project. Hãy xuất bản JSON để giữ thay đổi.",
    );
    return false;
  }
}
async function activateProject(p) {
  let stored = true;
  try {
    await storeProject(p, true);
    temporaryProjects.delete(p.projectId);
  } catch {
    stored = false;
    temporaryProjects.set(p.projectId, p);
    tell("Project đang mở trong phiên này. Hãy xuất JSON để lưu lên máy.");
  }
  sceneHistory.reset(null);
  historyOwner = null;
  editOrigin = null;
  project = p;
  index = 0;
  selected = null;
  novel.reset();
  showStory(false);
  $("saveStatus").textContent = stored
    ? "✓ Đã lưu trên máy"
    : "Chưa lưu · hãy xuất JSON";
}
function showStory(running = false, draw = true) {
  assetStudio.stop();
  session = null;
  if (world) world.playMode = false;
  audio.clear();
  view = "story";
  document.body.classList.remove("playing", "storySceneRun", "summerActivity");
  document.body.classList.toggle("vnRunning", running);
  document.body.classList.add("vnMode");
  $("playHud").hidden = true;
  $("storyMode").classList.add("on");
  $("sceneMode").classList.remove("on");
  hdr();
  if (draw) {
    novel.draw();
    translateSurface($("vnLayer"));
  }
}
function showScenes(i = index) {
  novel.stage?.resetCameraEntrance?.();
  if (novel.stage)
    novel.stage.sceneRevision = (novel.stage.sceneRevision || 0) + 1;
  view = "scene";
  document.body.classList.remove("vnMode", "vnRunning");
  $("storyMode").classList.remove("on");
  $("sceneMode").classList.add("on");
  ensureWorld();
  library();
  tool(mode);
  go(i < 0 ? 0 : i);
}
function beginStoryGame(first, last) {
  novel.stage?.stopCamera();
  const a = project.scenes.findIndex((s) => s.id === first),
    b = project.scenes.findIndex((s) => s.id === last);
  if (a < 0 || b < 0) {
    tell("Không tìm thấy game scene của màn truyện.");
    return false;
  }
  ensureWorld();
  if (!world) {
    tell("Cần WebGL 2 để chơi minigame.");
    return false;
  }
  view = "scene";
  document.body.classList.remove("vnMode");
  document.body.classList.add("storySceneRun", "vnRunning");
  document.body.classList.toggle("summerActivity", summer.active);
  start(a, Math.max(a, b));
  return true;
}
$("storyMode").onclick = () => showStory(false);
$("sceneMode").onclick = () => showScenes();
$("vnAdd").onclick = () => novel.add();
$("vnNodeTab").onclick = () => {
  novel.tab = "node";
  novel.draw();
};
$("vnArtTab").onclick = () => {
  novel.tab = "art";
  novel.draw();
};
$("testFrom").onclick = () => novel.run(novel.n.id);
$("vnLayer").addEventListener(
  "click",
  (e) => {
    if (
      !editActive() ||
      summer.active ||
      !e.target.closest(".vnSpeech,.vnSpot")
    )
      return;
    e.stopImmediatePropagation();
    e.preventDefault();
    editStoryLine(authoredProject(), novel.current, {
      modal,
      applied: afterLiveEdit,
      sceneNode: storyNode,
    });
  },
  true,
);
$("summerCalendar").onclick = () =>
  editSummerCalendar(project, { modal, save, error, esc });
$("codexScript").onclick = () => novel.codex();
$("projectShelf").onclick = async () => {
  try {
    const rows = (await projects().catch(() => [])).filter(
      (r) => !temporaryProjects.has(r.id),
    );
    for (const [id, p] of temporaryProjects) rows.unshift({ id, name: p.name });
    modal(
      "Project trên máy",
      '<div id="projectRows"></div><div class="projectActions"><button type="button" class="accent" id="newProject">＋ Tạo project</button><button type="button" class="outline" id="importProject">Nhập JSON</button></div>',
    );
    const root = $("projectRows");
    const reopen = () => setTimeout(() => $("projectShelf").click());
    rows.forEach((r) => {
      const row = document.createElement("div");
      row.className = "projectRow";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "choice";
      const open = r.id === project.projectId;
      b.innerHTML =
        "<strong>" +
        esc(r.name) +
        "</strong><small>" +
        (open
          ? "Đang mở"
          : r.updated
            ? "Sửa lần cuối " + new Date(r.updated).toLocaleString("vi-VN")
            : "Chỉ có trong phiên này") +
        "</small>";
      const copy = document.createElement("button");
      copy.type = "button";
      copy.className = "outline";
      copy.textContent = "Nhân bản";
      copy.title = "Tạo bản sao độc lập của project này";
      copy.onclick = async () => {
        try {
          if (open) await save();
          const source =
            temporaryProjects.get(r.id) || (await loadProject(r.id));
          if (!source) throw Error("Project đã bị xóa khỏi bộ nhớ.");
          const clone = structuredClone(source);
          clone.projectId = crypto.randomUUID();
          clone.name = source.name + " · bản sao";
          if (clone.summer) clone.summer.title = clone.name;
          await storeProject(clone);
          tell("Đã tạo “" + clone.name + "”.");
          reopen();
        } catch (e) {
          error(e);
        }
      };
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "danger";
      remove.textContent = "Xóa";
      remove.disabled = open;
      remove.title = open
        ? "Mở project khác trước khi xóa project này"
        : "Xóa project khỏi trình duyệt";
      remove.onclick = () =>
        removeConfirm(
          "Xóa project “" +
            r.name +
            "” khỏi trình duyệt? Thao tác này không hoàn tác được. Hãy xuất Project JSON trước nếu muốn giữ bản sao.",
          async () => {
            try {
              temporaryProjects.delete(r.id);
              await deleteProject(r.id);
              tell("Đã xóa “" + r.name + "”.");
              reopen();
            } catch (e) {
              error(e);
            }
          },
        );
      row.append(b, copy, remove);
      b.onclick = async () => {
        try {
          const p = temporaryProjects.get(r.id) || (await loadProject(r.id));
          if (!p) throw Error("Project đã bị xóa khỏi bộ nhớ.");
          $("dialog").close();
          await activateProject(openStudioProject(p));
        } catch (e) {
          error(e);
        }
      };
      root.append(row);
    });
    $("importProject").onclick = () => {
      $("dialog").close();
      $("projectFile").click();
    };
    $("newProject").onclick = () => {
      $("dialog").close();
      modal(
        "Tạo project visual novel",
        '<label class="vnField">Tên project<input id="newProjectName" value="Câu chuyện mới"></label><label class="vnField">Bắt đầu từ<select id="projectSeed"><option value="empty">Kịch bản ngắn và scene trống</option><option value="demo">Truyện mẫu và võ đài</option><option value="summer">Kỳ nghỉ hè đáng nhớ</option></select></label><button type="button" class="accent" id="makeProject">Tạo project</button>',
      );
      $("projectSeed").onchange = () => {
        const field = $("newProjectName");
        if (["Câu chuyện mới", "Kỳ nghỉ hè đáng nhớ"].includes(field.value))
          field.value =
            $("projectSeed").value === "summer"
              ? "Kỳ nghỉ hè đáng nhớ"
              : "Câu chuyện mới";
      };
      $("makeProject").onclick = async () => {
        const name = $("newProjectName").value.trim();
        if (!name) return;
        const demo = $("projectSeed").value === "demo",
          p =
            $("projectSeed").value === "summer"
              ? summerProject()
              : demo
                ? novelDemo()
                : example();
        if (!demo && !p.summer) p.scenes = [stage("Game scene 1")];
        p.name = name;
        if (p.summer) p.summer.title = name;
        prepareProject(p, demo);
        $("dialog").close();
        await activateProject(p);
      };
    };
  } catch (e) {
    error(e);
  }
};
function tell(msg) {
  const hint = document.querySelector("dialog.assetEditor[open] .aeHint");
  if (hint) hint.textContent = msg;
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), 4000);
}
function error(e) {
  tell(e?.message || String(e));
}
function modal(title, html) {
  $("dialogTitle").textContent = title;
  $("dialogContent").innerHTML = html;
  if ($("dialog").open) return;
  $("dialog").showModal();
  // Focus the first field so typing works immediately (e.g. "Thêm màn").
  const first = $("dialogContent").querySelector(
    "input:not([type]),input[type=text],input[type=number],textarea,select,button",
  );
  if (first?.matches("input,textarea")) {
    first.focus();
    first.select?.();
  }
}
// Enter in a one-line field would submit the dialog form through its ✕
// button and silently discard the input. Confirm with the dialog's single
// primary button instead, or simply keep the dialog open.
$("dialog").addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.defaultPrevented || e.isComposing) return;
  const field = e.target.closest?.("input");
  if (
    !field ||
    ["checkbox", "radio", "range", "button", "submit", "file", "color"].includes(
      field.type,
    )
  )
    return;
  e.preventDefault();
  if ($("dialogContent").querySelectorAll("button.accent").length !== 1) return;
  field.dispatchEvent(new Event("change", { bubbles: true }));
  const primary = $("dialogContent").querySelectorAll("button.accent");
  if ($("dialog").open && primary.length === 1 && !primary[0].disabled)
    primary[0].click();
});
function askName(title, init, cb) {
  modal(
    title,
    '<input id="newName" maxlength="90" aria-label="Tên" required><div class="dialogActions"><button class="accent" type="button" id="applyName">Lưu tên</button></div>',
  );
  let n = $("newName");
  n.value = init;
  n.select();
  const apply = () => {
    if (!n.value.trim()) return;
    n.value = n.value.trim();
    cb(n.value);
    $("dialog").close();
    render();
    if (view === "story") novel.draw();
    save();
  };
  $("applyName").onclick = apply;
  n.onkeydown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      apply();
    }
  };
}
function removeConfirm(msg, fn) {
  modal(
    "Xác nhận xóa",
    "<p>" +
      esc(msg) +
      '</p><div class="dialogActions"><button value="cancel" class="outline">Giữ lại</button><button id="confirmDelete" type="button" class="accent">Xóa</button></div>',
  );
  $("confirmDelete").onclick = () => {
    $("dialog").close();
    fn();
  };
}
// data: a string, or the pieces of one too long for a single string.
function download(data, name, type) {
  let url = URL.createObjectURL(new Blob(Array.isArray(data) ? data : [data], { type }));
  let a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function toPlayer(mode) {
  let output = mode === "single" ? scenePackage(project, scene(), storyNode) : project;
  if (output.gameShell?.allowVietnamese === false) {
    output = localizeProject(output, "en");
    output.localization = { sourceLanguage: "en", translations: {} };
  }
  // Run the same checks as the offline player before starting a download.
  // Skip binary cloning while isolating any migrations from the editor.
  const {assets, media, ...content} = output;
  const checked = validate({
    ...structuredClone(content), assets: assets.map(a => ({...a})), media: media.map(m => ({...m})),
  });
  return playerParts(pristine, { mode, project: checked });
}
function exportDialog() {
  modal(
    "Xuất project",
    '<button class="choice" type="button" id="outGame"><strong>Game visual novel HTML</strong><small>Truyện, lựa chọn, tranh và các game scene liên kết.</small></button><button class="choice" type="button" id="outHtml"><strong>Minigame HTML</strong><small>Chơi riêng chuỗi game scene 3D.</small></button><button class="choice" type="button" id="outJson"><strong>Project JSON</strong><small>Toàn bộ nội dung để sao lưu và tiếp tục biên tập.</small></button>',
  );
  if (view === "scene")
    $("outHtml").insertAdjacentHTML("beforebegin",
      '<button class="choice" type="button" id="outScene"><strong>Scene đang chọn · HTML</strong><small>' +
      esc(scene().name) + ' và các nhánh hội thoại liên kết. Chỉ kèm asset cần dùng.</small></button>');
  for (const [id, mode, ext, type] of [
    ...(view === "scene" ? [["outScene", "single", ".scene.html", "text/html"]] : []),
    ["outGame", "story", ".html", "text/html"],
    ["outHtml", "scenes", ".minigame.html", "text/html"],
    ["outJson", "json", ".json", "application/json"],
  ])
    $(id).onclick = () => {
      try {
        const parts = mode === "json" ? jsonParts(project) : toPlayer(mode);
        const size = parts.reduce((n, p) => n + p.length, 0);
        download(parts, (mode === "single" ? scene().name : project.name) + ext, type);
        $("dialog").close();

        if (mode !== "json" && size > 450e6)
          tell("Đã xuất " + Math.round(size / 1e6) + " MB. Bản này cần nhiều bộ nhớ. Hãy thử trên thiết bị đích trước khi phát hành.");
        else tell("Đã xuất " + Math.round(size / 1e6) + " MB.");
      } catch (e) {
        error(e);
      }
    };
}
const num = (i) => String(i + 1).padStart(2, "0"),
  athumb = new WeakMap();
function tree() {
  let s = scene();
  $("count").textContent = s.objects.length;
  $("tree").innerHTML =
    '<div class="treeRoot">' +
    icon("chev") +
    icon("layers") +
    '<span class="clipText">' +
    esc(s.name) +
    "</span></div>" +
    s.objects
      .map(
        (o) =>
          '<div class="objrow ' +
          (o.id === selected ? "active" : "") +
          (o.locked ? " locked" : "") +
          '"><button data-select="' +
          esc(o.id) +
          '">' +
          icon(asset(o.asset).clips.length ? "actor" : "cube") +
          '<span class="clipText">' +
          esc(o.name) +
          '</span></button><button data-lock="' +
          esc(o.id) +
          '" title="' +
          (o.locked
            ? "Đang khoá · bấm để mở khoá"
            : "Khoá để không chọn hoặc kéo nhầm trong khung nhìn") +
          '" aria-label="' +
          (o.locked ? "Mở khoá đối tượng" : "Khoá đối tượng") +
          '" aria-pressed="' +
          !!o.locked +
          '">' +
          icon(o.locked ? "lock" : "unlock") +
          '</button><button data-eye="' +
          esc(o.id) +
          '" title="' +
          (o.visible ? "Ẩn" : "Hiện") +
          '" aria-label="Đổi hiển thị">' +
          icon(o.visible ? "eye" : "off") +
          "</button></div>",
      )
      .join("");
}
// Library groups: authors can file any asset under a group (right-click or
// drag a tile onto a group chip); unfiled assets get a sensible default.
const ASSET_GROUPS = ["Nhân vật", "Nội thất", "Đạo cụ", "Tranh & ảnh", "Khác"];
function assetGroup(a) {
  if (a.category) return a.category;
  if (a.kind === "vn-art") return "Tranh & ảnh";
  if (a.kind.startsWith("actor-") || a.rigMap || (a.kind === "glb" && a.clips?.length && !a.interiorModel))
    return "Nhân vật";
  if (a.interiorModel || roomKinds.has(a.kind)) return "Nội thất";
  if (a.kind === "glb" || a.kind) return "Đạo cụ";
  return "Khác";
}
function assetGroups() {
  const used = new Set(libraryAssets().map(assetGroup));
  return [...ASSET_GROUPS.filter((g) => used.has(g) || g !== "Khác"), ...[...used].filter((g) => !ASSET_GROUPS.includes(g)).sort()];
}
const libraryAssets = () => project.assets.filter((a) => !a.animationLibrary);
let assetCat = "",
  assetView = localStorage.getItem("canh-asset-view") === "list" ? "list" : "grid";
function assetInfo(a) {
  if (a.kind === "vn-art") return "Tranh";
  if (a.kind !== "glb") return "Có sẵn";
  return [a.rigMap ? "Có rig" : a.interiorModel ? "Phòng" : "Tĩnh", a.clips?.length ? a.clips.length + " clip" : ""].filter(Boolean).join(" · ");
}
function library() {
  $("assets").className = assetView === "list" ? "list" : "";
  for (const b of document.querySelectorAll("[data-view]")) b.classList.toggle("on", b.dataset.view === assetView);
  $("assets").innerHTML = libraryAssets()
    .map((a) => {
      if (a.kind === "vn-art")
        athumb.set(
          a,
          artSrc(project.story[a.artKind].find((s) => s.id === a.artId)),
        );
      else if (!athumb.has(a) && world && a.kind !== "glb") athumb.set(a, world.thumbnail(a));
      let pic = athumb.get(a) || (a.kind === "glb" ? a.thumb : null);
      return (
        '<button class="asset" draggable="true" data-asset="' +
        esc(a.id) +
        '" title="Kéo vào khung nhìn hoặc bấm để thêm · Kéo lên một nhóm để phân loại · Chuột phải: tùy chọn"><span class="thumb">' +
        (pic
          ? '<img draggable="false" alt="" src="' + pic + '">'
          : icon("cube")) +
        '</span><span class="tileName clipText">' +
        esc(a.name) +
        '</span><span class="tileMeta clipText">' +
        esc(assetGroup(a) + " · " + assetInfo(a)) +
        "</span></button>"
      );
    })
    .join("");
  assetCats();
  filterAssets();
  lazyThumbs();
}
// Render GLB thumbnails only when their tile scrolls into view.
let thumbSave;
const thumbWatch = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting || !world) continue;
    thumbWatch.unobserve(e.target);
    const a = asset(e.target.dataset.asset);
    if (!a || athumb.has(a) || a.thumb) continue;
    athumb.set(a, null);
    world
      .glbThumbnail(a)
      .then((src) => {
        if (!src) return;
        athumb.set(a, src);
        // Keep the picture with the asset so the next visit shows it
        // without parsing the whole model again.
        if (src.length < 200000) {
          a.thumb = src;
          clearTimeout(thumbSave);
          thumbSave = setTimeout(() => save(false, false), 1500);
        }
        const tile = $("assets").querySelector('[data-asset="' + CSS.escape(a.id) + '"] .thumb');
        if (tile) tile.innerHTML = '<img draggable="false" alt="" src="' + src + '">';
      })
      .catch(() => athumb.delete(a));
  }
});
function lazyThumbs() {
  thumbWatch.disconnect();
  for (const b of $("assets").querySelectorAll("[data-asset]")) {
    const a = asset(b.dataset.asset);
    if (a?.kind === "glb" && !a.interiorModel && !athumb.has(a) && !a.thumb) thumbWatch.observe(b);
  }
}
function assetCats() {
  const groups = assetGroups();
  if (assetCat && !groups.includes(assetCat)) assetCat = "";
  const count = (g) => libraryAssets().filter((a) => !g || assetGroup(a) === g).length;
  $("assetCats").innerHTML = ["", ...groups]
    .map(
      (g) =>
        '<button type="button" class="assetCat' + (g === assetCat ? " on" : "") + '" data-cat="' + esc(g) + '"' +
        (g ? ' title="Lọc nhóm ' + esc(g) + ' · thả asset vào đây để chuyển nhóm"' : "") + ">" +
        esc(g || "Tất cả") + " <small>" + count(g) + "</small></button>",
    )
    .join("") + '<button type="button" class="assetCat add" data-cat-new title="Tạo nhóm mới">＋</button>';
}
// Library search: match every word, ignoring Vietnamese diacritics so
// "den" finds "Đèn giấy chōchin".
const fold = (v) =>
  String(v)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();
function filterAssets() {
  const words = fold($("assetSearch").value).split(/\s+/).filter(Boolean);
  let shown = 0;
  for (const b of $("assets").querySelectorAll("[data-asset]")) {
    const a = project.assets.find((v) => v.id === b.dataset.asset);
    const name = fold((a?.name || b.textContent) + " " + (a ? assetGroup(a) : ""));
    b.hidden = !words.every((w) => name.includes(w)) || (!!assetCat && a && assetGroup(a) !== assetCat);
    if (!b.hidden) shown++;
  }
  $("assetEmpty").hidden = shown > 0 || !(words.length || assetCat);
}
function setAssetGroup(a, group) {
  group = String(group || "").trim().slice(0, 40);
  if (!group || group === assetGroup(a)) return;
  a.category = group;
  library();
  save();
  tell("Đã chuyển “" + a.name + "” sang nhóm " + group + ".");
}
function askGroup(then) {
  modal(
    "Nhóm asset mới",
    '<label class="vnField">Tên nhóm<input id="newGroup" maxlength="40" placeholder="Ví dụ: Cây cối"></label><div class="dialogActions"><button type="button" class="accent" id="newGroupOk">Tạo nhóm</button></div>',
  );
  $("newGroupOk").onclick = () => {
    const v = $("newGroup").value.trim();
    if (!v) return;
    $("dialog").close();
    then(v);
  };
}
$("assetCats").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.hasAttribute("data-cat-new"))
    return askGroup((g) => {
      assetCat = g;
      if (!ASSET_GROUPS.includes(g)) ASSET_GROUPS.push(g);
      library();
      tell("Kéo asset thả lên nhóm “" + g + "” để phân loại.");
    });
  assetCat = b.dataset.cat;
  assetCats();
  filterAssets();
};
$("assetCats").ondragover = (e) => {
  const b = e.target.closest("[data-cat]");
  if (!b || !b.dataset.cat || !e.dataTransfer.types.includes("application/x-canh-asset")) return;
  e.preventDefault();
  for (const c of $("assetCats").querySelectorAll(".drop")) c.classList.remove("drop");
  b.classList.add("drop");
};
$("assetCats").ondragleave = (e) => e.target.closest("[data-cat]")?.classList.remove("drop");
$("assetCats").ondrop = (e) => {
  const b = e.target.closest("[data-cat]");
  const a = asset(e.dataTransfer.getData("application/x-canh-asset"));
  if (!b?.dataset.cat || !a) return;
  e.preventDefault();
  setAssetGroup(a, b.dataset.cat);
};
for (const b of document.querySelectorAll("[data-view]"))
  b.onclick = () => {
    assetView = b.dataset.view;
    localStorage.setItem("canh-asset-view", assetView);
    library();
  };
$("assetSearch").oninput = filterAssets;
$("assetSearch").onkeydown = (e) => {
  if (e.key === "Escape" && e.target.value) {
    e.stopPropagation();
    e.target.value = "";
    filterAssets();
  }
};
const strip = $("stages"),
  stageScroll = $("stageScroll");
function syncStageScroll() {
  const max = Math.max(0, strip.scrollWidth - strip.clientWidth);
  stageScroll.max = String(max);
  stageScroll.value = String(strip.scrollLeft);
  stageScroll.disabled = !max;
  const thumb = Math.max(
    28,
    (stageScroll.clientWidth * strip.clientWidth) / (strip.scrollWidth || 1),
  );
  stageScroll.style.setProperty("--thumb", thumb + "px");
  $("scrollPrev").disabled = strip.scrollLeft < 1;
  $("scrollNext").disabled = strip.scrollLeft >= max - 1;
}
stageScroll.oninput = () => {
  strip.scrollLeft = Number(stageScroll.value);
};
strip.addEventListener("scroll", syncStageScroll, { passive: true });
new ResizeObserver(syncStageScroll).observe(strip);
$("scrollPrev").onclick = () =>
  strip.scrollBy(-Math.max(100, strip.clientWidth * 0.7), 0);
$("scrollNext").onclick = () =>
  strip.scrollBy(Math.max(100, strip.clientWidth * 0.7), 0);
function stages() {
  $("stages").innerHTML = project.scenes
    .map(
      (s, i) =>
        '<button class="stageCard ' +
        (index === i ? "active" : "") +
        '" data-stage="' +
        i +
        '" ' +
        (session && (i < session.first || i > session.last)
          ? "hidden disabled"
          : session && (i > session.unlocked || session.done)
            ? "disabled"
            : "") +
        "><small>SCENE " +
        num(i) +
        (session && i > session.unlocked ? " · KHÓA" : "") +
        '</small><strong class="clipText">' +
        esc(s.name) +
        "</strong></button>",
    )
    .join("");
  requestAnimationFrame(syncStageScroll);
}
function hdr() {
  syncHistoryControls();
  $("devPlay").textContent =
    sourceProject && runStarted
      ? liveEditing
        ? "Đang sửa · Chơi tiếp"
        : "Sửa tại chỗ"
      : "Chơi & sửa";
  $("devPlay").setAttribute(
    "aria-pressed",
    String(!!(liveEditing && runStarted)),
  );
  $("liveDragPlane").hidden = !editActive();
  $("liveAssets").hidden = !editActive();
  $("liveTranslations").hidden = !(devSession && runStarted);
  $("runtimeMenu").hidden =
    !runStarted ||
    runtimeMode === "scene-preview" ||
    (summer.active && view === "story");
  $("summerCalendar").hidden = !project.summer;
  $("projectName").textContent = project.name;
  $("currentName").textContent = scene().name;
  $("preview").innerHTML =
    icon(session || novel.running || summer.active ? "stop" : "play") +
    (session || novel.running || summer.active
      ? "Về biên tập"
      : view === "story"
        ? project.summer
          ? "Chơi kỳ nghỉ hè"
          : "Chơi thử truyện"
        : "Chơi thử scene");
  $("preview").title =
    sourceProject && runtimeMode === "scene-preview" ? "Về biên tập (Esc)" : "";
  $("animate").innerHTML = icon(moving ? "pause" : "play");
  $("animate").setAttribute(
    "aria-label",
    moving ? "Tạm dừng hoạt ảnh" : "Phát hoạt ảnh",
  );
  $("animText").textContent = moving ? "Đang phát" : "Tạm dừng";
  $("foot").textContent = session ? "Chế độ chơi" : "Trình biên tập";
}
function group(name, k, content) {
  return (
    '<div class="group"><h3>' +
    icon(k) +
    esc(name) +
    "</h3>" +
    content +
    "</div>"
  );
}
const vecNames = { p: "Vị trí", r: "Góc xoay (°)", s: "Tỷ lệ" };
function vectors(o) {
  return Object.entries(vecNames)
    .map(
      ([k, label]) =>
        "<label>" +
        label +
        '</label><div class="vectors">' +
        o[k]
          .map(
            (v, i) =>
              "<label>" +
              ["X", "Y", "Z"][i] +
              '<input data-v="' +
              k +
              i +
              '" type="number" step="' +
              (k === "r" ? 5 : 0.1) +
              '" aria-label="' +
              label +
              " " +
              ["X", "Y", "Z"][i] +
              '" value="' +
              Number(v.toFixed(3)) +
              '"></label>',
          )
          .join("") +
        "</div>",
    )
    .join("");
}
function rules() {
  let s = scene();
  return (
    group(
      "Tự chạy",
      "play",
      '<div class="row"><label for="auto">Tự phát hoạt ảnh</label><input id="auto" type="checkbox" ' +
        (s.auto ? "checked" : "") +
        '></div><label for="rate">Tiến trình tự tăng (%/s)</label><input id="rate" type="number" min="0" max="100" step=".1" value="' +
        s.rate +
        '"><label for="heatRate">Độ nhạy tự tăng (%/s)</label><input id="heatRate" type="number" min="0" max="100" step=".1" value="' +
        s.heatRate +
        '"><p>Tiến trình tự tăng khi bật tự phát. Độ nhạy tự tăng từ lúc vào scene. Chọn Nghỉ để hạ nhiệt.</p>',
    ) +
    group(
      "Tiến trình",
      "sequence",
      '<label for="sName">Tên scene</label><input id="sName" maxlength="90" value="' +
        esc(s.name) +
        '"><label for="gain">Tiến trình mỗi lần bấm (%)</label><input type="number" id="gain" min="1" max="100" value="' +
        s.gain +
        '"><p>Đạt 100% để mở scene kế tiếp.</p>',
    ) +
    group(
      "Độ nhạy cảm",
      "sliders",
      [
        ["heat", "Tăng mỗi lần bấm (%)", 0],
        ["limit", "Ngưỡng thất bại (%)", 1],
        ["cool", "Giảm mỗi giây (%/s)", 1],
      ]
        .map(
          ([k, label, min]) =>
            '<label for="' +
            k +
            '">' +
            label +
            '</label><input type="number" min="' +
            min +
            '" max="100" id="' +
            k +
            '" value="' +
            s[k] +
            '">',
        )
        .join("") +
        '<label for="recovery">Khi chạm ngưỡng</label><select id="recovery"><option value="wait">Dừng để hạ nhiệt</option><option value="back">Lùi một scene và làm lại</option></select><p>Đặt cả hai mức tăng độ nhạy bằng 0 để tắt. Khi phải dừng, có thể chơi tiếp lúc độ nhạy còn 65% ngưỡng.</p>',
    ) +
    group(
      "Thứ tự scene",
      "layers",
      '<div class="row"><button class="outline" id="earlier" ' +
        (!index ? "disabled" : "") +
        '>Lên trước</button><button class="outline" id="later" ' +
        (index === project.scenes.length - 1 ? "disabled" : "") +
        '>Ra sau</button></div><button class="danger" id="delScene" ' +
        (project.scenes.length === 1 ? "disabled" : "") +
        ">" +
        icon("trash") +
        "Xóa scene</button>",
    )
  );
}
let syncQuickTransform;
function inspector() {
  syncQuickTransform = null;
  drawInspectorBody();
  fillPoseSection();
  if (tab === "object" && !session)
    assetStudio.inspector($("inspector"), object());
  if (object()?.locked && tab === "object" && !session) {
    const transform = $("inspector")
      .querySelector("[data-v]")
      ?.closest(".group");
    for (const el of [
      ...(transform?.querySelectorAll("input,select,button") || []),
      $("delObj"),
    ])
      if (el) el.disabled = true;
  }
  if (tab === "object" && !session && object() && !object().locked)
    syncQuickTransform = bindQuickTransform($("inspector"), object(), {
      show: () => { world?.update(selected); edits(); },
      commit: () => save(),
      tool,
    });
}
function drawInspectorBody() {
  extent = sceneLength(project, scene());
  let g = $("inspector"),
    o = object();
  $("tabObj").classList.toggle("on", tab === "object");
  $("tabRules").classList.toggle("on", tab === "rules");
  $("tabDirector").classList.toggle("on", tab === "director");
  refreshTracks();
  if (tab === "director") {
    director.panel();
    return;
  }
  overlay.mark(null);
  if (tab === "rules") {
    g.innerHTML = rules();
    $("recovery").value = scene().recovery;
    const taskButton = document.createElement("button");
    taskButton.className = "outline";
    taskButton.textContent = scene().interaction
      ? "Chỉnh mẫu tương tác"
      : "Biên tập các bước tương tác";
    taskButton.id = "editTaskSteps";
    taskButton.onclick = () =>
      scene().interaction
        ? editSceneTemplate(project, scene(), {
            modal,
            error,
            onApplied: () => {
              render();
              save();
            },
          })
        : editTasks(scene(), { modal, save, error, esc });
    g.append(taskButton);
    return;
  }
  if (!o) {
    g.innerHTML =
      '<p class="empty">Chọn đối tượng trong scene hoặc thêm từ thư viện.</p>';
    return;
  }
  let a = asset(o.asset);
  g.innerHTML =
    '<div class="group"><div class="objhead"><span>' +
    icon(a.clips.length ? "actor" : "cube") +
    "</span><div><strong>" +
    esc(o.name) +
    '</strong><div class="meta">' +
    (a.clips.length ? "Đối tượng hoạt ảnh" : "Đối tượng tĩnh") +
    '</div></div></div><label for="oName">Tên đối tượng</label><input id="oName" maxlength="90" value="' +
    esc(o.name) +
    '"></div>' +
    (o.locked
      ? '<p class="lockNote">' +
        icon("lock") +
        'Đối tượng đang khoá: không chọn được bằng chuột trong khung nhìn, không kéo, không xoá. <button type="button" class="textbtn" id="unlockObj">Mở khoá</button></p>'
      : "") +
    group("Biến đổi", "move", quickTransformPanel() + vectors(o)) +
    (a.clips.length
      ? group(
          "Hoạt ảnh",
          "anim",
          (o.animationTrack !== undefined
            ? '<p class="meta">Clip trên timeline · ' + o.animationTrack.length + ' đoạn</p>'
            : '<label for="clip">Animation clip</label><select id="clip">' +
            a.clips
              .map(
                (c) =>
                  "<option " +
                  (c === o.clip ? "selected" : "") +
                  ">" +
                  esc(c) +
                  "</option>",
              )
              .join("") +
            "</select>" +
            (a.faceClips?.length
              ? '<label for="faceClip" style="margin-top:12px">Biểu cảm khuôn mặt</label><select id="faceClip"><option value="">Không</option>' +
                a.faceClips.map((c) => "<option" + (c === o.faceClip ? " selected" : "") + ">" + esc(c) + "</option>").join("") +
                "</select>"
              : "") +
            '<div class="row" style="margin-top:14px"><label for="speed">Tốc độ phát</label><span id="speedValue" class="value">' +
            o.speed.toFixed(2) +
            '×</span></div><input type="range" id="speed" min=".1" max="4" step=".05" value="' +
            o.speed +
            '"><div class="row"><label for="loop">Lặp hoạt ảnh</label><input id="loop" type="checkbox" ' +
            (o.loop ? "checked" : "") +
            "></div>" +
            (o.cuts
              ? '<p class="meta">Chuỗi đang dùng · ' +
                o.cuts.length +
                ' đoạn</p><button class="textbtn" id="legacyCutEditor" type="button">Sửa danh sách đoạn cũ</button>'
              : "")) + '<button class="outline" id="cutEditor" type="button">Cắt &amp; ghép clip</button>',
        )
      : "") +
    (a.kind === "glb" && !a.interiorModel
      ? '<div class="group" id="poseSection"></div>'
      : "") +
    '<button class="outline" id="dupObj" type="button" title="Nhân bản đối tượng (Ctrl/⌘+D)">＋ Nhân bản đối tượng</button>' +
    '<button class="danger" id="delObj" title="Xóa đối tượng (Delete)">' +
    icon("trash") +
    "Xóa đối tượng</button>";
}
function render() {
  extent = sceneLength(project, scene());
  hdr();
  tree();
  stages();
  inspector();
  cameraControls();
}
function edits() {
  syncQuickTransform?.();
  for (const el of document.querySelectorAll("[data-v]")) {
    let [k, i] = el.dataset.v;
    el.value = +object()[k][i].toFixed(3);
  }
}
function choose(id, focus = true) {
  selected = id;
  tab = "object";
  world?.select(id, focus);
  tree();
  inspector();
  cameraControls();
}
async function populate() {
  const version = ++sceneLoad;
  pending++;
  try {
    await world?.populate(scene(), project.assets, project.story);
    if (version === sceneLoad) {
      world?.select(selected);
      fillPoseSection();
    }
  } catch (e) {
    error(e);
  } finally {
    pending--;
  }
}
async function go(i, location, orbit) {
  if (world && (index !== i || !session)) world.interactionClip = null;
  index = i;
  const cameraLoad = assetStudio.loading();
  playhead = location?.time ?? 0;
  audio.clear();
  director.reset();
  if (location) {
    director.kind = location.directorKind;
    director.id = location.layer;
    director.previewLocked = location.previewLocked;
  }
  rebuildOverlay();
  updateTime();
  const s = scene();
  world?.select(null);
  world?.restoreCamera(orbit || s.camera, {
    locked: !!session && !!s.fixedCamera,
    interior: !!s.interiorTemplate,
  });
  world?.daylight(
    summer.active ? summer.state?.shift : currentEncounter()?.shift,
  );
  selected =
    location && s.objects.some((o) => o.id === location.selected)
      ? location.selected
      : s.objects.find((o) => asset(o.asset).clips.length)?.id ||
        s.objects[0]?.id;
  render();
  if (!session)
    requestAnimationFrame(() => {
      const card = strip.querySelector(".active");
      if (!card || !strip.clientWidth) return;
      const r = card.getBoundingClientRect(),
        box = strip.getBoundingClientRect();
      if (r.right > box.right) strip.scrollLeft += r.right - box.right + 8;
      else if (r.left < box.left) strip.scrollLeft -= box.left - r.left + 8;
      syncStageScroll();
    });
  await populate();
  assetStudio.ready(cameraLoad);
}
function addAsset(a, p) {
  if (session) return;
  let o = instance(a, p);
  scene().objects.push(o);
  selected = o.id;
  tab = "object";
  world?.select(selected, true);
  render();
  populate();
  save();
}
// "Tạo dáng & điểm tiếp xúc" panel for rigged GLB objects.
function fillPoseSection() {
  const host = $("poseSection");
  const o = object();
  if (!host || !o || session) return;
  const item = world?.items.get(o.id);
  const rig = rigOf(item);
  const openEditor =
    '<button type="button" class="outline" id="openAssetEditor">Asset editor · kích thước, rig, animation</button>';
  if (!rig) {
    host.innerHTML =
      "<h3>" +
      icon("pose") +
      'Tạo dáng & điểm tiếp xúc</h3><p class="meta">' +
      (item
        ? "Mô hình chưa có xương. Mở Asset editor để tự động rig, sau đó kéo tay chân trực tiếp trong khung nhìn."
        : "Đang tải mô hình…") +
      "</p>" +
      openEditor;
    return;
  }
  const pins = o.ikPins || [];
  const label = (name) => rig.handles.find((h) => h.name === name)?.label || name;
  const where = (p) =>
    p.attach
      ? (p.paired ? "nắm tay " : "bám ") + (scene().objects.find((v) => v.id === p.attach.object)?.name || "đối tượng")
      : "cố định";
  const partners = contactPartners(item, world.items);
  const contactTools = partners.length && !o.locked
    ? '<div class="contactTools"><label for="contactActor">Tương tác với</label><select id="contactActor">' +
      partners.map(peer => '<option value="' + esc(peer.o.id) + '">' + esc(peer.o.name) + '</option>').join("") +
      '</select><label><input type="checkbox" id="contactAlign" checked> Tự đưa nhân vật đang chọn lại gần</label>' +
      '<div class="row"><button type="button" class="outline" data-contact="hands">Nắm tay</button>' +
      '<button type="button" class="outline" data-contact="shoulder">Đặt tay lên vai</button></div></div>'
    : "";
  const joints = o.modelPose?.joints?.length || 0;
  host.innerHTML =
    "<h3>" +
    icon("pose") +
    'Tạo dáng & điểm tiếp xúc</h3><button type="button" class="' +
    (mode === "pose" ? "accent" : "outline") +
    '" id="poseTool" aria-pressed="' +
    (mode === "pose") +
    '">' +
    (mode === "pose" ? "Đang bật công cụ Tạo dáng (T)" : "Bật công cụ Tạo dáng (T)") +
    '</button><p class="meta">Kéo chấm <b class="dotIk">xanh</b> (bàn tay, bàn chân) tới vị trí đặt; thả lên vai, bàn hay sàn để chi bám vào đó cả khi animation đang chạy. Chấm trắng xoay đoạn xương. Giữ Ctrl/⌘ khi kéo để chỉnh khớp vĩnh viễn trên nền animation. Nhấp đúp chấm cam để bỏ ghim.</p>' +
    contactTools +
    (pins.length
      ? '<div class="pinList">' +
        pins
          .map(
            (p, i) =>
              '<div class="pinRow' +
              (p.off ? " off" : "") +
              '"><span class="clipText"><strong>' +
              esc(label(p.bone)) +
              "</strong> · " +
              esc(where(p)) +
              '</span><button type="button" class="textbtn" data-pin-toggle="' +
              i +
              '">' +
              (p.off ? "Bật" : "Tắt") +
              '</button><button type="button" class="ic" data-pin-del="' +
              i +
              '" aria-label="Xoá điểm tiếp xúc" title="Xoá">✕</button></div>',
          )
          .join("") +
        '</div><button type="button" class="textbtn" id="clearPins">Xoá mọi điểm tiếp xúc</button>'
      : '<p class="meta">Chưa có điểm tiếp xúc.</p>') +
    (joints
      ? '<p class="meta">Đã chỉnh ' +
        joints +
        ' khớp trên nền animation. <button type="button" class="textbtn" id="clearJoints">Đặt lại khớp</button></p>'
      : "") +
    openEditor;
}
async function editAsset(a) {
  if (session || !a || a.kind !== "glb") return;
  try {
    tell("Đang mở Asset editor…");
    await openAssetEditor({
      asset: a,
      project,
      readGlb: readEmbeddedGlb,
      tell,
      onSave: (result) => applyAssetEdit(a, result),
      onImportLibrary: importAnimationLibrary,
    });
  } catch (e) {
    error(e);
  }
}
async function applyAssetEdit(a, { data, clips, rigMap, renames, asNew, linearSkin, softBody, poseLibrary }) {
  if (asNew) {
    const n = { id: uid(), name: a.name + " · đã chỉnh", kind: "glb", data, clips };
    if (poseLibrary) n.poseLibrary = poseLibrary;
    if (rigMap) n.rigMap = rigMap;
    if (linearSkin) n.linearSkin = true;
    if (softBody) n.softBody = softBody;
    if (a.category) n.category = a.category;
    project.assets.push(n);
    library();
    save();
    tell("Đã tạo asset “" + n.name + "”. Kéo vào scene để dùng.");
    return;
  }
  const next = { ...a, data, clips };
  if (poseLibrary) next.poseLibrary = poseLibrary;
  else delete next.poseLibrary;
  if (rigMap) next.rigMap = rigMap;
  else delete next.rigMap;
  if (linearSkin) next.linearSkin = true;
  else delete next.linearSkin;
  if (softBody) next.softBody = softBody;
  else delete next.softBody;
  delete next.durations;
  delete next.thumb;
  project.assets[project.assets.indexOf(a)] = next;
  fixClipRefs(a.id, renames, clips);
  athumb.delete(a);
  library();
  render();
  await populate();
  save();
  tell("Đã cập nhật asset “" + a.name + "” ở mọi scene dùng nó.");
}
// After clips are renamed or removed, keep objects and roles playing a
// valid clip of the edited asset.
function fixClipRefs(id, renames, clips) {
  const fix = (name) =>
    name in renames
      ? renames[name] ?? clips[0] ?? ""
      : clips.includes(name)
        ? name
        : clips[0] ?? "";
  const visit = (node) => {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    if (node.asset === id || node.model === id) {
      for (const key of ["clip", "anim"])
        if (typeof node[key] === "string" && node[key]) node[key] = fix(node[key]);
      for (const list of [node.animationTrack, node.cuts])
        if (Array.isArray(list))
          for (const row of list) if (typeof row?.clip === "string") row.clip = fix(row.clip);
    }
    for (const [k, v] of Object.entries(node))
      if (k !== "assets" && k !== "media" && v && typeof v === "object") visit(v);
  };
  visit(project);
  for (const scene of project.scenes) {
    const data = scene.interaction;
    if (!data) continue;
    for (const row of [...(data.zones || []), ...(data.rounds || [])]) {
      const actor = scene.objects.find(o => o.id === (row.actorId || data.actorId));
      if (actor?.asset === id && row.clip) row.clip = fix(row.clip);
    }
    for (const actor of scene.objects) {
      if (actor.asset !== id || !actor.faceClip) continue;
      const name = renames[actor.faceClip] ?? actor.faceClip;
      if (clips.includes(name)) actor.faceClip = name;
      else delete actor.faceClip;
    }
  }
}
// Detect a humanoid skeleton on import so the asset shows up as an
// animation source and the pose tool knows its limbs.
async function detectRigMap(a) {
  try {
    const g = await parsedGlb(a);
    const bones = rigBones(g.scene);
    if (!bones.length) return;
    const map = autoMapBones(bones);
    if (missingCore(map).length <= 2) a.rigMap = map;
  } catch {}
}
async function importAnimationLibrary(file) {
  if (!file.name.toLowerCase().endsWith(".glb")) throw Error("Vui lòng chọn tệp .glb.");
  const data = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
  const a = {
    id: uid(),
    name: file.name.replace(/\.glb$/i, ""),
    kind: "glb",
    data,
    clips: [],
    animationLibrary: true,
  };
  a.clips = await inspect(a);
  if (!a.clips.length) throw Error("Tệp " + file.name + " không chứa animation.");
  await detectRigMap(a);
  if (!a.rigMap) throw Error("Tệp " + file.name + " không có bộ xương người (humanoid) để dùng làm thư viện animation.");
  project.assets.push(a);
  save();
  return a;
}
function duplicateObject() {
  const o = object();
  if (session || !o) return;
  const copy = structuredClone(o);
  delete copy.locked;
  copy.id = uid();
  copy.name = o.name + " · bản sao";
  copy.p = [o.p[0] + 0.5, o.p[1], o.p[2] + 0.5];
  const list = scene().objects;
  list.splice(list.indexOf(o) + 1, 0, copy);
  selected = copy.id;
  tab = "object";
  render();
  populate().then(() => world?.select(copy.id, true));
  save();
  tell("Đã nhân bản " + o.name + ".");
}
function nudgeObject(dx, dz) {
  const o = object();
  if (session || !o) return;
  o.p[0] = +(o.p[0] + dx).toFixed(3);
  o.p[2] = +(o.p[2] + dz).toFixed(3);
  world?.update(o.id);
  edits();
  clearTimeout(nudgeSave);
  nudgeSave = setTimeout(save, 350);
}
let nudgeSave;
function repairRanges() {
  for (const n of project.story.nodes)
    if (
      n.type === "scene" &&
      project.scenes.findIndex((s) => s.id === n.endSceneId) <
        project.scenes.findIndex((s) => s.id === n.sceneId)
    )
      n.endSceneId = n.sceneId;
}
function rearrange(d) {
  let arr = project.scenes;
  [arr[index], arr[index + d]] = [arr[index + d], arr[index]];
  index += d;
  repairRanges();
  render();
  save();
}
$("inspector").onchange = (e) => {
  let t = e.target,
    o = object(),
    s = scene(),
    id = t.id;
  if (tab === "director" || t.closest(".contactTools")) return;
  if (t.dataset.v && o) {
    const [k, i] = t.dataset.v;
    let n = t.valueAsNumber;
    if (Number.isFinite(n) && (k !== "s" || n !== 0)) o[k][i] = n;
    world?.update(o.id);
    edits();
  } else if (id === "oName" && o) o.name = t.value.trim() || o.name;
  else if (id === "sName") s.name = t.value.trim() || s.name;
  else if (id === "recovery") s.recovery = t.value;
  else if (id === "auto") s.auto = t.checked;
  else if (["gain", "heat", "limit", "cool", "rate", "heatRate"].includes(id)) {
    if (!t.checkValidity() || !Number.isFinite(t.valueAsNumber)) {
      t.value = s[id];
      tell("Nhập giá trị trong khoảng cho phép.");
      return;
    }
    s[id] = t.valueAsNumber;
  } else if (id === "faceClip" && o) {
    if (t.value) o.faceClip = t.value;
    else delete o.faceClip;
    world?.update(o.id);
  } else if (id === "clip" || id === "loop" || id === "speed") {
    if (id === "clip") delete o.cuts;
    o[id] = id === "loop" ? t.checked : id === "speed" ? +t.value : t.value;
    world?.update(o.id);
  }
  render();
  save();
};
$("inspector").oninput = (e) => {
  if (e.target.id === "speed") {
    object().speed = +e.target.value;
    world?.update(selected);
    $("speedValue").textContent = object().speed.toFixed(2) + "×";
  }
};
$("inspector").onclick = (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.id === "cutEditor" && object()) {
    moving = false;
    hdr();
    showObjectTrack();
  }
  if (b.id === "legacyCutEditor" && object()) editCuts(api, object(), asset(object().asset));
  if (b.id === "dupObj") return duplicateObject();
  if (b.id === "openAssetEditor") return editAsset(asset(object().asset));
  if (b.id === "poseTool") return tool(mode === "pose" ? "translate" : "pose");
  if (b.dataset.pinToggle !== undefined || b.dataset.pinDel !== undefined) {
    const pins = object().ikPins || [];
    const pin = pins[+(b.dataset.pinToggle ?? b.dataset.pinDel)];
    if (!pin) return;
    if (b.dataset.pinDel !== undefined) pins.splice(pins.indexOf(pin), 1);
    else if (pin.off) delete pin.off;
    else pin.off = true;
    if (!pins.length) delete object().ikPins;
    save();
    return fillPoseSection();
  }
  if (b.dataset.contact) {
    const item = world.items.get(selected);
    const other = world.items.get($("contactActor").value);
    try {
      const reached = connectCharacters(item, other, b.dataset.contact, $("contactAlign").checked);
      world.update(selected);
      edits();
      fillPoseSection();
      save();
      if (!reached) tell("Ngoài tầm tay. Đưa nhân vật lại gần hoặc bật tự căn khoảng cách.");
    } catch (cause) { error(cause); }
    return;
  }
  if (b.id === "clearPins") {
    delete object().ikPins;
    save();
    return fillPoseSection();
  }
  if (b.id === "clearJoints") {
    const pose = object().modelPose;
    if (pose) {
      pose.joints = [];
      if (!pose.regions?.length && !Object.keys(pose.adjustments || {}).length)
        delete object().modelPose;
    }
    save();
    return fillPoseSection();
  }
  if (b.id === "unlockObj") {
    delete object().locked;
    world?.update(selected);
    render();
    save();
    return;
  }
  if (b.id === "delObj" && object()?.locked)
    return tell("Mở khoá đối tượng trước khi xoá.");
  if (b.id === "delObj" && sceneTemplateUsesObject(scene(), selected))
    return tell("Hãy đổi đối tượng phát clip trong mẫu trước khi xóa.");
  if (b.id === "delScene") {
    const id = scene().id;
    const usesResult = (row) =>
      row &&
      Object.values(row.sceneResult || {}).some(
        (r) => r.kind === "scene" && r.id === id,
      );
    const events = [
      "actions",
      "dialogues",
      "observations",
      "encounters",
      "milestones",
    ].flatMap((key) => project.summer?.[key] || []);
    if (
      project.scenes.some(
        (s) => s.id !== id && sceneTemplateUsesScene(s, id),
      ) ||
      [...events, ...project.story.nodes].some(
        (r) => usesResult(r) || r.choices?.some(usesResult),
      )
    )
      return tell(
        "Hãy đổi đích của nhánh đang dẫn đến scene này trước khi xóa.",
      );
  }
  if (b.id === "delObj")
    removeConfirm("Xóa " + object().name + " khỏi scene này?", () => {
      const owners = [
        scene(),
        ...project.story.nodes.filter((n) => n.setId === scene().id),
        ...(project.summer?.rooms || []).filter(
          (r) =>
            r.sceneId === scene().id ||
            project.story.nodes.some(
              (n) => n.id === "visit-" + r.id && n.setId === scene().id,
            ),
        ),
      ];
      for (const owner of owners)
        if (owner.cameraFx?.targetId === selected) delete owner.cameraFx;
      for (const actor of scene().objects) {
        if (!actor.ikPins) continue;
        actor.ikPins = actor.ikPins.filter(pin => pin.attach?.object !== selected);
        if (!actor.ikPins.length) delete actor.ikPins;
      }
      scene().objects = scene().objects.filter((o) => o.id !== selected);
      go(index);
      save();
    });
  if (
    b.id === "delScene" &&
    project.summer &&
    [
      ...project.summer.rooms,
      ...project.summer.actions,
      ...project.summer.milestones,
      ...project.summer.endings,
      ...(project.summer.encounters || []),
      ...(project.summer.observations || []),
      ...(project.summer.dialogues || []),
    ].some(
      (ref) =>
        ref.sceneId === scene().id ||
        ref.doorSceneId === scene().id ||
        ref.previewSceneId === scene().id ||
        ref.choices?.some((choice) => choice.sceneId === scene().id),
    )
  ) {
    tell(
      "Scene này đang được dùng trong lịch mùa hè. Hãy đổi liên kết trước khi xóa.",
    );
    return;
  }
  if (b.id === "delScene")
    removeConfirm(
      "Xóa scene " +
        scene().name +
        "? Màn truyện đang liên kết sẽ dùng scene kế bên.",
      () => {
        const removed = scene().id;
        project.scenes.splice(index, 1);
        for (const other of project.scenes)
          for (const w of other.ui) if (w.target === removed) w.target = "";
        const otherId =
          project.scenes[Math.min(index, project.scenes.length - 1)].id;
        for (const n of project.story.nodes) {
          if (n.setId === removed) {
            n.setId = otherId;
            if (n.cameraFx && !n.cameraFx.targetId.startsWith("person:"))
              delete n.cameraFx;
            const room = project.summer?.rooms.find(
              (r) => n.id === "visit-" + r.id,
            );
            if (
              room?.cameraFx &&
              !room.cameraFx.targetId.startsWith("person:") &&
              !project.scenes
                .find((s) => s.id === room.sceneId)
                ?.objects.some((o) => o.id === room.cameraFx.targetId)
            )
              delete room.cameraFx;
          }
          if (n.sceneId === removed) n.sceneId = otherId;
          if (n.endSceneId === removed) n.endSceneId = n.sceneId;
        }
        repairRanges();
        go(Math.min(index, project.scenes.length - 1));
        save();
      },
    );
  if (b.id === "earlier") rearrange(-1);
  if (b.id === "later") rearrange(1);
};
$("tree").onclick = (e) => {
  let b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.select) choose(b.dataset.select);
  if (b.dataset.lock) {
    const o = scene().objects.find((o) => o.id === b.dataset.lock);
    if (!o) return;
    o.locked = !o.locked || undefined;
    if (!o.locked) delete o.locked;
    world?.update(o.id);
    tree();
    if (o.id === selected) inspector();
    save();
    tell(o.locked ? "Đã khoá " + o.name + "." : "Đã mở khoá " + o.name + ".");
  }
  if (b.dataset.eye) {
    let o = scene().objects.find((o) => o.id === b.dataset.eye);
    o.visible = !o.visible;
    world?.update(o.id);
    tree();
    cameraControls();
    save();
  }
};
$("assets").onclick = (e) => {
  let el = e.target.closest("[data-asset]");
  if (el) addAsset(asset(el.dataset.asset), [0, 0, 0]);
};
// Right-click an imported GLB to remove it from the library. Only assets that
// nothing in the project points to can go, so no scene or role breaks.
function assetInUse(a) {
  const { assets, ...rest } = authoredProject();
  return JSON.stringify(rest).includes('"' + a.id + '"');
}
// Phones: press and hold a tile for the same menu.
longPress($("assets"), "[data-asset]", (el) => $("assets").oncontextmenu({ target: el, preventDefault() {} }));
$("assets").oncontextmenu = (e) => {
  const el = e.target.closest("[data-asset]");
  const a = el && asset(el.dataset.asset);
  if (!a || session) return;
  e.preventDefault();
  const glb = a.kind === "glb" && !a.interiorModel;
  modal(
    a.name,
    '<p class="meta">' + esc(assetInfo(a)) + "</p>" +
      '<label class="vnField">Nhóm<select id="assetMenuGroup">' +
      assetGroups().map((g) => "<option" + (g === assetGroup(a) ? " selected" : "") + ">" + esc(g) + "</option>").join("") +
      '<option value="">＋ Nhóm mới…</option></select></label>' +
      '<div class="dialogActions assetMenu">' +
      (glb ? '<button type="button" class="accent" id="assetMenuEdit">Mở Asset editor</button>' : "") +
      '<button type="button" class="danger" id="assetMenuDelete">Xóa khỏi thư viện</button></div>',
  );
  $("assetMenuGroup").onchange = (ev) => {
    if (ev.target.value) {
      setAssetGroup(a, ev.target.value);
      return;
    }
    askGroup((g) => setAssetGroup(a, g));
  };
  if (glb)
    $("assetMenuEdit").onclick = () => {
      $("dialog").close();
      editAsset(a);
    };
  $("assetMenuDelete").onclick = () => deleteAsset(a);
};
function deleteAsset(a) {
  if (assetInUse(a))
    return tell(
      "“" + a.name + "” đang được dùng trong scene hoặc vai nhân vật. Hãy gỡ các đối tượng dùng asset này trước khi xóa.",
    );
  removeConfirm("Xóa asset “" + a.name + "” khỏi thư viện project?", () => {
    project.assets = project.assets.filter((v) => v !== a);
    library();
    save();
    tell("Đã xóa asset “" + a.name + "”.");
  });
}
$("assets").ondragstart = (e) => {
  let el = e.target.closest("[data-asset]");
  if (el) e.dataTransfer.setData("application/x-canh-asset", el.dataset.asset);
};
async function glbs(files, place = null) {
  if (session) return;
  let dest = scene(),
    owner = project,
    added = 0;
  const fresh = [];
  if (!(await roomForFiles(files))) return;
  for (let f of files) {
    try {
      if (!f.name.toLowerCase().endsWith(".glb"))
        throw Error("Vui lòng chọn tệp .glb.");
      const data = await new Promise((r, j) => {
        const rd = new FileReader();
        rd.onload = () => r(rd.result);
        rd.onerror = j;
        rd.readAsDataURL(f);
      });
      let a = {
        id: uid(),
        name: f.name.replace(/\.glb$/i, ""),
        kind: "glb",
        data,
        clips: [],
      };
      a.clips = await inspect(a);
      await detectRigMap(a);
      if (owner !== project || !project.scenes.includes(dest)) return;
      project.assets.push(a);
      fresh.push(a);
      if (place) {
        const o = instance(a, place);
        dest.objects.push(o);
        if (dest === scene()) {
          selected = o.id;
          world?.select(selected, true);
        }
      }
      added++;
    } catch (e) {
      error(Error(f.name + " · " + e.message));
    }
  }
  if (added) {
    library();
    render();
    await populate();
    // Picture each new model once, then let go of the parsed copy of the
    // ones no scene shows yet.
    for (const a of fresh) {
      if (a.thumb || !world) continue;
      try {
        const src = await world.glbThumbnail(a);
        if (src && src.length < 200000) {
          a.thumb = src;
          athumb.set(a, src);
        }
      } catch {}
      releaseParsed(a, scene().objects.some((o) => o.asset === a.id));
    }
    if (fresh.length) library();
    save();
    if (added === files.length)
      tell(
        "Đã nhập " +
          added +
          " asset" +
          (place ? " vào scene." : ". Kéo asset từ thư viện vào scene.") +
          " Chuột phải vào asset để mở Asset editor (kích thước, rig, animation).",
      );
  }
}
$("view").ondragover = (e) => {
  if (!session) e.preventDefault();
};
$("view").ondrop = (e) => {
  e.preventDefault();
  if (session || !world) return;
  const kind = e.dataTransfer.getData("application/x-canh-widget");
  if (["bar", "cells", "dial", "thermo", "heatbar"].includes(kind)) {
    const b = $("view").getBoundingClientRect();
    tab = "director";
    director.kind = "ui";
    director.addUI(kind, "", [
      (100 * (e.clientX - b.left)) / b.width,
      (100 * (e.clientY - b.top)) / b.height,
    ]);
    return;
  }
  let p = world.dropPoint(e),
    a = asset(e.dataTransfer.getData("application/x-canh-asset"));
  if (a) addAsset(a, p);
  else if (e.dataTransfer.files.length) glbs([...e.dataTransfer.files], p);
};
$("placeArt").onclick = () => {
  modal("Đặt tranh base vào game scene", '<div id="placeArtList"></div>');
  const root = $("placeArtList");
  for (const kind of ["characters", "backgrounds"])
    for (const slot of project.story[kind]) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "choice";
      b.textContent =
        (kind === "characters" ? "Nhân vật · " : "Phông vẽ · ") + slot.name;
      b.onclick = () => {
        let a = project.assets.find(
          (a) =>
            a.kind === "vn-art" && a.artId === slot.id && a.artKind === kind,
        );
        if (!a) {
          a = {
            id: uid(),
            kind: "vn-art",
            artKind: kind,
            artId: slot.id,
            name: slot.name,
            clips: [],
          };
          project.assets.push(a);
          library();
        }
        $("dialog").close();
        addAsset(a, kind === "characters" ? [0, 0, 0] : [0, 0, -2]);
      };
      root.append(b);
    }
};
$("import").onclick = () => $("glbFiles").click();
$("glbFiles").onchange = (e) => {
  glbs([...e.target.files]);
  e.target.value = "";
};
$("open").onclick = () => $("projectFile").click();
$("projectFile").onchange = async (e) => {
  try {
    const f = e.target.files[0];
    if (!f) return;
    tell("Đang đọc " + f.name + "…");
    let p = openStudioProject(await parseJsonBlob(f));
    for (let a of p.assets) if (a.kind === "glb") await inspect(a);
    modal(
      "Mở project từ JSON?",
      "<p>Mở project <strong>" +
        esc(p.name) +
        '</strong>. Bản nhập sẽ cập nhật project cùng mã trong thư viện trên máy.</p><div class="dialogActions"><button type="button" class="outline" id="backup">Tải bản hiện tại</button><button type="button" class="accent" id="replace">Mở dự án</button></div>',
    );
    $("backup").onclick = () =>
      download(
        jsonParts(project),
        project.name + ".json",
        "application/json",
      );
    $("replace").onclick = async () => {
      $("replace").disabled = true;
      await activateProject(p);
      $("dialog").close();
    };
  } catch (e) {
    error(e);
  } finally {
    $("projectFile").value = "";
  }
};
$("addScene").onclick = () =>
  pickSceneTemplate(project, {
    modal,
    sourceScene: scene(),
    onSelect({ scene: primary, scenes, assets }) {
      project.assets.push(...assets);
      const at = index + 1;
      project.scenes.splice(at, 0, ...scenes);
      tab = primary.interaction ? "rules" : "object";
      library();
      go(at + Math.max(0, scenes.indexOf(primary)));
      save();
    },
  });
function insertScene(s, location) {
  project.scenes.splice(index + 1, 0, s);
  library();
  go(index + 1, location);
  save();
}
$("dupe").onclick = () => {
  const copy = duplicate(scene(), scene().name + " · bản sao");
  const row = scene().objects.findIndex(o => o.id === selected);
  insertScene(copy, { ...editLocation(), selected: copy.objects[row]?.id, layer: null });
};
$("rooms").onclick = () => {
  const cats = [...new Set(roomCatalog.map((r) => r.category))];
  modal(
    "Thêm scene từ mẫu phòng",
    '<label class="field">Loại không gian<select id="roomCategory">' +
      cats.map((c) => "<option>" + esc(c) + "</option>").join("") +
      '</select></label><div id="roomChoices" class="roomChoices"></div>',
  );
  $("roomChoices").style.setProperty("--room-sheet", "url(" + roomSheet + ")");
  const list = () => {
    $("roomChoices").innerHTML = roomCatalog
      .filter((r) => r.category === $("roomCategory").value)
      .map(
        (r) =>
          '<button type="button" class="choice" data-room="' +
          esc(r.id) +
          '"><span class="roomPic" style="background-position:' +
          r.variant * 50 +
          "% " +
          cats.indexOf(r.category) * 19.68 +
          '%"></span><strong>' +
          esc(r.name) +
          "</strong><small>" +
          esc(r.style) +
          "</small></button>",
      )
      .join("");
  };
  $("roomCategory").onchange = list;
  list();
  $("roomChoices").onclick = (e) => {
    const b = e.target.closest("[data-room]");
    if (b) {
      const s = createRoom(b.dataset.room, project, stage, instance);
      $("dialog").close();
      insertScene(s);
    }
  };
};
$("tabDirector").onclick = () => {
  tab = "director";
  moving = false;
  hdr();
  inspector();
};
$("rename").onclick = () =>
  askName("Đổi tên scene", scene().name, (v) => (scene().name = v));
$("projectName").onclick = () => {
  if (!session && !novel.running)
    askName("Đổi tên dự án", project.name, (v) => {
      project.name = v;
      if (project.summer) project.summer.title = v;
    });
};
$("export").onclick = exportDialog;
$("tabObj").onclick = () => {
  tab = "object";
  inspector();
};
$("tabRules").onclick = () => {
  tab = "rules";
  inspector();
};
$("animate").onclick = () => {
  if (!moving && hasSceneTimeline(scene()) && playhead >= extent) playhead = 0;
  moving = !moving;
  hdr();
};
function cameraControls() {
  const s = scene(),
    locked = !!s.fixedCamera,
    playbackLocked = !!session && locked;
  $("viewLabel").textContent = playbackLocked
    ? "Góc máy cố định"
    : s.interiorTemplate
      ? "Nội thất"
      : "Phối cảnh";
  $("cameraLock").setAttribute("aria-pressed", String(locked));
  $("cameraLock").title = locked
    ? "Mở khóa góc máy khi chơi"
    : "Lưu góc hiện tại và khóa khi chơi";
  $("cameraLock").disabled = $("cameraSave").disabled = !world || !!session;
  $("focus").disabled = !world || !!session || !object()?.visible;
  $("grid").hidden = $("home").hidden = playbackLocked;
  const homeLabel = s.camera ? "Về góc máy đã lưu" : "Về góc máy mặc định";
  $("home").title = homeLabel;
  $("home").setAttribute("aria-label", homeLabel);
}
function captureCamera() {
  const s = scene();
  s.camera = world.cameraPose();
  world.restoreCamera(s.camera);
}
$("cameraSave").onclick = () => {
  if (!world || session) return;
  captureCamera();
  cameraControls();
  save();
  tell("Đã lưu góc máy cho " + scene().name + ".");
};
$("cameraLock").onclick = () => {
  if (!world || session) return;
  const s = scene();
  s.fixedCamera = !s.fixedCamera;
  if (s.fixedCamera) captureCamera();
  cameraControls();
  save();
  tell(
    s.fixedCamera
      ? "Đã lưu và khóa góc máy khi chơi scene."
      : "Đã mở khóa góc máy khi chơi scene.",
  );
};
$("home").onclick = () => {
  if (session && scene().fixedCamera) return;
  world?.restoreCamera(scene().camera);
};
$("grid").onclick = () => {
  if (world) world.grid.visible = !world.grid.visible;
};
function tool(m) {
  mode = m;
  world?.tool(m);
  if (m === "pose" && object() && world && !world.isRigged(selected))
    tell(
      "Chọn nhân vật GLB có xương để tạo dáng. Mô hình tĩnh có thể rig trong Asset editor (chuột phải vào asset trong thư viện).",
    );
  document
    .querySelectorAll("[data-mode]")
    .forEach((b) => b.classList.toggle("on", b.dataset.mode === m));
}
$("tools").innerHTML =
  [
    ["select", "Chọn", "Q"],
    ["translate", "Di chuyển", "W"],
    ["rotate", "Xoay", "E"],
    ["scale", "Tỷ lệ", "R"],
    ["pose", "Tạo dáng: kéo tay chân tới điểm tiếp xúc · Ctrl/⌘+kéo: xoay khớp · Alt: không bám bề mặt · nhấp đúp: bỏ ghim", "T"],
  ]
    .map(
      ([m, n, k], i) =>
        '<button class="ic" data-mode="' +
        m +
        '" title="' +
        n +
        " (" +
        k +
        ')" aria-label="' +
        n +
        '">' +
        icon(["select", "move", "rotate", "scale", "pose"][i]) +
        "</button>",
    )
    .join("") +
  '<button class="ic" id="focus" title="Cận cảnh đối tượng (F)" aria-label="Cận cảnh">' +
  icon("frame") +
  "</button>";
$("tools").onclick = (e) => {
  let b = e.target.closest("button");
  if (b?.dataset.mode) tool(b.dataset.mode);
  if (b?.id === "focus") world?.focus();
};
document.onkeydown = (e) => {
  if (document.querySelector("dialog.assetEditor[open]")) return;
  // Esc leaves a scene test run started from the Game scene editor.
  if (
    e.key === "Escape" &&
    !embedded &&
    sourceProject &&
    runtimeMode === "scene-preview" &&
    !liveEditing &&
    !shell.isOpen &&
    !$("dialog").open &&
    !document.querySelector("dialog[open]")
  ) {
    e.preventDefault();
    exitRun();
    return;
  }
  if (
    editingScene() &&
    !$("dialog").open &&
    !e.isComposing &&
    !e.defaultPrevented &&
    !e.altKey &&
    (e.metaKey || e.ctrlKey)
  ) {
    const key = e.key.toLowerCase();
    const direction =
      key === "z"
        ? e.shiftKey
          ? "redo"
          : "undo"
        : key === "y" && e.ctrlKey && !e.shiftKey
          ? "redo"
          : null;
    const input = e.target.closest?.("textarea,select,input");
    const typing =
      e.target.isContentEditable ||
      (input &&
        (input.tagName !== "INPUT" ||
          !["range", "checkbox", "radio", "button", "submit"].includes(
            input.type,
          )));
    if (direction && !typing) {
      e.preventDefault();
      stepSceneHistory(direction);
      return;
    }
    if (key === "d" && !typing && !session && object()) {
      e.preventDefault();
      duplicateObject();
      return;
    }
  }
  if (
    view === "story" ||
    session ||
    $("dialog").open ||
    /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  let m = { q: "select", w: "translate", e: "rotate", r: "scale", t: "pose" }[
    e.key.toLowerCase()
  ];
  if (m) tool(m);
  if (e.key.toLowerCase() === "f") world?.focus();
  if (
    (e.key === "Delete" || e.key === "Backspace" || e.key.startsWith("Arrow")) &&
    object()?.locked
  ) {
    e.preventDefault();
    return tell("Đối tượng đang khoá. Mở khoá ở cây đối tượng để chỉnh.");
  }
  if ((e.key === "Delete" || e.key === "Backspace") && object()) {
    e.preventDefault();
    $("delObj")?.click();
  }
  const step = e.shiftKey ? 1 : 0.1,
    nudge = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }[e.key];
  if (
    nudge &&
    tab === "object" &&
    object() &&
    !e.target.closest?.("#stages,.stage-scroll,#timeTracks")
  ) {
    e.preventDefault();
    nudgeObject(...nudge);
  }
};
let returnTo = 0,
  activity = 0;
function eventToHost(type, detail = {}) {
  if (!embedded) return;
  const payload = {
    source: "canh-studio",
    type,
    sceneIndex: index,
    sceneName: scene().name,
    ...detail,
  };
  window.dispatchEvent(new CustomEvent("canh:" + type, { detail: payload }));
  if (parent !== window) {
    let origin;
    try {
      origin = new URL(document.referrer).origin;
    } catch {}
    parent.postMessage(payload, origin && origin !== "null" ? origin : "*");
  }
}
function start(first = 0, last = project.scenes.length - 1, branch = false) {
  if (!world) {
    tell("Cần WebGL 2 để chơi minigame.");
    return;
  }
  if (!branch) {
    returnTo = index;
    sceneEntry = {
      first: project.scenes[first].id,
      last: project.scenes[last].id,
    };
  }
  world.interactionClip = null;
  session = new Session(project, first, last);
  document.body.classList.add("playing");
  world.playMode = true;
  activity = 0;
  status =
    project.scenes[first].interaction ||
    project.summer?.encounters?.some(
      (e) => e.sceneId === project.scenes[first].id,
    )
      ? ""
      : project.scenes[first].taskSteps?.length
        ? "Chọn cách thực hiện từng bước."
        : project.scenes[first].auto
          ? "Scene đang tự chạy."
          : "Bấm Tương tác để bắt đầu.";
  go(first);

  $("playHud").hidden = false;
  hud();
  eventToHost(novel.running || summer.active ? "gamestart" : "start");
}
function stop() {
  if (summer.active) {
    summer.leave();
    showStory(false);
    return;
  }
  if (novel.running) {
    novel.stop();
    return;
  }
  session = null;
  world.playMode = false;
  document.body.classList.remove("playing");
  $("playHud").hidden = true;
  go(returnTo);
}
function hud() {
  let h = $("playHud");
  h.innerHTML =
    '<div class="legacyMeter"><div class="row"><span>Tiến trình</span><b id="pv"></b></div><div class="bar"><i id="pb"></i></div><div class="row"><span>Độ nhạy cảm</span><b id="hv"></b></div><div class="bar cool"><i id="hb"></i></div></div><p id="message" aria-live="polite"></p><div class="row"><button class="accent" id="hit">' +
    icon("play") +
    'Tương tác</button><button class="outline" id="rest">Nghỉ</button><button class="textbtn" id="playAudio">Bật âm</button><button class="outline" id="next">Scene tiếp theo</button><button class="outline" id="restart">Chơi lại</button></div>';
  const tasks = document.createElement("section");
  tasks.id = "sceneTask";
  h.prepend(tasks);
  if (editActive() && scene().interaction) {
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "outline";
    edit.id = "editLiveTemplate";
    edit.textContent = "Chỉnh mẫu tương tác";
    edit.onclick = () => {
      const source = authoredProject();
      const original = source.scenes.find((s) => s.id === scene().id);
      if (original)
        editSceneTemplate(source, original, {
          modal,
          error,
          onApplied: afterLiveEdit,
        });
    };
    h.querySelector(".row:last-child").append(edit);
  }
  if (summer.active) {
    const home = document.createElement("button");
    home.className = "outline";
    home.textContent = "Về nhà";
    home.id = "summerHome";
    home.onclick = () => backToSummer(false);
    h.querySelector(".row:last-child").append(home);
  }
  $("hit").onclick = () => hit();
  $("playAudio").onclick = audioControl;
  audioButtons();
  $("rest").onclick = toggleRest;
  $("next").onclick = () => playScene(index + 1);
  $("restart").onclick = () => {
    let ret = returnTo;
    const first = project.scenes.findIndex((s) => s.id === sceneEntry.first);
    const last = project.scenes.findIndex((s) => s.id === sceneEntry.last);
    if (runtimeMode !== "story")
      sceneFacts = { affection: {}, quests: [] };
    start(first, last);
    returnTo = ret;
  };
  updateHud();
}
function toggleRest() {
  if (!session || session.done) return;
  session.resting = !session.resting;
  activity = 0;
  status = session.resting ? "Đang nghỉ và hạ nhiệt." : "Đã tiếp tục.";
  updateHud();
}
function currentEncounter() {
  return (project.summer?.encounters || project.sceneEncounters)?.find(e => e.sceneId === scene().id);
}
function drawEncounter(panel, encounter) {
  const speaker = (project.summer?.people || project.scenePeople || []).find(p => p.id === encounter.speaker);
  const intro = document.createElement("p"),
    line = document.createElement("strong"),
    choices = document.createElement("div");
  intro.textContent = encounter.description || "";
  line.textContent = encounter.dialogue
    ? (speaker ? speaker.name + " · " : "") + encounter.dialogue
    : "";
  panel.append(intro, line, choices);
  for (const c of encounter.choices || [
    { label: "Tiếp tục", text: "Hoàn thành cuộc gặp." },
  ]) {
    const b = document.createElement("button");
    b.className = "outline";
    b.type = "button";
    b.textContent = c.label;
    b.dataset.response = c.id || "continue";
    b.onclick = () => {
      if (pending || !session || session.done) return;
      session.selectedResponse = c.id;
      const result = session.advance(100, 0);
      handleResult(result, index);
      if (session && !summer.active) {
        status = c.text;
        updateHud();
      }
    };
    choices.append(b);
  }
}
function updateHud() {
  if (!session) return;
  let p = session.progress[index],
    heat = Math.round(session.heat);
  const encounter = currentEncounter();
  const steps = scene().taskSteps;
  $("playHud").classList.toggle(
    "clip-rounds",
    scene().interaction?.type === "loops",
  );
  const panel = $("sceneTask"),
    ordinal = steps?.length
      ? Math.min(steps.length - 1, Math.floor((p * steps.length) / 100 + 1e-6))
      : -1;
  const key = index + "-" + ordinal + "-" + Boolean(session.done);
  const custom =
    panel && interaction.bind(panel, session, { loading: !!pending });
  if (!custom && panel && panel.dataset.key !== key) {
    panel.replaceChildren();
    panel.dataset.key = key;
    panel.hidden = (!encounter && ordinal < 0) || session.done;
    if (!panel.hidden && encounter) drawEncounter(panel, encounter);
    else if (!panel.hidden) {
      const entry = steps[ordinal],
        title = document.createElement("strong"),
        options = document.createElement("div");
      title.textContent =
        ordinal + 1 + "/" + steps.length + " · " + entry.prompt;
      panel.append(title, options);
      entry.options.forEach((name, j) => {
        const b = document.createElement("button");
        b.className = "outline";
        b.textContent = name;
        b.onclick = () => {
          if (!session || session.blocked || session.resting || pending) return;
          if (entry.tones?.[j]) audio.note(entry.tones[j]);
          if (j === entry.answer) hit(true);
          else if (
            (summer.active &&
              hasSceneFailureRoute(summer.config, summer.state)) ||
            (novel.running && novel.handlesFailure())
          )
            handleResult("fail", index);
          else {
            status = "Thử chọn cách khác.";
            updateHud();
          }
        };
        options.append(b);
      });
    }
  }
  if (!custom && panel)
    for (const b of panel.querySelectorAll("button"))
      b.disabled =
        session.resting ||
        session.blocked ||
        !!pending ||
        (!!encounter && p >= 100);
  $("hit").hidden = !!custom || !!encounter || ordinal >= 0;
  $("rest").hidden = custom
    ? scene().interaction.type !== "loops"
    : !!encounter;
  $("pv").textContent = Math.round(p) + "%";
  $("pb").style.width = p + "%";
  $("hv").textContent =
    scene().heat || scene().heatRate ? heat + " / " + scene().limit : "Tắt";
  $("hb").style.width = heat + "%";
  $("message").textContent = status;
  $("rest").textContent = session.resting ? "Tiếp tục" : "Nghỉ";
  $("rest").disabled = session.done;
  $("hit").disabled =
    session.resting || session.blocked || session.done || !!pending;
  $("next").hidden = index >= session.unlocked || session.done;
  $("restart").hidden = !session.done;
  translateSurface($("playHud"));
}
function playScene(i) {
  if (i === index || i > session.unlocked || session.done) return;
  session.select(i);
  activity = 0;
  status = session.blocked
    ? "Chờ hạ độ nhạy."
    : session.scene.auto
      ? "Scene đang tự chạy."
      : "Bấm để tương tác.";
  go(session.i);
  updateHud();
  eventToHost("scenechange");
}
function hit(taskAnswer = false) {
  if (assetStudio.active) return;
  if (scene().interaction || currentEncounter()) return;
  if (scene().taskSteps?.length && taskAnswer !== true) return;
  if (!session || pending || session.resting || session.blocked || session.done)
    return;
  let from = index,
    result =
      taskAnswer === true
        ? session.advance(100 / scene().taskSteps.length + 1e-8, scene().heat)
        : session.hit();
  activity = result === "fail" ? 0 : 0.65;
  handleResult(result, from);
}
function handleResult(result, from) {
  if (result === "fail") {
    if (summer.active && hasSceneFailureRoute(summer.config, summer.state)) {
      eventToHost("failure", { failedSceneIndex: from });
      backToSummer(false, session.selectedResponse, "failure");
      return;
    }
    if (novel.running && novel.handlesFailure()) {
      eventToHost("failure", { failedSceneIndex: from });
      audio.clear();
      session = null;
      world.playMode = false;
      novel.resume("failure");
      return;
    }
  }
  if (session.i !== index) go(session.i);
  if (result === "fail") {
    status =
      from !== index
        ? "Thất bại. Đã lùi về " + scene().name + "."
        : "Thất bại. Dừng tương tác để hạ độ nhạy.";
    eventToHost("failure", { failedSceneIndex: from });
  } else if (result === "unlock") {
    status = "Đã mở khóa " + project.scenes[session.unlocked].name + ".";
    eventToHost("unlock", { unlockedIndex: session.unlocked });
  } else if (result === "complete" && summer.active) {
    eventToHost("gamecomplete", { activity: scene().id });
    backToSummer(true, session.selectedResponse);
    return;
  } else if (result === "complete" && novel.running) {
    eventToHost("gamecomplete", { nodeId: novel.current });
    audio.clear();
    session = null;
    if (world) world.playMode = false;
    novel.resume();
    return;
  } else if (result === "complete") {
    status = "Hoàn thành minigame!";
    eventToHost("complete");
  } else status = "";
  stages();
  updateHud();
}
$("preview").onclick = () => {
  if (sourceProject) {
    exitRun();
    return;
  }
  if (session || novel.running || summer.active) stop();
  else if (view === "scene") previewSelected();
  else openRun("story");
};
$("stages").onclick = (e) => {
  let b = e.target.closest("[data-stage]");
  if (b) {
    let i = +b.dataset.stage;
    if (session) playScene(i);
    else go(i);
  }
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    audio.clear();
    checkpoint();
  }
  last = performance.now();
});
let hudTime = 0;
function frame(now) {
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (shell.isOpen || ($("dialog").open && sourceProject) ||
      document.querySelector("dialog.assetEditor[open], dialog.part-editor-modal[open]")) {
    audio.clear();
    requestAnimationFrame(frame);
    return;
  }
  if (runStarted && now - lastProgressWrite > 1800) {
    lastProgressWrite = now;
    if (!summer.active || session) checkpoint();
  }
  if (view === "story") {
    if (!document.hidden) novel.frame(elapsed);
    if (novel.stage?.timelineLooped) audio.clear();
    if (summer.active && summerRoomSet)
      audio.sync(
        summerRoomSet,
        project.media,
        novel.stage?.playbackTime || 0,
        !document.hidden && !novel.stage?.timelineFinished && summer.soundOn,
      );
    requestAnimationFrame(frame);
    return;
  }
  if (assetStudio.active) {
    if (!document.hidden && !pending) {
      assetStudio.tick(elapsed);
      world?.frame(playhead, session ? timelineTime(scene(), playhead, extent) : playhead);
    }
    requestAnimationFrame(frame);
    return;
  }
  const active = !document.hidden && !pending;
  const timeline = hasSceneTimeline(scene());
  const running =
    active &&
    (session
      ? !session.done &&
        !session.blocked &&
        !session.resting &&
        (timeline || (scene().interaction
          ? interaction.animates
          : scene().auto || activity > 0))
      : moving);
  if (running) {
    if (timeline && timelineWrapped(scene(), playhead, elapsed, extent)) audio.clear();
    playhead +=
      session && !timeline && !scene().auto && !scene().interaction
        ? Math.min(elapsed, activity)
        : elapsed;
    if (!session && timeline) {
      playhead = timelineTime(scene(), playhead, extent);
      if (scene().timeline?.loop === false && playhead >= extent) {
        moving = false;
        hdr();
      }
    }
  }
  if (session && active) {
    const was = session.blocked,
      from = index,
      result = scene().interaction
        ? interaction.tick(elapsed)
        : currentEncounter()
          ? undefined
          : session.tick(elapsed);
    if (result && result !== "hit") handleResult(result, from);
    if (was && session && !session.blocked && !session.resting)
      status = "Đã hạ nhiệt. Bạn có thể tiếp tục.";
    activity = Math.max(0, activity - elapsed);
  }
  if (view === "story") {
    requestAnimationFrame(frame);
    return;
  }
  const phase = session && timeline ? timelineTime(scene(), playhead, extent) : playhead;
  const finished = timeline && scene().timeline?.loop === false && phase >= extent;
  audio.sync(scene(), project.media, phase, running && !pending && !finished);
  overlay.frame(phase, session, director.previewLocked);
  hudTime += elapsed;
  if (hudTime > 0.08) {
    if (session) updateHud();
    else updateTime();
    hudTime = 0;
  }
  world?.frame(playhead, phase);
  requestAnimationFrame(frame);
}
async function init() {
  document
    .querySelectorAll("[data-icon]")
    .forEach((el) => (el.innerHTML = icon(el.dataset.icon)));
  document.querySelector(".brandmark").innerHTML = icon("cube");
  $("export").innerHTML = icon("export") + "Xuất";
  $("import").innerHTML = icon("import") + "Nhập GLB";
  if (!embedded) {
    let included;
    try {
      included = await ensureLibraryProject(summerProjectId, summerProject);
    } catch {
      included = summerProject(summerProjectId);
      temporaryProjects.set(summerProjectId, included);
    }
    try {
      const p =
        new URLSearchParams(location.search).get("project") === "summer"
          ? included
          : (await currentProject()) || included;
      project = openStudioProject(p);
    } catch {
      tell("Không đọc được project đang mở. Bạn có thể nhập lại bản JSON.");
      project = summerProject();
    }
    novel.reset();
    const sceneId = new URLSearchParams(location.search).get("scene");
    const requestedScene = project.scenes.findIndex((s) => s.id === sceneId);
    if (requestedScene >= 0) showScenes(requestedScene);
    else showStory(false);
    await save(true);
  } else {
    document.body.classList.add("embedded");
    novel.reset();
    openRun(["story", "single"].includes(boot.mode) ? boot.mode : "scenes");
  }
  requestAnimationFrame(frame);
}
function ensureWorld() {
  if (world) return;
  try {
    world = new World($("view"), {
      select: choose,
      change: save,
      transform: edits,
      poseEdit: () => {
        save();
        fillPoseSection();
      },
      poseStatus: (text) => {
        const hint = document.querySelector("#viewBottom .cameraHint");
        hint.dataset.idle ??= hint.textContent;
        hint.textContent = text || hint.dataset.idle;
        hint.classList.toggle("posing", !!text);
      },
      hit: () => {
        if (!editActive()) hit();
      },
    });
    wireLiveWorld(world);
  } catch (e) {
    $("warning").hidden = false;
    $("warning").textContent =
      "Không khởi tạo được WebGL 2. Hãy bật tăng tốc đồ họa trong trình duyệt.";
  }
}
const skipStoryCamera = document.createElement("button");
skipStoryCamera.id = "skipStoryCamera";
skipStoryCamera.type = "button";
skipStoryCamera.className = "outline";
skipStoryCamera.hidden = true;
skipStoryCamera.onclick = () => novel.stage?.stopCamera();
$("vnCanvas").append(skipStoryCamera);
$("vnStage").addEventListener("stagecamera", (e) => {
  skipStoryCamera.hidden = !e.detail.active;
  skipStoryCamera.textContent =
    document.documentElement.lang === "en"
      ? "Skip camera move"
      : "Bỏ qua chuyển động camera";
});
installPartEditing(World);
installSoftBodies(World);
const assetStudio = createAssetStudioTools({
  world: () => world,
  project: () => project,
  scene,
  session: () => session,
  inScene: () => view === "scene",
  modal,
  error,
  save,
  tell,
  refreshParts(o) {
    world?.applyPartShapes(o.id);
    inspector();
  },
  inserted(o) {
    selected = o.id;
    tab = "object";
    library();
    render();
    populate().then(() => world?.select(o.id, true));
    save();
  },
});
const snowmanButton = document.createElement("button");
snowmanButton.type = "button";
snowmanButton.id = "addSnowman";
snowmanButton.className = "import";
snowmanButton.textContent = "＋ Người tuyết mẫu";
snowmanButton.onclick = () => assetStudio.sample();
$("liveAssets").onclick = chooseLiveAsset;
$("placeArt").after(snowmanButton);
init().catch(error);
