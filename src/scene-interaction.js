const kinds = new Set(["dialogue", "loops", "ordered", "timed", "touch"]);
const copy = {
  en: {
    continue: "Continue",
    noChoice: "There are no available responses.",
    wrong: "Try a different choice.",
    success: "Scene complete.",
    rounds: "Rounds",
    completed: "Done",
    locked: "Locked",
    ready: "Ready",
    chooseRound: "Choose a round to start its animation.",
    roundDone: "Round complete. Choose the next round.",
    cooling: "Cooling down. Wait before continuing.",
    watching: "Observe before answering.",
    clock: "Time remaining",
    order: "Choose in order",
    zones: "Touch zones",
    touchHint: "Tap or drag the highlighted parts of the character.",
    needDrag: "Hold and drag this part.",
  },
  vi: {
    continue: "Tiếp tục",
    noChoice: "Hiện chưa có lời đáp phù hợp.",
    wrong: "Thử chọn cách khác.",
    success: "Đã hoàn thành cảnh.",
    rounds: "Các vòng",
    completed: "Đã xong",
    locked: "Đang khóa",
    ready: "Sẵn sàng",
    chooseRound: "Chọn một vòng để xem chuyển động.",
    roundDone: "Đã xong vòng này. Hãy chọn vòng tiếp theo.",
    cooling: "Đang hạ nhiệt. Hãy chờ để tiếp tục.",
    watching: "Quan sát trước khi trả lời.",
    clock: "Thời gian còn lại",
    order: "Chọn đúng thứ tự",
    zones: "Vùng chạm",
    touchHint: "Chạm hoặc kéo các vùng trên nhân vật.",
    needDrag: "Giữ và kéo vùng này.",
  },
};

export function sceneInteraction(scene) {
  const template = scene?.interaction;
  return kinds.has(template?.type) ? template : null;
}

export function eligibleSceneChoices(choices, context = {}) {
  const quests = new Set(context.quests || []);
  return choices.filter(
    ({ requires }) =>
      Object.entries(requires?.affection || {}).every(([id, minimum]) =>
        Object.hasOwn(context.affection || {}, id)
          ? context.affection[id] >= minimum
          : minimum <= 0,
      ) && (requires?.quests || []).every((quest) => quests.has(quest)),
  );
}

export function applySceneRewards(context = {}, rewards, questId) {
  const affection = new Map(Object.entries(context.affection || {}));
  for (const [id, change] of Object.entries(rewards?.affection || {})) {
    if (Number.isFinite(change))
      affection.set(id, Math.max(0, (affection.get(id) || 0) + change));
  }
  const quests = new Set([
    ...(context.quests || []),
    ...(rewards?.quests || []),
  ]);
  if (questId) quests.add(questId);
  return {
    ...context,
    affection: Object.fromEntries(affection),
    quests: [...quests],
  };
}

function element(tag, type, text) {
  const node = document.createElement(tag);
  if (type) node.className = `scene-interaction-${type}`;
  if (text != null) node.textContent = text;
  return node;
}

function button(label, key, handler, type = "choice") {
  const node = element("button", type, label);
  node.type = "button";
  node.dataset.interactionControl = key;
  node.addEventListener("click", handler);
  return node;
}

function freshState() {
  return {
    roundId: null,
    roundTime: {},
    elapsed: 0,
    selected: null,
    settled: false,
    notice: null,
    touched: {},
    clipZone: null,
  };
}

// Touch zones that must be completed, and how many touches each needs.
export function touchGoals(template) {
  const zones = (template?.zones || []).filter((zone) => zone.required !== false);
  return zones.map((zone) => [zone.id, Math.max(1, Math.round(safeNumber(zone.goal, 1)) || 1)]);
}

function safeNumber(value, defaultValue = 0) {
  return Number.isFinite(value) && value >= 0 ? value : defaultValue;
}

export class SceneInteraction {
  constructor({
    language,
    context,
    setContext,
    image,
    playClip,
    outcome,
    changed,
    setTouch,
  } = {}) {
    Object.assign(this, {
      language,
      context,
      setContext,
      image,
      playClip,
      outcome,
      changed,
      setTouch,
    });
    this.records = new Map();
    this.session = null;
  }

  get active() {
    return !!this.template;
  }
  get animates() {
    return (
      this.template?.type === "loops" && !!this.state.roundId && this.canPlay
    );
  }
  get text() {
    return copy[this.language?.()] || copy.en;
  }
  get canPlay() {
    return (
      this.active &&
      !this.loading &&
      !this.session.done &&
      !this.session.blocked &&
      !this.session.resting
    );
  }
  get completed() {
    return this.session.done || this.session.progress[this.session.i] >= 100;
  }

  bind(host, session, { loading = false } = {}) {
    const scene = session?.scene;
    const template = sceneInteraction(scene);
    if (session && this.session !== session) {
      const restored = this.pendingRestore;
      this.reset();
      this.session = session;
      if (restored) this.records = restored;
    }
    if (
      this.scene?.id !== scene?.id ||
      this.template !== template ||
      this.host !== host
    )
      this.signature = null;
    this.host = host;
    this.scene = scene;
    this.template = template;
    this.loading = loading;
    if (!template) {
      this.clearClip();
      this.syncTouch();
      this.panel?.remove();
      this.panel = null;
      return false;
    }
    if (!this.records.has(scene.id)) this.records.set(scene.id, freshState());
    this.state = this.records.get(scene.id);
    this.render();
    this.syncClip();
    this.syncTouch();
    return true;
  }

  reset() {
    this.clearClip();
    if (this.touchKey) this.setTouch?.(null);
    this.touchKey = null;
    this.records.clear();
    this.signature = null;
    this.pendingRestore = null;
    this.panel = null;
    this.scene = this.template = this.state = this.session = null;
  }

  snapshot() {
    return Object.fromEntries(
      [...this.records].map(([id, state]) => [
        id,
        {
          ...state,
          roundTime: { ...state.roundTime },
          touched: { ...state.touched },
        },
      ]),
    );
  }

  restore(snapshot) {
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot))
      return;
    const records = new Map(
      Object.entries(snapshot)
        .filter(([, value]) => value && typeof value === "object")
        .map(([id, value]) => [
          id,
          {
            ...freshState(),
            roundId: typeof value.roundId === "string" ? value.roundId : null,
            roundTime: Object.fromEntries(
              Object.entries(value.roundTime || {}).filter(
                ([, n]) => safeNumber(n) > 0,
              ),
            ),
            elapsed: safeNumber(value.elapsed),
            selected:
              typeof value.selected === "string" ? value.selected : null,
            settled: value.settled === true,
            notice: typeof value.notice === "string" ? value.notice : null,
            touched: Object.fromEntries(
              Object.entries(value.touched || {}).filter(
                ([, n]) => Number.isInteger(n) && n > 0,
              ),
            ),
            clipZone:
              typeof value.clipZone === "string" ? value.clipZone : null,
          },
        ]),
    );
    if (this.session) {
      this.records = records;
      this.signature = null;
      this.bind(this.host, this.session, { loading: this.loading });
    } else {
      this.pendingRestore = records;
    }
  }

  clearClip() {
    if (this.clip) this.playClip?.(null, null);
    this.clip = null;
  }

  syncClip() {
    const round =
      this.template?.type === "loops"
        ? this.template.rounds.find(({ id }) => id === this.state.roundId)
        : this.template?.type === "touch"
          ? this.template.zones.find(({ id }) => id === this.state.clipZone)
          : null;
    const actorId = round?.actorId || this.template?.actorId;
    if (!round?.clip || !actorId || this.loading) {
      this.clearClip();
      return;
    }
    const key = JSON.stringify([
      this.scene.id,
      round.id,
      actorId,
      round.clip,
      this.state.touched?.[round.id] ?? 0,
    ]);
    if (key !== this.clip) {
      this.clearClip();
      this.clip = key;
      this.playClip?.(actorId, round.clip);
    }
  }

  tick(dt) {
    if (
      !this.active ||
      this.loading ||
      this.session.done ||
      !Number.isFinite(dt) ||
      dt <= 0
    )
      return;
    if (this.template.type === "loops") {
      const round = this.template.rounds.find(
        ({ id }) => id === this.state.roundId,
      );
      if (
        round &&
        this.canPlay &&
        !this.completed &&
        !this.roundComplete(round)
      )
        this.advanceRound(round, dt);
      else this.cooldown(dt);
    }
    if (this.template.type === "timed" && this.canPlay && this.observing()) {
      this.state.elapsed = Math.min(this.duration(), this.state.elapsed + dt);
      if (this.observing()) this.updateMeters();
      else this.update();
    }
  }

  duration() {
    return Math.max(0.1, safeNumber(this.template.durationSeconds, 5));
  }
  observing() {
    return this.state.elapsed < this.duration() && !this.completed;
  }
  roundElapsed(round) {
    return Math.min(round.goal, this.state.roundTime[round.id] || 0);
  }
  roundComplete(round) {
    return this.roundElapsed(round) >= round.goal;
  }
  roundUnlocked(index) {
    return this.template.rounds
      .slice(0, index)
      .every((round) => this.roundComplete(round));
  }

  cooldown(dt) {
    this.session.heat = Math.max(
      0,
      this.session.heat - safeNumber(this.scene.cool) * dt,
    );
    if (this.session.blocked && this.session.heat <= this.scene.limit * 0.65) {
      this.session.blocked = false;
      this.state.notice = null;
      this.update();
    }
  }

  update() {
    this.signature = null;
    this.render();
    this.syncClip();
    this.syncTouch();
    this.changed?.();
  }

  completeQuest() {
    if (this.template.questId)
      this.setContext?.(
        applySceneRewards(this.context?.(), undefined, this.template.questId),
      );
  }

  progress(gain, heat = 0, detail = {}) {
    const from = this.session.i;
    const result = this.session.advance(gain, heat);
    this.finishProgress(result, from, detail);
  }

  finishProgress(result, from, detail = {}) {
    let text = detail.text;
    if (result === "unlock" || result === "complete") {
      this.completeQuest();
      text ||= this.template.successText || this.text.success;
      this.state.notice = text;
    }
    if (result === "fail" && this.session.i !== from) {
      this.records.delete(this.scene.id);
      this.records.delete(this.session.scene.id);
    }
    this.update();
    this.outcome?.({ result, from, ...detail, ...(text ? { text } : {}) });
  }

  chooseDialogue(id) {
    if (!this.canPlay || this.completed || this.state.selected) return;
    const choice = eligibleSceneChoices(
      this.template.choices,
      this.context?.(),
    ).find((item) => item.id === id);
    if (!choice) return;
    this.state.selected = id;
    this.state.notice = choice.text || null;
    if (choice.rewards)
      this.setContext?.(applySceneRewards(this.context?.(), choice.rewards));
    if (choice.text) {
      this.update();
      this.panel
        ?.querySelector('[data-interaction-control="continue"]')
        ?.focus();
    } else this.finishDialogue(choice);
  }

  finishDialogue(choice) {
    if (!this.canPlay || this.state.settled || this.completed) return;
    this.state.settled = true;
    const detail = { choiceId: choice.id, text: choice.text || "" };
    if (choice.nextSceneId) {
      this.update();
      this.outcome?.({
        result: "branch",
        from: this.session.i,
        nextSceneId: choice.nextSceneId,
        ...detail,
      });
    } else this.progress(100, 0, detail);
  }

  selectRound(index) {
    if (this.loading || this.session.done || !this.roundUnlocked(index)) return;
    if (this.state.roundId === this.template.rounds[index].id) this.clearClip();
    this.state.roundId = this.template.rounds[index].id;
    this.state.notice = null;
    this.update();
  }

  advanceRound(round, dt) {
    const from = this.session.i;
    const elapsed = this.roundElapsed(round);
    const seconds = Math.min(dt, round.goal - elapsed);
    const done = seconds >= round.goal - elapsed;
    const rounds = this.template.rounds;
    const last = done && round === rounds.at(-1);
    const gain = last ? 100 : ((seconds / round.goal) * 100) / rounds.length;
    const heat =
      (safeNumber(this.scene.heatRate) || safeNumber(this.scene.heat)) *
      seconds;
    const result = this.session.advance(gain, heat);
    if (result === "fail") {
      this.finishProgress(result, from);
      return;
    }
    this.state.roundTime[round.id] = done ? round.goal : elapsed + seconds;
    if (done) {
      this.state.notice = last ? null : this.text.roundDone;
      this.finishProgress(result, from);
    } else this.updateMeters();
  }

  chooseOrdered(id) {
    if (!this.canPlay || this.completed) return;
    const order = this.template.order;
    const position = this.sequencePosition();
    if (order[position] !== id) {
      this.failAnswer();
      return;
    }
    this.state.notice = null;
    this.progress(position + 1 === order.length ? 100 : 100 / order.length);
  }

  sequencePosition() {
    return Math.min(
      this.template.order.length,
      Math.floor(
        (this.session.progress[this.session.i] * this.template.order.length) /
          100 +
          1e-6,
      ),
    );
  }

  chooseTimed(id) {
    if (!this.canPlay || this.completed || this.observing()) return;
    if (id === this.template.answer) this.progress(100);
    else {
      this.state.elapsed = 0;
      this.failAnswer();
    }
  }

  // Tell the 3D view which zones the player can touch right now.
  syncTouch() {
    const touch =
      this.template?.type === "touch" && this.canPlay && !this.completed
        ? this.template
        : null;
    const key = touch
      ? JSON.stringify([this.scene.id, touch.actorId, touch.zones])
      : null;
    if (key === this.touchKey) return;
    this.touchKey = key;
    this.setTouch?.(
      touch ? { actorId: touch.actorId, zones: touch.zones } : null,
    );
  }

  zoneDone(zone) {
    const goal = touchGoals(this.template).find(([id]) => id === zone.id)?.[1];
    return !!goal && (this.state.touched[zone.id] || 0) >= goal;
  }

  // kind: "tap", "drag" (from the 3D view) or "button" (panel, keyboard).
  touchZone(id, kind = "tap") {
    if (this.template?.type !== "touch" || !this.canPlay || this.completed)
      return false;
    const zone = this.template.zones.find((item) => item.id === id);
    if (!zone) return false;
    if (zone.effect === "grab" && kind === "tap") {
      this.state.notice = zone.hint || this.text.needDrag;
      this.update();
      return false;
    }
    const goals = touchGoals(this.template);
    const wasDone = this.zoneDone(zone);
    this.state.touched[id] = (this.state.touched[id] || 0) + 1;
    this.state.clipZone = id;
    this.state.notice = zone.text || null;
    if (!wasDone && this.zoneDone(zone)) {
      const done = goals.filter(([key, goal]) => (this.state.touched[key] || 0) >= goal).length;
      const heat = safeNumber(this.scene.heat);
      this.progress(done >= goals.length ? 100 : 100 / goals.length, heat, {
        text: zone.text,
      });
    } else this.update();
    return true;
  }

  failAnswer() {
    this.state.notice = this.template.wrongText || this.text.wrong;
    this.update();
    this.outcome?.({
      result: "fail",
      from: this.session.i,
      text: this.state.notice,
    });
  }

  render() {
    if (!this.host || !this.active) return;
    const { type } = this.template;
    const eligible =
      type === "dialogue"
        ? eligibleSceneChoices(this.template.choices, this.context?.())
        : [];
    const key = JSON.stringify([
      this.scene.id,
      this.language?.(),
      this.loading,
      this.session.done,
      this.session.resting,
      this.session.blocked,
      this.completed,
      this.state.roundId,
      this.state.selected,
      this.state.settled,
      this.state.notice,
      type === "loops"
        ? this.template.rounds.map((round) => this.roundComplete(round))
        : null,
      type === "ordered" ? this.sequencePosition() : null,
      type === "timed" ? this.observing() : null,
      type === "touch" ? this.state.touched : null,
      eligible.map(({ id }) => id),
    ]);
    if (this.signature === key && this.panel?.parentElement === this.host) {
      this.updateMeters();
      return;
    }
    this.signature = key;
    const focus = this.host.contains(document.activeElement)
      ? document.activeElement.dataset.interactionControl
      : null;
    const panel = element("section", "panel");
    panel.classList.add("scene-interaction", `scene-interaction-${type}`);
    this.panel = panel;
    this.host.hidden = false;
    if (this.template.speaker)
      panel.append(element("p", "speaker", this.template.speaker));
    const prompting =
      type === "timed" && this.observing()
        ? this.text.watching
        : this.template.prompt;
    panel.append(element("h3", "prompt", prompting));
    if (type === "dialogue") this.renderDialogue(panel, eligible);
    if (type === "loops") this.renderLoops(panel);
    if (type === "ordered") this.renderOrdered(panel);
    if (type === "timed") this.renderTimed(panel);
    if (type === "touch") this.renderTouch(panel);
    if (this.state.notice && type !== "dialogue") {
      const notice = element("p", "notice", this.state.notice);
      notice.setAttribute("role", "status");
      panel.append(notice);
    }
    this.host.replaceChildren(panel);
    this.updateMeters();
    if (focus) {
      const control = Array.from(
        panel.querySelectorAll("[data-interaction-control]"),
      ).find((node) => node.dataset.interactionControl === focus);
      const next =
        control && !control.disabled
          ? control
          : panel.querySelector("[data-interaction-control]:not(:disabled)");
      next?.focus({ preventScroll: true });
    }
  }

  renderDialogue(panel, eligible) {
    const selected = this.template.choices.find(
      ({ id }) => id === this.state.selected,
    );
    if (selected && this.state.notice)
      panel.append(element("p", "notice", this.state.notice));
    if (this.completed || this.state.settled) return;
    const actions = element("div", "choices");
    if (selected) {
      const proceed = button(
        this.text.continue,
        "continue",
        () => this.finishDialogue(selected),
        "primary",
      );
      proceed.disabled = !this.canPlay;
      actions.append(proceed);
    } else if (eligible.length) {
      for (const choice of eligible)
        actions.append(
          this.optionButton(
            choice,
            () => this.chooseDialogue(choice.id),
            !this.canPlay,
          ),
        );
    } else panel.append(element("p", "notice", this.text.noChoice));
    if (actions.childElementCount) panel.append(actions);
  }

  renderLoops(panel) {
    const selectors = element("div", "rounds");
    selectors.setAttribute("role", "group");
    selectors.setAttribute("aria-label", this.text.rounds);
    for (const [index, round] of this.template.rounds.entries()) {
      const selected = round.id === this.state.roundId;
      const complete = this.roundComplete(round);
      const open = this.roundUnlocked(index);
      const visual = this.visualFor(round);
      const label = round.buttonLabel || String(index + 1);
      const control = button(
        visual ? null : label,
        `round-${round.id}`,
        () => this.selectRound(index),
        "round",
      );
      if (visual) control.append(visual);
      else if (round.buttonLabel) control.dataset.textBadge = "true";
      control.setAttribute(
        "aria-label",
        `${round.label} · ${complete ? this.text.completed : open ? this.text.ready : this.text.locked}`,
      );
      control.setAttribute("aria-pressed", String(selected));
      control.dataset.completed = String(complete);
      control.disabled = !open || this.loading || this.session.done;
      selectors.append(control);
    }
    panel.append(selectors);
    const round = this.template.rounds.find(
      ({ id }) => id === this.state.roundId,
    );
    const detail = element("div", "round-detail");
    if (round) {
      detail.append(element("strong", "round-name", round.label));
      if (round.prompt) detail.append(element("p", "clue", round.prompt));
      detail.append(this.meter(round.label, "round", round.goal));
    } else detail.append(element("p", "clue", this.text.chooseRound));
    panel.append(detail);
    if (this.session.blocked)
      panel.append(element("p", "notice", this.text.cooling));
  }

  renderOrdered(panel) {
    const position = this.sequencePosition();
    const count = element(
      "p",
      "count",
      `${position} / ${this.template.order.length}`,
    );
    count.setAttribute(
      "aria-label",
      `${this.text.order} · ${count.textContent}`,
    );
    panel.append(count);
    if (this.completed) return;
    const buttons = element("div", "choices");
    for (const item of this.template.items) {
      const used = this.template.order.slice(0, position).includes(item.id);
      buttons.append(
        this.optionButton(
          item,
          () => this.chooseOrdered(item.id),
          used || !this.canPlay,
        ),
      );
    }
    panel.append(buttons);
  }

  renderTimed(panel) {
    if (this.completed) return;
    if (this.observing()) {
      const clue = element("p", "clue", this.template.clue);
      clue.tabIndex = -1;
      clue.dataset.interactionControl = "clue";
      panel.append(clue, this.meter(this.text.clock, "time", this.duration()));
      return;
    }
    const buttons = element("div", "choices");
    for (const item of this.template.choices)
      buttons.append(
        this.optionButton(item, () => this.chooseTimed(item.id), !this.canPlay),
      );
    panel.append(buttons);
  }

  renderTouch(panel) {
    const goals = touchGoals(this.template);
    const done = goals.filter(
      ([id, goal]) => (this.state.touched[id] || 0) >= goal,
    ).length;
    const count = element("p", "count", `${done} / ${goals.length}`);
    count.setAttribute("aria-label", `${this.text.zones} · ${count.textContent}`);
    panel.append(count);
    if (this.completed) return;
    panel.append(element("p", "clue", this.text.touchHint));
    const buttons = element("div", "choices");
    buttons.classList.add("scene-interaction-zones");
    for (const zone of this.template.zones) {
      const option = this.optionButton(
        zone,
        () => this.touchZone(zone.id, "button"),
        !this.canPlay,
      );
      option.dataset.effect = zone.effect === "grab" ? "grab" : "poke";
      option.dataset.completed = String(this.zoneDone(zone));
      buttons.append(option);
    }
    panel.append(buttons);
  }

  meter(label, key, max) {
    const row = element("label", "meter");
    const title = element("span", "meter-label", label);
    const number = element("span", "count");
    number.dataset.value = key;
    number.setAttribute("aria-hidden", "true");
    title.append(number);
    const meter = element("progress", "bar");
    meter.max = max;
    meter.dataset.meter = key;
    row.append(title, meter);
    return row;
  }

  updateMeters() {
    if (!this.panel || !this.session) return;
    for (const meter of this.panel.querySelectorAll("[data-meter]")) {
      const key = meter.dataset.meter;
      const number = this.panel.querySelector(`[data-value="${key}"]`);
      if (key === "round") {
        const round = this.template.rounds.find(
          ({ id }) => id === this.state.roundId,
        );
        meter.value = round ? this.roundElapsed(round) : 0;
        number.textContent = `${Math.round((meter.value * 100) / meter.max)}%`;
      } else {
        meter.value = Math.max(0, this.duration() - this.state.elapsed);
        number.textContent = `${Math.ceil(meter.value)} s`;
      }
    }
  }

  optionButton(item, handler, disabled) {
    const option = button(item.label, item.id, handler);
    option.disabled = disabled;
    const visual = this.visualFor(item);
    if (visual) option.prepend(visual);
    return option;
  }

  visualFor(item) {
    const src = item.imageId && this.image?.(item.imageId);
    if (
      typeof src === "string" &&
      /^data:image\/(?:png|jpeg|webp|gif|avif);base64,/i.test(src)
    ) {
      const image = element("img", "image");
      image.src = src;
      image.alt = "";
      return image;
    }
    if (item.icon) {
      const mark = element("span", "icon", item.icon);
      mark.setAttribute("aria-hidden", "true");
      return mark;
    }
    return null;
  }
}
