import {
  actionsFor,
  activeScene,
  advance,
  advanceDay,
  availableDialogues,
  availableMilestones,
  availableEncounterChoices,
  matchesSummerRoom,
  matchesSummerTiming,
  chooseResponse,
  closeExchange,
  currentExchange,
  doorStatus,
  encounterAt,
  finishActivity,
  interact,
  newSummerState,
  observeRoom,
  occupants,
  roomAccess,
  startActivity,
  startDialogue,
  startEncounter,
} from "./summer-rules.js";

const shortDate = new Intl.DateTimeFormat("vi-VN", {
  day: "numeric",
  month: "numeric",
  timeZone: "UTC",
});
const longDate = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long",
  day: "numeric",
  month: "numeric",
  timeZone: "UTC",
});

function dateLabel(date, format = shortDate) {
  const value = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(value.getTime()) ? "" : format.format(value);
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content != null) node.textContent = content;
  return node;
}

function button(label, onClick, className = "summer-button", focusKey) {
  const node = element("button", className, label);
  node.type = "button";
  if (focusKey) node.dataset.focusKey = focusKey;
  node.addEventListener("click", onClick);
  return node;
}

function textIcon(content, className = "summer-icon") {
  const node = element("span", className, content);
  node.setAttribute("aria-hidden", "true");
  return node;
}

function personDot(person) {
  const dot = textIcon(null, "summer-person-dot");
  if (person.color) dot.style.setProperty("--person-color", person.color);
  return dot;
}

function hasDoor(room) {
  return (
    room &&
    room.entry !== "direct" &&
    (room.entry === "knock" || room.private || room.id === "bath")
  );
}

export class SummerPlayer {
  constructor({
    project,
    showRoom,
    launch,
    exit,
    complete,
    container,
    setSound,
    devEditing,
    editContext,
    openMenu,
    soundPreference,
    language,
    translate,
  }) {
    Object.assign(this, {
      devEditing,
      editContext,
      openMenu,
      soundPreference,
      language,
      translate,
    });
    this.getProject = project;
    this.showRoom = showRoom;
    this.launch = launch;
    this.exit = exit;
    this.complete = complete;
    this.container = container;
    this.setSound = setSound;
    this.view = null;
    this.soundOn = false;
  }

  get active() {
    return this.view !== null;
  }

  start() {
    if (this.active) return true;
    const project = this.getProject();
    const config = project?.summer;
    const canvas = this.container || document.getElementById("vnCanvas");
    if (!config?.rooms?.length || !canvas) return false;

    this.bindProject(project);
    this.embedded = document.body.classList.contains("embedded");
    const mode = this.embedded ? "export" : "preview";
    const saveKey = `vn-summer:1:${mode}:${project.projectId || config.title}`;
    const inMemorySave = saveKey === this.saveKey ? this.saved : null;
    this.saveKey = saveKey;
    this.saved = this.readSave() || inMemorySave;
    this.state = null;
    this.sceneKey = null;
    this.view = "title";
    this.overlay = element("div", "summer-ui");
    this.overlay.id = "summerUI";
    this.status = element("span", "summer-live");
    this.status.setAttribute("role", "status");
    this.surface = element("div", "summer-surface");
    this.overlay.append(this.status, this.surface);
    canvas.append(this.overlay);
    if (this.soundOn) this.setSound?.(true);
    this.paint();
    this.focus("begin");
    return true;
  }

  bindProject(project) {
    const config = project.summer;
    this.config = config;
    this.residents = config.people.filter(
      (person) => person.id !== config.playerId,
    );
    this.portraits = new Map(
      (project.story?.characters || []).map(({ id, image, preview }) => [
        id,
        image || preview,
      ]),
    );
    this.floors = [...new Set(config.rooms.map((room) => room.floor))].sort();
    if (this.state && this.view === "play") {
      const exchange = currentExchange(config, this.state);
      const present = occupants(config, this.state)[this.roomId] || [];
      if (
        exchange &&
        (!matchesSummerTiming(this.state, exchange) ||
          !matchesSummerRoom(exchange, this.roomId) ||
          (exchange.personId && !present.includes(exchange.personId)))
      ) {
        this.state = closeExchange(config, this.state);
        this.observation = null;
        this.personId = null;
      }
    }
    this.sceneKey = null;
  }

  editAt(type, detail = {}) {
    this.editContext?.({
      type,
      roomId: this.roomId,
      personId: this.personId,
      weekday: this.state.weekday,
      shift: this.state.shift,
      date: this.state.date,
      ...detail,
    });
  }

  leave() {
    if (!this.active) return;
    this.save();
    this.view = null;
    this.overlay?.remove();
    this.overlay = null;
    this.surface = null;
    this.status = null;
    this.sceneKey = null;
    this.state = null;
    this.audioContext?.close().catch(() => {});
    this.audioContext = null;
    if (this.soundOn) this.setSound?.(false);
  }

  resumeScene(result) {
    if (this.view !== "activity" || !this.state?.activityId) return;
    const sceneId = this.state.activityId;
    const success = result !== false && result?.success !== false;
    const outcome = result?.outcome || (success ? "success" : "cancel");
    let next = finishActivity(
      this.config,
      this.state,
      sceneId,
      success,
      result?.choiceId,
      outcome,
    );
    if (next === this.state)
      next = finishActivity(
        this.config,
        this.state,
        sceneId,
        false,
        undefined,
        "cancel",
      );
    const activity = activeScene(this.config, next);
    if (activity && !next.endingId) {
      this.state = next;
      this.openScene(activity);
      return;
    }
    const origin = next.returnInteraction;
    const exchange = currentExchange(this.config, next);
    const dialogueRoom = origin?.roomId || exchange?.roomId;
    if (dialogueRoom) this.roomId = this.roomFor(dialogueRoom).id;
    this.mapFloor = this.currentRoom.floor;
    this.observation =
      origin && ["observation", "encounter"].includes(origin.type)
        ? {
            encounterId: origin.type === "encounter" ? origin.id : undefined,
            returnRoomId: this.activityReturnRoomId || this.config.startRoom,
          }
        : null;
    this.activityReturnRoomId = null;
    this.sceneKey = null;
    this.personId = exchange?.personId || origin?.personId || null;
    this.update(next);
    this.focus(this.personId ? "exchange-heading" : "room-heading");
  }

  readSave() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(this.saveKey));
      const state = saved?.state;
      if (
        !state ||
        !Number.isInteger(state.day) ||
        state.day < 0 ||
        !Number.isInteger(state.shift) ||
        !this.config.shifts[state.shift] ||
        !Number.isInteger(state.weekday) ||
        !this.config.weekdays[state.weekday] ||
        typeof state.date !== "string" ||
        !dateLabel(state.date) ||
        state.date < this.config.startDate ||
        state.date > this.config.endDate ||
        !state.affection ||
        !state.dailyGains ||
        !Array.isArray(state.periodPeople) ||
        !Array.isArray(state.usedActions) ||
        !Array.isArray(state.completedActivities) ||
        (state.endingId &&
          !this.config.endings.some(({ id }) => id === state.endingId))
      )
        return null;
      return saved;
    } catch {
      return null;
    }
  }

  save() {
    if (!this.state) return;
    this.saved = {
      state: this.state,
      roomId: this.roomId,
      doorRoomId: this.doorRoomId,
      doorTried: this.doorTried,
      activityReturnRoomId: this.activityReturnRoomId,
      observation: this.observation,
      personId: this.personId,
    };
    try {
      window.localStorage.setItem(this.saveKey, JSON.stringify(this.saved));
    } catch {
      // The current run still works when the browser blocks persistent storage.
    }
  }

  focus(key) {
    const target = Array.from(
      this.surface.querySelectorAll("[data-focus-key]"),
    ).find((node) => node.dataset.focusKey === key);
    if (target?.getClientRects().length) target.focus({ preventScroll: true });
  }

  startRun(saved = null) {
    this.state = saved?.state || newSummerState(this.config);
    this.roomId =
      this.config.rooms.find((room) => room.id === saved?.roomId)?.id ||
      this.config.startRoom ||
      this.config.rooms[0].id;
    const door = this.config.rooms.find(
      (room) => room.id === saved?.doorRoomId,
    );
    this.doorRoomId = hasDoor(door) ? door.id : null;
    this.doorTried = !!(this.doorRoomId && saved?.doorTried);
    this.activityReturnRoomId =
      this.config.rooms.find((room) => room.id === saved?.activityReturnRoomId)
        ?.id || null;
    this.mapFloor = door?.floor || this.currentRoom.floor;
    const exchange = currentExchange(this.config, this.state);
    if (!exchange && !this.state.activityId && !this.state.returnInteraction)
      this.state = closeExchange(this.config, this.state);
    this.personId = saved?.personId || exchange?.personId || null;
    const legacy = this.config.encounters?.some(
      ({ id }) => id === saved?.observation?.encounterId,
    );
    this.observation =
      legacy || exchange?.type === "observation"
        ? saved?.observation || { returnRoomId: this.config.startRoom }
        : null;
    this.mapOpen = !!this.doorRoomId;
    this.endingReported = !!this.state.endingId;
    if (this.state.activityId) {
      const activity = activeScene(this.config, this.state);
      if (activity) {
        this.openScene(activity);
        return;
      }
      this.state = { ...this.state, activityId: null };
      this.activityReturnRoomId = null;
    }
    this.view = this.state.endingId
      ? "ending"
      : this.doorRoomId
        ? "door"
        : "play";
    this.stayInAccessibleRoom();
    this.save();
    this.paint();
    this.focus(
      this.view === "ending"
        ? "ending-heading"
        : this.view === "door"
          ? "open-door"
          : "room-heading",
    );
  }

  get currentRoom() {
    return (
      this.config.rooms.find((room) => room.id === this.roomId) ||
      this.config.rooms[0]
    );
  }

  roomFor(id, fallback) {
    return (
      this.config.rooms.find((room) => room.id === id) ||
      fallback ||
      this.config.rooms[0]
    );
  }

  stayInAccessibleRoom() {
    if (
      this.view !== "play" ||
      roomAccess(this.config, this.state, this.roomId).available
    )
      return;
    const home = this.roomFor(this.config.startRoom);
    this.roomId = home.id;
    this.mapFloor = home.floor;
    this.personId = null;
  }

  stage(room, people, shift, sceneId = room.sceneId || room.id) {
    const key = JSON.stringify([sceneId, people, shift]);
    if (this.sceneKey === key) return;
    this.sceneKey = key;
    this.showRoom(sceneId, people, room, shift);
  }

  update(next) {
    this.state = next;
    this.view = next.endingId ? "ending" : this.doorRoomId ? "door" : "play";
    this.stayInAccessibleRoom();
    this.save();
    this.paint();
    this.status.textContent = [next.notice, ...this.affectionFeedback()]
      .filter(Boolean)
      .join(" ");
    if (next.endingId && !this.endingReported) {
      this.endingReported = true;
      this.complete?.(next);
      this.focus("ending-heading");
    }
  }

  goToRoom(room) {
    if (this.devEditing?.()) {
      this.editAt("room", { roomId: room.id });
      return;
    }
    if (this.view === "play" && room.id === this.roomId && !hasDoor(room)) {
      if (this.mapOpen) {
        this.mapOpen = false;
        this.paint();
        this.focus(
          this.personId || this.observation
            ? "exchange-heading"
            : "room-heading",
        );
      }
      return;
    }
    this.closeInteraction(true);
    this.mapOpen = false;
    if (!hasDoor(room)) {
      const access = roomAccess(this.config, this.state, room.id);
      if (!access.available) {
        this.doorRoomId = null;
        this.update({
          ...this.state,
          notice: access.reason,
          lastInteraction: null,
        });
        return;
      }
      this.enterRoom(room);
      return;
    }
    this.doorRoomId = room.id;
    this.doorTried = false;
    this.mapFloor = room.floor;
    this.mapOpen = true;
    this.view = "door";
    this.save();
    this.paint();
    this.focus("open-door");
  }

  openDoor(room) {
    if (doorStatus(this.config, this.state, room.id).locked) {
      this.doorTried = true;
      this.save();
      this.paint();
      this.status.textContent = this.doorFeedback(room);
      return;
    }
    this.mapOpen = false;
    this.enterRoom(room);
  }

  leaveDoor() {
    this.doorRoomId = null;
    this.doorTried = false;
    this.mapFloor = this.currentRoom.floor;
    this.mapOpen = false;
    this.update(this.state);
    this.focus("room-heading");
  }

  enterRoom(room) {
    const previousRoomId = this.roomId;
    if (this.roomId !== room.id) this.chime([440, 554]);
    this.personId = null;
    this.roomId = room.id;
    this.doorRoomId = null;
    this.doorTried = false;
    this.mapFloor = room.floor;
    const previous = { ...this.state, notice: "", lastInteraction: null };
    const encounter = encounterAt(this.config, previous, room.id);
    const next = encounter
      ? previous
      : observeRoom(this.config, previous, room.id);
    if (encounter || next.observationId) {
      this.observation = {
        encounterId: encounter?.id,
        returnRoomId:
          previousRoomId === room.id ? this.config.startRoom : previousRoomId,
      };
    }
    this.update(next);
    this.focus(this.observation ? "exchange-heading" : "room-heading");
  }

  interactWithPerson(personId) {
    if (
      this.view !== "play" ||
      this.observation ||
      this.personId ||
      !occupants(this.config, this.state)[this.roomId]?.includes(personId)
    )
      return false;
    this.personId = personId;
    const state = { ...this.state, notice: "", lastInteraction: null };
    const dialogue = availableDialogues(
      this.config,
      state,
      personId,
      this.roomId,
    )[0];
    this.update(
      dialogue
        ? startDialogue(this.config, state, dialogue.id, this.roomId)
        : state,
    );
    this.focus("exchange-heading");
    return true;
  }

  closeInteraction(leaveObservation = false) {
    if (leaveObservation && this.observation?.returnRoomId) {
      const room = this.roomFor(this.observation.returnRoomId);
      this.roomId = room.id;
      this.mapFloor = room.floor;
    }
    this.observation = null;
    this.personId = null;
    this.state = closeExchange(this.config, this.state);
  }

  endInteraction() {
    this.closeInteraction(true);
    this.update(this.state);
    this.focus("room-heading");
  }

  wait(wholeDay) {
    this.closeInteraction(true);
    this.doorTried = false;
    this.update((wholeDay ? advanceDay : advance)(this.config, this.state));
  }

  legacyObservation() {
    if (!this.observation?.encounterId) return null;
    return (
      this.config.encounters?.find(
        ({ id }) => id === this.observation.encounterId,
      ) || null
    );
  }

  respond(choice) {
    const encounter = this.legacyObservation();
    const priorRoom = this.observation?.returnRoomId;
    if (encounter) {
      const pending = startEncounter(
        this.config,
        this.state,
        encounter.id,
        this.roomId,
      );
      const next = finishActivity(
        this.config,
        pending,
        encounter.sceneId,
        true,
        choice.id,
      );
      if (next === pending) return;
      this.closeInteraction(encounter.exitWhenDone);
      this.personId = currentExchange(this.config, next)?.personId || null;
      const activity = activeScene(this.config, next);
      if (activity) {
        if (priorRoom) this.activityReturnRoomId = priorRoom;
        this.state = next;
        this.openScene(activity);
        return;
      }
      this.update(next);
    } else {
      const next = chooseResponse(this.config, this.state, choice.id);
      if (next === this.state) return;
      this.closeInteraction(choice.leave && !next.activityId && !next.endingId);
      this.personId = currentExchange(this.config, next)?.personId || null;
      const activity = activeScene(this.config, next);
      if (activity) {
        if (priorRoom) this.activityReturnRoomId = priorRoom;
        this.state = next;
        this.openScene(activity);
        return;
      }
      this.update(next);
    }
    if (!this.state.endingId)
      this.focus(this.personId ? "exchange-heading" : "room-heading");
  }

  doorFeedback(room) {
    return (
      (room.id === "bath" &&
        doorStatus(this.config, this.state, room.id).reason) ||
      "Cửa đang khóa."
    );
  }

  chime(notes) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!this.soundOn || !AudioContext) return;
    try {
      const audio = (this.audioContext ||= new AudioContext());
      audio.resume().catch(() => {});
      notes.forEach((frequency, index) => {
        const start = audio.currentTime + index * 0.095;
        const oscillator = audio.createOscillator();
        const volume = audio.createGain();
        oscillator.frequency.value = frequency;
        volume.gain.setValueAtTime(0.001, start);
        volume.gain.exponentialRampToValueAtTime(0.045, start + 0.025);
        volume.gain.exponentialRampToValueAtTime(0.001, start + 0.21);
        oscillator.connect(volume).connect(audio.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.22);
      });
    } catch {
      // Audio is optional on browsers without a usable output device.
    }
  }

  beginMilestone(milestone) {
    if (this.view !== "play" || !this.personId) return;
    const state = closeExchange(this.config, this.state);
    const next = startActivity(this.config, state, milestone.id, this.roomId);
    if (next.activityId) {
      this.personId = null;
      this.state = next;
      this.openScene(milestone);
    } else {
      this.update(next);
    }
  }

  openScene(activity) {
    this.view = "activity";
    this.save();
    this.paint();
    const room = this.roomFor(activity.roomId, this.currentRoom);
    const peopleIds = occupants(this.config, this.state)[room.id] || [];
    const pendingState = this.state;
    const cancelIfPending = () => {
      if (this.state === pendingState) this.resumeScene({ success: false });
    };
    try {
      Promise.resolve(
        this.launch(activity.sceneId, { roomId: room.id, peopleIds }),
      )
        .then((launched) => {
          if (launched === false) cancelIfPending();
        })
        .catch(cancelIfPending);
    } catch {
      cancelIfPending();
    }
  }

  paint() {
    this.overlay.hidden = this.view === "activity";
    if (this.view === "activity") return;

    const focused = this.surface.contains(document.activeElement)
      ? document.activeElement.dataset.focusKey
      : null;
    const mapScroll = this.surface.querySelector(".summer-side")?.scrollTop;
    let page;
    if (this.view === "play") page = this.playPage();
    else if (this.view === "door") page = this.doorPage();
    else if (this.view === "ending") page = this.endingPage();
    else page = this.titlePage();
    this.overlay.classList.toggle(
      "summer-stage-pick",
      this.view === "play" &&
        (this.devEditing?.() || (!this.observation && !this.personId)),
    );
    this.translate?.(page);
    this.surface.replaceChildren(page);
    const side = this.surface.querySelector(".summer-side");
    if (side && mapScroll != null) side.scrollTop = mapScroll;
    if (focused) this.focus(focused);
  }

  titlePage() {
    this.stage(
      this.roomFor("living"),
      this.residents.map((person) => person.id),
      0,
    );
    const panel = element("section", "summer-cover");
    const card = element("div", "summer-cover-card");
    card.append(textIcon(null, "summer-sun summer-cover-sun"));
    const dates = `${dateLabel(this.config.startDate)} – ${dateLabel(this.config.endDate)}`;
    card.append(
      element("div", "summer-eyebrow", dates),
      element("h1", "summer-cover-title", this.config.title),
      element("p", "summer-cover-description", this.config.intro),
    );
    const actions = element("div", "summer-cover-actions");
    if (this.view === "restart") {
      card.append(
        element(
          "p",
          "summer-confirm",
          "Bắt đầu lại sẽ thay thế tiến độ đã lưu.",
        ),
      );
      actions.append(
        button(
          "Bắt đầu lại",
          () => this.startRun(),
          "summer-button summer-primary",
          "begin",
        ),
        button("Quay lại", () => {
          this.view = "title";
          this.paint();
          this.focus("begin");
        }),
      );
    } else {
      if (this.saved) {
        const label = this.saved.state.endingId
          ? "Xem đoạn kết"
          : `Tiếp tục · ${dateLabel(this.saved.state.date)}`;
        actions.append(
          button(
            label,
            () => this.startRun(this.saved),
            "summer-button summer-primary",
            "begin",
          ),
        );
      }
      actions.append(
        button(
          this.saved ? "Chơi lại" : "Bắt đầu",
          () => {
            if (this.saved) {
              this.view = "restart";
              this.paint();
              this.focus("begin");
            } else {
              this.startRun();
            }
          },
          `summer-button${this.saved ? "" : " summer-primary"}`,
          this.saved ? "restart" : "begin",
        ),
      );
      if (!this.embedded) actions.append(button("Thoát", () => this.exit()));
    }
    card.append(actions);
    panel.append(card);
    return panel;
  }

  playPage() {
    const room = this.currentRoom;
    const present = occupants(this.config, this.state);
    const people = (present[room.id] || [])
      .map((id) => this.residents.find((person) => person.id === id))
      .filter(Boolean);
    const exchange = currentExchange(this.config, this.state);
    const legacy = this.legacyObservation();
    const observation = exchange?.type === "observation" ? exchange : null;
    const preview = legacy?.sceneId || observation?.previewSceneId;
    const stagePeople =
      observation?.previewActors ?? (preview ? [] : people.map(({ id }) => id));
    this.stage(room, stagePeople, this.state.shift, preview);
    if (!exchange && !people.some((person) => person.id === this.personId))
      this.personId = null;
    const person = people.find(({ id }) => id === this.personId);
    const choices = this.interactionChoices(person, exchange, legacy);

    const shell = element(
      "div",
      `summer-shell${this.mapOpen ? " summer-map-open" : ""}`,
    );
    shell.append(this.topBar());
    const layout = element("div", "summer-layout");
    const roomView = element("section", "summer-room-view");
    const location = element("div", "summer-location");
    const heading = element("h2", null, room.name || room.label);
    heading.tabIndex = -1;
    heading.dataset.focusKey = "room-heading";
    location.append(
      element("div", "summer-eyebrow", `Tầng ${room.floor}`),
      heading,
    );
    roomView.append(
      location,
      this.interactionPanel(room, people, person, exchange, legacy, choices),
    );
    layout.append(roomView, this.mapPanel(room, present, choices.length > 0));
    shell.append(layout);
    return shell;
  }

  doorPage() {
    const room = this.roomFor(this.doorRoomId);
    this.stage(
      room,
      [],
      this.state.shift,
      room.doorSceneId || room.sceneId + "#threshold",
    );
    const shell = element(
      "div",
      `summer-shell summer-shell-door${this.mapOpen ? " summer-map-open" : ""}`,
    );
    const layout = element("div", "summer-layout");
    const roomView = element("section", "summer-room-view");
    const location = element("div", "summer-location");
    const heading = element("h2", null, room.name || room.label);
    heading.tabIndex = -1;
    heading.dataset.focusKey = "door-heading";
    location.append(
      element("div", "summer-eyebrow", `Trước cửa · Tầng ${room.floor}`),
      heading,
    );
    const panel = element("div", "summer-play-panel summer-door-panel");
    panel.append(
      element(
        "p",
        "summer-narration",
        this.doorTried ? this.doorFeedback(room) : "Ren dừng trước cánh cửa.",
      ),
    );
    const actions = element("div", "summer-turn-actions");
    actions.append(
      button(
        "Rời đi",
        () => this.leaveDoor(),
        "summer-button summer-quiet",
        "leave-door",
      ),
      button(
        "Mở cửa",
        () => this.openDoor(room),
        "summer-button summer-primary",
        "open-door",
      ),
    );
    panel.append(actions);
    if (this.devEditing?.())
      panel.append(
        button(
          "Sửa chu kỳ và điều kiện cửa",
          () => this.editAt("door", { roomId: room.id }),
          "summer-button live-edit-link",
          "edit-door",
        ),
      );
    roomView.append(location, panel);
    layout.append(
      roomView,
      this.mapPanel(room, occupants(this.config, this.state), false),
    );
    shell.append(this.topBar(), layout);
    return shell;
  }

  topBar() {
    const top = element("div", "summer-top");
    const brand = element("div", "summer-brand");
    brand.append(
      textIcon(null, "summer-sun"),
      element("span", null, this.config.title),
    );
    const clock = element("div", "summer-clock");
    const shift = this.config.shifts[this.state.shift];
    const date = element(
      "time",
      null,
      this.language?.() === "en"
        ? new Intl.DateTimeFormat("en-US", {
            weekday: "long",
            month: "short",
            day: "numeric",
            timeZone: "UTC",
          }).format(new Date(this.state.date + "T00:00:00Z"))
        : dateLabel(this.state.date, longDate),
    );
    date.dateTime = this.state.date;
    const progress = element("div", "summer-periods");
    progress.setAttribute("aria-hidden", "true");
    for (let index = 0; index < this.config.shifts.length; index++) {
      progress.append(
        element("i", index <= this.state.shift ? "summer-period-on" : ""),
      );
    }
    clock.append(
      date,
      element(
        "strong",
        null,
        `${shift.label}${shift.time ? ` · ${shift.time}` : ""}`,
      ),
      progress,
    );
    const tools = element("div", "summer-top-actions");
    const toggle = button(
      this.mapOpen ? "Đóng bản đồ" : "Bản đồ",
      () => {
        this.mapOpen = !this.mapOpen;
        this.paint();
        this.focus(this.mapOpen ? `floor-${this.mapFloor}` : "map-toggle");
      },
      "summer-button summer-map-toggle",
      "map-toggle",
    );
    toggle.setAttribute("aria-controls", "summerMap");
    toggle.setAttribute("aria-expanded", String(this.mapOpen));
    tools.append(toggle);
    if (window.AudioContext || window.webkitAudioContext || this.setSound) {
      const sound = button(
        "♪",
        () => {
          this.soundOn = !this.soundOn;
          if (this.soundPreference) this.soundPreference(this.soundOn);
          else this.setSound?.(this.soundOn);
          this.chime([523, 659]);
          this.paint();
        },
        "summer-button summer-sound",
        "sound",
      );
      sound.setAttribute("aria-label", "Âm thanh");
      sound.setAttribute("aria-pressed", String(this.soundOn));
      tools.append(sound);
    }
    tools.append(
      button(
        "Menu",
        () => {
          this.save();
          if (this.openMenu) {
            this.openMenu();
            return;
          }
          this.view = "title";
          this.paint();
          this.focus("begin");
        },
        "summer-button summer-menu",
        "menu",
      ),
    );
    top.append(brand, clock, tools);
    return top;
  }

  affectionFeedback() {
    const result = this.state.lastInteraction;
    if (!result) return [];
    return [result, ...(result.others || [])].flatMap(({ personId, delta }) => {
      const person = this.residents.find(({ id }) => id === personId);
      if (!person || !Number.isFinite(delta)) return [];
      const score = delta > 0 ? `+${delta}` : String(delta).replace("-", "−");
      return [`${person.name} · ${score} thân thiết`];
    });
  }

  personPortrait(person) {
    const src = this.portraits.get(person.id);
    if (!src) return personDot(person);
    const portrait = element("img", "summer-portrait");
    portrait.src = src;
    portrait.alt = "";
    if (person.color)
      portrait.style.setProperty("--person-color", person.color);
    return portrait;
  }

  interactionChoices(person, exchange, legacy) {
    const responses = legacy
      ? availableEncounterChoices(this.config, this.state, legacy)
      : exchange?.choices || [];
    const options = responses.map((choice) => ({
      key: `response-${choice.id}`,
      label: choice.label,
      choiceId: choice.id,
      run: () => this.respond(choice),
    }));
    if (!person || this.observation) return options;
    if (!exchange) {
      for (const action of actionsFor(this.config, this.state, person.id)) {
        if (!action.available) continue;
        options.push({
          key: `action-${person.id}-${action.id}`,
          label: action.label,
          actionId: action.id,
          prompt: action.prompt,
          run: () => {
            const next = interact(
              this.config,
              this.state,
              person.id,
              action.id,
            );
            if (next === this.state) return;
            this.personId =
              currentExchange(this.config, next)?.personId || null;
            const activity = activeScene(this.config, next);
            if (activity) {
              this.state = next;
              this.openScene(activity);
              return;
            }
            this.chime([523, 659]);
            this.update(next);
            if (!next.endingId) this.focus(`person-${person.id}`);
          },
        });
      }
    }
    const milestoneState = exchange
      ? closeExchange(this.config, this.state)
      : this.state;
    for (const milestone of availableMilestones(
      this.config,
      milestoneState,
      this.roomId,
    )) {
      const participants =
        milestone.requires?.present ||
        Object.keys(milestone.requires?.affection || {});
      if (
        milestone.available &&
        (!participants.length || participants.includes(person.id))
      ) {
        options.push({
          key: `quick-${milestone.id}`,
          label: milestone.title,
          run: () => this.beginMilestone(milestone),
        });
      }
    }
    return options;
  }

  interactionPanel(room, people, person, exchange, legacy, choices) {
    const panel = element("div", "summer-play-panel");
    if (person || exchange || legacy) {
      const speakerId = legacy?.speaker || exchange?.personId || person?.id;
      const speaker = this.config.people.find(({ id }) => id === speakerId);
      const heading = element(
        "h3",
        "summer-exchange-heading",
        speaker?.name || "Quan sát",
      );
      heading.tabIndex = -1;
      heading.dataset.focusKey = "exchange-heading";
      if (speaker) heading.prepend(this.personPortrait(speaker));
      panel.append(heading);
      if (legacy?.description)
        panel.append(
          element("p", "summer-exchange-context", legacy.description),
        );
      if (this.state.notice)
        panel.append(
          element("p", "summer-exchange-context", this.state.notice),
        );
      for (const feedback of this.affectionFeedback()) {
        panel.append(element("p", "summer-affection-feedback", feedback));
      }
      const prompt =
        legacy?.dialogue ||
        exchange?.prompt ||
        choices.find(({ prompt }) => prompt)?.prompt ||
        (choices.length
          ? "Ren có thể nói gì?"
          : "Ren đã trò chuyện trong buổi này.");
      panel.append(element("p", "summer-narration", prompt));
      const actions = element("div", "summer-action-list");
      const dev = this.devEditing?.();
      const edit = (choice = {}) => {
        const type = legacy ? "encounter" : exchange?.type || "routine";
        this.editAt(type, {
          roomId: room.id,
          personId: speakerId,
          actionId:
            choice.actionId || choices.find((v) => v.actionId)?.actionId,
          observationId: observationId(),
          dialogueId: exchange?.type === "dialogue" ? exchange.id : undefined,
          encounterId: legacy?.id,
          choiceId: choice.choiceId,
        });
      };
      function observationId() {
        return exchange?.type === "observation" ? exchange.id : undefined;
      }
      if (dev)
        panel.append(
          button(
            "Sửa hội thoại và scene",
            () => edit(),
            "summer-button live-edit-link",
            "edit-dialogue",
          ),
        );
      for (const choice of choices)
        actions.append(
          button(
            choice.label,
            dev && (choice.actionId || choice.choiceId)
              ? () => edit(choice)
              : choice.run,
            "summer-action",
            choice.key,
          ),
        );
      if (choices.length) panel.append(actions);
      if (
        !choices.length ||
        (!legacy?.exitWhenDone && !exchange?.choices.some(({ leave }) => leave))
      ) {
        const back = element("div", "summer-turn-actions");
        back.append(
          button(
            this.observation ? "Rời đi" : "Kết thúc trò chuyện",
            () => this.endInteraction(),
            "summer-button summer-quiet",
            "close-exchange",
          ),
        );
        panel.append(back);
      }
      return panel;
    }

    panel.append(
      element("p", "summer-narration", this.state.notice || room.description),
    );
    for (const feedback of this.affectionFeedback()) {
      panel.append(element("p", "summer-affection-feedback", feedback));
    }
    if (people.length) {
      const peopleButtons = element("div", "summer-person-tabs");
      peopleButtons.setAttribute("role", "group");
      peopleButtons.setAttribute("aria-label", "Người trong phòng");
      for (const resident of people) {
        const talk = button(
          `Nói chuyện với ${resident.name}`,
          () => this.interactWithPerson(resident.id),
          "summer-person-tab",
          `person-${resident.id}`,
        );
        talk.prepend(this.personPortrait(resident));
        peopleButtons.append(talk);
      }
      panel.append(peopleButtons);
    }
    return panel;
  }

  timeControls() {
    const time = element("div", "summer-turn-actions");
    const nextShift = this.config.shifts[this.state.shift + 1];
    const tomorrow = this.state.date < this.config.endDate;
    if (nextShift && tomorrow) {
      time.append(
        button(
          "Ngày mai",
          () => this.wait(true),
          "summer-button summer-quiet",
          "next-day",
        ),
      );
    }
    const label = nextShift
      ? `Sang ${nextShift.label.toLocaleLowerCase("vi")}`
      : tomorrow
        ? "Sang ngày mai"
        : "Kết thúc ngày";
    const next = button(
      label,
      () => this.wait(false),
      "summer-button summer-primary",
      "next-shift",
    );
    next.append(textIcon("→"));
    time.append(next);
    return time;
  }

  mapPanel(current, present, choosing) {
    const side = element("aside", "summer-side");
    side.id = "summerMap";
    side.setAttribute("aria-label", "Bản đồ nhà");
    const map = element("section", "summer-map-card");
    const mapHead = element("div", "summer-side-head");
    mapHead.append(element("h2", null, "Bản đồ nhà"));
    const floors = element("div", "summer-floors");
    floors.setAttribute("role", "group");
    floors.setAttribute("aria-label", "Chọn tầng");
    for (const floor of this.floors) {
      const tab = button(
        `Tầng ${floor}`,
        () => {
          this.mapFloor = floor;
          this.paint();
        },
        "summer-floor",
        `floor-${floor}`,
      );
      tab.setAttribute("aria-pressed", String(this.mapFloor === floor));
      floors.append(tab);
    }
    mapHead.append(floors);
    map.append(mapHead);
    const plan = element("div", "summer-plan");
    plan.setAttribute("role", "group");
    plan.setAttribute("aria-label", `Sơ đồ tầng ${this.mapFloor}`);
    for (const room of this.config.rooms.filter(
      ({ floor }) => floor === this.mapFloor,
    )) {
      const cell = button(
        room.label || room.name,
        () => this.goToRoom(room),
        "summer-room",
        `room-${room.id}`,
      );
      cell.style.left = `${room.x}%`;
      cell.style.top = `${room.y}%`;
      cell.style.width = `${room.w}%`;
      cell.style.height = `${room.h}%`;
      if (current.id === room.id) {
        cell.setAttribute("aria-current", "location");
        cell.append(textIcon("◆", "summer-pin"));
      }
      const housed = (present[room.id] || [])
        .map((id) => this.residents.find((person) => person.id === id))
        .filter(Boolean);
      if (housed.length) {
        cell.setAttribute(
          "aria-label",
          `${room.label || room.name} · ${housed.map(({ name }) => name).join(", ")}`,
        );
        const markers = element("span", "summer-map-residents");
        for (const person of housed)
          markers.append(element("span", "summer-map-resident", person.name));
        cell.append(markers);
      }
      plan.append(cell);
    }
    map.append(plan);
    const home = new Set(Object.values(present).flat());
    const away = this.residents.filter(({ id }) => !home.has(id));
    if (away.length) {
      map.append(
        element(
          "p",
          "summer-map-away",
          `Vắng nhà · ${away.map(({ name }) => name).join(", ")}`,
        ),
      );
    }
    side.append(map);
    if (!choosing) side.append(this.relationshipsPanel());
    const footer = element("div", "summer-map-footer");
    footer.append(this.timeControls());
    side.append(footer);
    return side;
  }

  relationshipsPanel() {
    const section = element("section", "summer-relationships");
    section.append(element("h2", null, "Thân thiết"));
    for (const person of this.residents) {
      const value = this.state.affection[person.id] || 0;
      const row = element("div", "summer-affection");
      const name = element("span", "summer-affection-name", person.name);
      name.prepend(this.personPortrait(person));
      const meter = element("progress");
      meter.max = this.config.affectionMax;
      meter.value = value;
      if (person.color) meter.style.setProperty("--person-color", person.color);
      meter.setAttribute("aria-label", `Thân thiết với ${person.name}`);
      row.append(
        name,
        meter,
        element("span", "summer-affection-score", `${value}/${meter.max}`),
      );
      section.append(row);
    }
    return section;
  }

  endingPage() {
    const ending = this.config.endings.find(
      ({ id }) => id === this.state.endingId,
    );
    const room = this.roomFor(
      ending?.roomId || (ending?.id === "together" ? "dining" : "living"),
      this.currentRoom,
    );
    this.stage(room, [], this.config.shifts.length - 1, ending?.sceneId);
    const panel = element("section", "summer-cover summer-ending");
    const card = element("div", "summer-cover-card");
    const heading = element(
      "h1",
      "summer-cover-title",
      ending?.title || "Mùa hè khép lại",
    );
    heading.dataset.focusKey = "ending-heading";
    heading.tabIndex = -1;
    card.append(
      textIcon(null, "summer-sun summer-cover-sun"),
      element("div", "summer-eyebrow", "Đoạn kết"),
      heading,
      element(
        "p",
        "summer-cover-description",
        ending?.text || this.state.notice,
      ),
    );
    const feedback = this.affectionFeedback();
    if (ending?.text && feedback.length && this.state.notice) {
      card.append(element("p", "summer-ending-feedback", this.state.notice));
    }
    for (const item of feedback)
      card.append(element("p", "summer-affection-feedback", item));
    const actions = element("div", "summer-cover-actions");
    actions.append(
      button(
        "Chơi lại",
        () => {
          if (this.openMenu) {
            this.openMenu();
            return;
          }
          this.view = "restart";
          this.paint();
          this.focus("begin");
        },
        "summer-button summer-primary",
        "restart",
      ),
      button("Về màn đầu", () => {
        if (this.openMenu) {
          this.openMenu();
          return;
        }
        this.view = "title";
        this.paint();
        this.focus("begin");
      }),
    );
    if (!this.embedded) actions.append(button("Thoát", () => this.exit()));
    card.append(actions);
    panel.append(card);
    return panel;
  }
}
