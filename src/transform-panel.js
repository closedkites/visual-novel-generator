// Uniform resizing preserves the proportions and mirror signs of an instance.
const magnitude = (values) => Math.max(...values.map(Math.abs));
export function scaleTo(values, size) {
  const previous = magnitude(values);
  return previous > 0
    ? values.map((value) => (value / previous) * size)
    : [size, size, size];
}

export function quickTransformPanel() {
  return `<div class="quick-transform" data-quick-transform>
    <div class="quick-caption"><label for="turnAsset">Xoay quanh trục</label>
      <select id="turnAxis" aria-label="Trục xoay"><option>X</option><option selected>Y</option><option>Z</option></select>
      <output for="turnAsset"></output></div>
    <div class="quick-range">
      <button type="button" data-turn="-15" title="Xoay −15°" aria-label="Xoay −15°">−15°</button>
      <input id="turnAsset" type="range" min="-180" max="180" step="1">
      <button type="button" data-turn="15" title="Xoay +15°" aria-label="Xoay +15°">+15°</button></div>
    <div class="quick-caption"><label for="sizeAsset">Kích thước đồng đều</label><output for="sizeAsset"></output></div>
    <div class="quick-range">
      <button type="button" data-size="0.8" aria-label="Thu nhỏ 1,25 lần">÷1,25</button>
      <input id="sizeAsset" type="range" min="-4" max="4" step="0.01">
      <button type="button" data-size="1.25" aria-label="Phóng to 1,25 lần">×1,25</button></div>
  </div>`;
}

const compact = (n) => Number(n.toFixed(3));
const angleOnDial = (a) =>
  a >= -180 && a <= 180 ? a : ((((a + 180) % 360) + 360) % 360) - 180;
export function bindQuickTransform(host, object, { show, commit, tool }) {
  const panel = host.querySelector("[data-quick-transform]");
  if (!panel) return;
  const axis = panel.querySelector("#turnAxis");
  const turn = panel.querySelector("#turnAsset");
  const size = panel.querySelector("#sizeAsset");
  const index = () => "XYZ".indexOf(axis.value);
  const refresh = () => {
    const angle = object.r[index()];
    turn.value = angleOnDial(angle);
    turn.setAttribute("aria-valuetext", compact(angle) + "°");
    panel.querySelector('output[for="turnAsset"]').value = compact(angle) + "°";
    const scale = magnitude(object.s);
    const exponent = Math.log2(Math.max(0.000001, scale));
    size.min = Math.min(-4, Math.floor(exponent));
    size.max = Math.max(4, Math.ceil(exponent));
    size.value = exponent;
    size.setAttribute("aria-valuetext", compact(scale) + "×");
    panel.querySelector('output[for="sizeAsset"]').value = compact(scale) + "×";
  };
  const change = (mode) => {
    tool(mode);
    show();
    refresh();
  };
  axis.onchange = (e) => {
    e.stopPropagation();
    refresh();
    tool("rotate");
  };
  turn.oninput = () => {
    object.r[index()] += turn.valueAsNumber - angleOnDial(object.r[index()]);
    change("rotate");
  };
  size.oninput = () => {
    object.s = scaleTo(object.s, 2 ** size.valueAsNumber);
    change("scale");
  };
  for (const slider of [size, turn])
    slider.onchange = (e) => {
      e.stopPropagation();
      commit();
    };
  panel.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.turn) {
      object.r[index()] += Number(b.dataset.turn);
      change("rotate");
    } else {
      object.s = scaleTo(
        object.s,
        Math.max(0.000001, magnitude(object.s) * Number(b.dataset.size)),
      );
      change("scale");
    }
    commit();
  };
  refresh();
  return refresh;
}
