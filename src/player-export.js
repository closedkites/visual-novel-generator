import { jsonParts } from "./big-json.js";

// Only follow explicit dialogue routes. A neighbouring card is not part of a
// single-scene export just because it follows the chosen card in the editor.
export function scenePackage(project, entry, storyNode) {
  const byId = new Map(project.scenes.map((s) => [s.id, s]));
  const ids = new Set([entry.id]);
  const assets = new Set(),
    media = new Set();
  for (const id of ids) {
    const scene = byId.get(id);
    if (!scene) throw Error("Thiếu scene đích " + id);
    for (const choice of scene.interaction?.choices ?? [])
      if (choice.nextSceneId) ids.add(choice.nextSceneId);
    for (const o of scene.objects) assets.add(o.asset);
    for (const row of [...scene.sounds, ...scene.ui, ...scene.dialogue]) {
      if (row.media) media.add(row.media);
      if (row.portrait) media.add(row.portrait);
    }
    for (const list of ["rounds", "items", "zones"])
      for (const row of scene.interaction?.[list] ?? [])
        if (row.imageId) media.add(row.imageId);
  }
  const scenes = [...ids].map((id) => structuredClone(byId.get(id)));
  for (const scene of scenes)
    for (const widget of scene.ui)
      if (widget.target && !ids.has(widget.target)) widget.target = "";
  const used = project.assets.filter((a) => assets.has(a.id));
  const start = storyNode("scene", entry.name, entry.id);
  start.background = "";
  const story = { entry: start.id, nodes: [start] };
  for (const kind of ["characters", "backgrounds"]) {
    story[kind] = project.story[kind]
      .filter((row) =>
        used.some((a) => a.artKind === kind && a.artId === row.id),
      )
      .map(({ model, ...art }) => art);
  }
  const encounters = project.summer?.encounters?.filter((e) =>
    ids.has(e.sceneId),
  );
  return {
    format: project.format,
    version: project.version,
    name: entry.name,
    projectId:
      project.projectId.slice(0, 70) + "-scene-" + entry.id.slice(0, 80),
    gameShell: project.gameShell,
    localization: project.localization,
    assets: used,
    scenes,
    story,
    media: project.media.filter((m) => media.has(m.id)),
    ...(encounters?.length
      ? {
          sceneEncounters: encounters,
          scenePeople: project.summer.people.map(({ id, name }) => ({
            id,
            name,
          })),
        }
      : {}),
  };
}

// Keep large binary payloads in separate script elements. Web engines limit
// the length of one string even when there is enough memory for the game.
export function playerParts(template, boot) {
  const slot = '<script id="bootData" type="application/json">null</script>';
  const at = template.indexOf(slot);
  if (at < 0) throw Error("Thiếu vị trí nhúng dữ liệu game.");
  const chunks = [];
  const store = (row) => {
    const { data, thumb, poseLibrary, ...rest } = row;
    if (typeof data !== "string" || data.length < 1024 * 1024)
      return { ...rest, data };
    const key = chunks.length;
    chunks.push(data);
    return { ...rest, data: { chunk: key } };
  };
  const project = {
    ...boot.project,
    assets: boot.project.assets.map(store),
    media: boot.project.media.map(store),
  };
  delete project.poseClips;
  const parts = [template.slice(0, at)];
  for (const [i, data] of chunks.entries()) {
    parts.push(
      '<script type="application/json" id="player-data-' + i + '">',
      ...jsonParts(data, { escapeLt: true }),
      "</script>",
    );
  }
  parts.push(
    '<script id="bootData" type="application/json">',
    ...jsonParts({ ...boot, project }, { escapeLt: true }),
    "</script>",
    template.slice(at + slot.length),
  );
  return parts;
}

export function readBoot(document) {
  const node = document.getElementById("bootData");
  const boot = JSON.parse(node.textContent);
  if (!boot) return null;
  node.remove();
  const project = boot.project || boot;
  for (const row of [...project.assets, ...(project.media || [])]) {
    if (!Number.isInteger(row.data?.chunk)) continue;
    const part = document.getElementById("player-data-" + row.data.chunk);
    if (!part) throw Error("Thiếu dữ liệu " + row.name);
    row.data = JSON.parse(part.textContent);
    part.remove();
  }
  return boot;
}
