import { clamp } from "./composition.js";
import { arrayBufferOf, dataUrlBytes } from "./data-url.js";
export const readData = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
export class Soundtrack {
  constructor(report) {
    this.report = report;
    this.buffers = new WeakMap();
    this.voices = new Map();
    this.enabled = false;
  }
  context() {
    return (this.ctx ??= new AudioContext());
  }
  async enable() {
    try {
      await this.context().resume();
      this.enabled = this.ctx.state === "running";
      return this.enabled;
    } catch (e) {
      this.report(e);
      return false;
    }
  }
  note(hz) {
    if (!this.enabled || !Number.isFinite(hz) || hz <= 0 || hz > 20000) return;
    const ctx = this.context(),
      now = ctx.currentTime;
    const oscillator = ctx.createOscillator(),
      gain = ctx.createGain();
    oscillator.type = "triangle";
    oscillator.frequency.value = hz;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.57);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
  }
  async measure(file) {
    return (await this.context().decodeAudioData(await file.arrayBuffer()))
      .duration;
  }
  buffer(m) {
    if (!this.buffers.has(m)) {
      const rec = {};
      this.buffers.set(m, rec);
      dataUrlBytes(m.data)
        .then((b) => this.context().decodeAudioData(arrayBufferOf(b)))
        .then((b) => (rec.audio = b))
        .catch((e) => this.report(e));
    }
    return this.buffers.get(m).audio;
  }
  stop(id) {
    let v = this.voices.get(id);
    if (!v) return;
    v.node.stop();
    v.node.disconnect();
    v.gain.disconnect();
    this.voices.delete(id);
  }
  clear() {
    for (const id of this.voices.keys()) this.stop(id);
  }
  sync(scene, media, time, running) {
    if (!running || !this.enabled || this.ctx?.state !== "running") {
      this.clear();
      return;
    }
    let active = new Set();
    for (const a of scene.sounds) {
      const span = a.end - a.start,
        t = time - a.at;
      if (t < 0 || (!a.loop && t >= span)) continue;
      const m = media.find((m) => m.id === a.media);
      if (!m) continue;
      const b = this.buffer(m);
      if (!b) continue;
      active.add(a.id);
      let v = this.voices.get(a.id);
      const key = [a.media, a.at, a.start, a.end, a.loop].join("|");
      if (
        v &&
        (v.key !== key ||
          Math.abs(this.ctx.currentTime - v.startCtx - (time - v.startTime)) >
            0.22)
      ) {
        this.stop(a.id);
        v = null;
      }
      if (!v) {
        const node = this.ctx.createBufferSource(),
          gain = this.ctx.createGain();
        node.buffer = b;
        node.loop = a.loop;
        node.loopStart = a.start;
        node.loopEnd = a.end;
        node.connect(gain).connect(this.ctx.destination);
        const ofs = a.start + (a.loop ? t % span : t);
        gain.gain.value = a.volume;
        if (a.loop) node.start(0, ofs);
        else node.start(0, ofs, Math.max(0.001, a.end - ofs));
        v = {
          node,
          gain,
          key,
          startTime: time,
          startCtx: this.ctx.currentTime,
        };
        this.voices.set(a.id, v);
      }
      v.gain.gain.value = a.volume;
    }
    for (const id of this.voices.keys()) if (!active.has(id)) this.stop(id);
  }
}
function node(tag, cls) {
  let el = document.createElement(tag);
  if (cls) el.className = cls;
  return el;
}
const sandboxHead =
  "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><style>html,body{margin:0;background:transparent;color:white}</style>";
export class Overlay {
  constructor(host, select, changed, onAction) {
    this.host = host;
    this.select = select;
    this.changed = changed;
    this.layers = [];
    this.selected = null;
    host.addEventListener("pointerdown", (e) => this.drag(e));
    window.addEventListener("message", (e) => {
      if (
        !this.play ||
        !this.layers.some(
          (l) => l.iframe && l.iframe.contentWindow === e.source,
        )
      )
        return;
      if (
        e.data?.source === "canh-ui" &&
        ["hit", "next", "rest"].includes(e.data.action)
      )
        onAction(e.data.action);
    });
  }
  rebuild(s, p, play) {
    this.s = s;
    this.p = p;
    this.play = play;
    this.host.replaceChildren();
    this.layers = s.ui.map((w) => {
      const el = node(
        "div",
        "hudLayer " + (w.type === "bar" ? "linearMeter" : w.type),
      );
      el.dataset.wid = w.id;
      if (!play) el.title = "Giá trị minh họa · Kéo để di chuyển";
      this.host.append(el);
      const layer = { w, el };
      const m = p.media.find((m) => m.id === w.media);
      if (w.type === "image") {
        const img = node("img");
        img.alt = w.label;
        img.src = m?.data || "";
        el.append(img);
      } else if (w.type === "html") {
        const f = node("iframe");
        f.title = w.label;
        f.setAttribute("sandbox", "allow-scripts");
        f.srcdoc = sandboxHead + (m?.data || "");
        el.append(f);
        layer.iframe = f;
      } else {
        const title = node("div", "meterTitle"),
          label = node("span"),
          value = node("b");
        label.textContent = w.symbol + " " + w.label;
        title.append(label, value);
        const well = node("div", "meterWell"),
          fill = node("i");
        well.append(fill);
        el.append(title, well);
        Object.assign(layer, { value, fill, well });
      }
      if (!play) {
        let grip = node("i", "resizeGrip");
        grip.title = "Kéo để đổi kích thước";
        el.append(grip);
      }
      this.position(layer);
      return layer;
    });
    this.line = node("div", "novel");
    this.line.hidden = true;
    this.host.append(this.line);
    this.cue = null;
    this.mark(this.selected);
  }
  position({ w, el }) {
    Object.assign(el.style, {
      left: w.x + "%",
      top: w.y + "%",
      width: w.w + "%",
      height: w.h + "%",
    });
    el.style.setProperty("--tint", w.color);
  }
  mark(id) {
    this.selected = id;
    for (let l of this.layers)
      l.el.classList.toggle("picked", !this.play && l.w.id === id);
  }
  drag(e) {
    if (this.play || e.button !== 0) return;
    const el = e.target.closest("[data-wid]");
    if (!el) return;
    const l = this.layers.find((l) => l.el === el),
      w = l.w;
    this.select(w.id);
    this.mark(w.id);
    let rect = this.host.getBoundingClientRect(),
      start = [e.clientX, e.clientY, w.x, w.y, w.w, w.h],
      resize = e.target.matches(".resizeGrip");
    el.setPointerCapture(e.pointerId);
    e.preventDefault();
    el.onpointermove = (ev) => {
      const dx = (100 * (ev.clientX - start[0])) / rect.width,
        dy = (100 * (ev.clientY - start[1])) / rect.height;
      if (resize) {
        w.w = clamp(start[4] + dx, 4, 100 - w.x);
        w.h = clamp(start[5] + dy, 4, 100 - w.y);
      } else {
        w.x = clamp(start[2] + dx, 0, 100 - w.w);
        w.y = clamp(start[3] + dy, 0, 100 - w.h);
      }
      this.position(l);
    };
    el.onpointerup = el.onpointercancel = () => {
      el.onpointerup = el.onpointercancel = el.onpointermove = null;
      this.changed();
    };
  }
  frame(time, session, previewLocked = false) {
    if (!this.s) return;
    for (const l of this.layers) {
      let { w, el } = l;
      const target = w.target
          ? this.p.scenes.findIndex((s) => s.id === w.target)
          : this.p.scenes.indexOf(this.s),
        locked = session ? target > session.unlocked : previewLocked;
      el.dataset.fx = locked ? w.locked : w.opened;
      el.hidden = locked && w.locked === "hide";
      if (!l.value) continue;
      const percent = clamp(
        session
          ? w.source === "heat"
            ? session.heat
            : session.progress[target] || 0
          : locked
            ? 0
            : w.source === "heat"
              ? 32
              : 64,
        0,
        100,
      );
      const v = Math.round(percent);
      if (v !== l.last) {
        l.last = v;
        l.value.textContent = v + "%";
        el.style.setProperty("--level", v + "%");
      }
    }
    const d = this.s.dialogue
      .filter((d) => time >= d.at && time < d.at + d.length)
      .sort((a, b) => b.at - a.at)[0];
    if (d !== this.cue) {
      this.cue = d;
      this.line.replaceChildren();
      this.line.hidden = !d;
      if (d) {
        this.line.dataset.place = d.place;
        this.line.dataset.effect = d.effect;
        let pic = this.p.media.find((m) => m.id === d.portrait);
        if (pic) {
          const img = node("img");
          img.src = pic.data;
          img.alt = "";
          this.line.append(img);
        }
        let box = node("div"),
          name = node("b");
        name.textContent = d.speaker;
        this.text = node("p");
        box.append(name, this.text);
        this.line.append(box);
      }
    }
    if (d) {
      const dt = time - d.at;
      const txt =
        d.effect === "type"
          ? Array.from(d.text)
              .slice(0, Math.floor(dt * d.rate) + 1)
              .join("")
          : d.text;
      if (this.text.textContent !== txt) this.text.textContent = txt;
      this.line.style.opacity = d.effect === "fade" ? Math.min(1, dt / 0.4) : 1;
    }
  }
}
