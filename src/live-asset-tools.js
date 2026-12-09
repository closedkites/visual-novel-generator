import { cameraFxMarkup, bindCameraFx } from "./camera-fx.js";

const $ = (id) => document.getElementById(id);
export function pickLiveAsset(items, { modal, pick, add }) {
  modal(
    "Asset trong cảnh",
    '<div class="live-asset-picker"><label class="vnField">Đối tượng đang hiển thị<select id="liveAssetId"></select></label><div class="dialogActions"><button type="button" class="outline" id="liveAddSnowman">＋ Người tuyết mẫu</button><button type="button" class="accent" id="liveOpenAsset">Chỉnh đối tượng</button></div></div>',
  );
  const select = $("liveAssetId");
  for (const item of items) select.add(new Option(item.o.name, item.o.id));
  $("liveOpenAsset").disabled = !items.length;
  $("liveAddSnowman").hidden = !add;
  $("liveAddSnowman").onclick = () => {
    $("dialog").close();
    add();
  };
  $("liveOpenAsset").onclick = () => {
    const item = items.find((i) => i.o.id === select.value);
    if (item) pick(item);
  };
}

export function editLiveCamera({
  modal,
  objects,
  selectedId,
  name,
  current,
  commit,
  preview,
  stop,
  tell,
}) {
  if (!objects.length) return;
  const draft = {
    name,
    objects,
    cameraFx: current ? { ...current } : undefined,
  };
  modal(
    "Camera khi vào cảnh · " + name,
    '<div id="liveCameraEditor"></div><div class="dialogActions"><button type="button" id="liveCancelCamera" class="outline">Hủy</button><button type="button" id="liveSaveCamera" class="accent">Lưu camera</button></div>',
  );
  const root = $("liveCameraEditor");
  root.innerHTML = cameraFxMarkup(draft, selectedId);
  root.querySelector("[data-fx-preview]").textContent = "Lưu và xem thử";
  root.querySelector("[data-fx-skip]").hidden = true;
  // Retain the current target until the author explicitly selects another one.
  if (current && !objects.some((o) => o.id === current.targetId)) {
    root
      .querySelector("[data-fx-target]")
      .add(new Option("Đối tượng hiện vắng mặt", current.targetId, true, true));
  }
  function apply(play) {
    if (
      !Array.from(root.querySelectorAll("input"))
        .filter((i) => i.closest("[hidden]") === null)
        .every((i) => i.reportValidity())
    )
      return;
    commit(draft.cameraFx);
    $("dialog").close();
    if (play && !preview(draft.cameraFx))
      tell(
        "Chưa thể chạy camera. Kiểm tra đối tượng đang hiển thị và tùy chọn giảm chuyển động.",
      );
  }
  bindCameraFx(root, draft, {
    selectedId,
    preview: () => apply(true),
    skip: stop,
  });
  $("liveCancelCamera").onclick = () => $("dialog").close();
  $("liveSaveCamera").onclick = () => apply(false);
}
