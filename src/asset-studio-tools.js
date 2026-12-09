import { CameraFx, cameraFxMarkup, bindCameraFx } from "./camera-fx.js";
import { createPartPreview } from "./part-preview.js";
import { editModelParts, addSnowmanSample } from "./part-editor.js";

export function createAssetStudioTools(api) {
  const effects = new CameraFx();
  const view = document.getElementById("view");
  const skip = document.createElement("button");
  skip.type = "button";
  skip.className = "outline asset-camera-skip";
  skip.hidden = true;
  view.append(skip);
  const interactionSurfaces = ["playHud", "overlays"];
  let savedInert = [];
  let entrySession,
    entryId,
    playedEntry = false;
  let revision = 0;

  function release() {
    for (const [el, previous] of savedInert) el.inert = previous;
    savedInert = [];
    skip.hidden = true;
  }
  function stop() {
    effects.stop();
    release();
  }
  skip.onclick = stop;
  function preview() {
    stop();
    const world = api.world();
    if (!world) return false;
    const started = effects.start(world, api.scene(), {
      assets: api.project().assets,
      onFinish: release,
    });
    if (!started) return false;
    if (api.session()) {
      savedInert = interactionSurfaces.map((id) => {
        const el = document.getElementById(id);
        const previous = el.inert;
        el.inert = true;
        return [el, previous];
      });
    }
    skip.textContent =
      document.documentElement.lang === "en"
        ? "Skip camera move"
        : "Bỏ qua chuyển động camera";
    skip.hidden = false;
    return true;
  }

  return {
    get active() {
      return effects.active;
    },
    stop,
    preview,
    // Capture identity before populating a scene. Rapid switches and language reloads
    // may finish out of order; only the most recent load can enter the shot.
    loading() {
      stop();
      if (entrySession !== api.session() || entryId !== api.scene().id) {
        entrySession = api.session();
        entryId = api.scene().id;
        playedEntry = false;
      }
      return ++revision;
    },
    ready(ticket) {
      if (
        ticket === revision &&
        api.session() &&
        !playedEntry &&
        api.inScene()
      ) {
        playedEntry = true;
        if (api.scene().cameraFx) preview();
      }
    },
    tick(seconds) {
      effects.update(seconds);
    },
    inspector(host, object) {
      if (!object || api.session()) return;
      const scene = api.scene(),
        project = api.project(),
        world = api.world();
      const section = document.createElement("section");
      section.className = "asset-studio-inspector";
      section.insertAdjacentHTML(
        "afterbegin",
        cameraFxMarkup(scene, object.id),
      );
      bindCameraFx(section, scene, {
        selectedId: object.id,
        save: () => {
          stop();
          api.save();
        },
        preview: () => {
          if (!preview())
            api.tell(
              "Hãy bật hiển thị đối tượng, chờ mô hình tải xong và kiểm tra cài đặt giảm chuyển động.",
            );
        },
        skip: stop,
      });
      if (project.assets.find((a) => a.id === object.asset)?.kind === "glb") {
        const parts = document.createElement("button");
        parts.id = "editGlbParts";
        parts.type = "button";
        parts.className = "outline asset-part-open";
        parts.textContent = "Chỉnh hình bộ phận";
        parts.onclick = () => {
          stop();
          Promise.resolve(
            editModelParts(project, scene, object, {
              world,
              createPreview: createPartPreview,
              modal: api.modal,
              error: api.error,
              onApplied: () => {
                api.refreshParts(object);
                api.save();
              },
            }),
          ).catch(api.error);
        };
        section.append(parts);
      }
      host.append(section);
    },
    sample() {
      if (api.session()) return;
      const scene = api.scene(),
        project = api.project();
      const object = addSnowmanSample(project, scene, {
        position: scene.interiorTemplate ? [-0.7, 0.03, 0.65] : [0, 0, 0],
      });
      api.inserted(object);
    },
  };
}
