const locales = ["en", "vi"];

const words = {
  en: {
    menu: "Game Menu",
    newGame: "New Game",
    loadGame: "Load Game",
    settings: "Settings",
    policy: "Policy",
    resume: "Resume Game",
    back: "Back",
    leave: "Exit Preview",
    language: "Language",
    sound: "Sound",
    soundHint: "Music and sound effects",
    editSettings: "Edit Release Settings",
    editPolicy: "Edit Policy",
    resetTitle: "Start a new game?",
    resetPrompt: "Starting over will replace your saved progress.",
    resetAccept: "Start Over",
    cancel: "Cancel",
    eligibility: "Before You Play",
    eligibilityPrompt: "Do you meet the conditions to play this game?",
    yes: "Yes",
    no: "No",
    noSave: "There is no saved game on this device.",
    failure: "The game could not open. Please try again.",
    loading: "Opening game…",
    defaultPolicy: "Game progress and settings are stored in this browser on this device. You can clear them in your browser settings.",
    untitled: "Untitled Game",
  },
  vi: {
    menu: "Menu trò chơi",
    newGame: "Chơi mới",
    loadGame: "Tải tiến độ",
    settings: "Cài đặt",
    policy: "Chính sách",
    resume: "Chơi tiếp",
    back: "Quay lại",
    leave: "Thoát xem trước",
    language: "Ngôn ngữ",
    sound: "Âm thanh",
    soundHint: "Nhạc và hiệu ứng âm thanh",
    editSettings: "Chỉnh cài đặt bản xuất",
    editPolicy: "Chỉnh chính sách",
    resetTitle: "Bắt đầu lượt chơi mới?",
    resetPrompt: "Chơi lại sẽ thay thế tiến độ đã lưu.",
    resetAccept: "Bắt đầu lại",
    cancel: "Hủy",
    eligibility: "Trước khi chơi",
    eligibilityPrompt: "Bạn có đáp ứng điều kiện để chơi trò này không?",
    yes: "Có",
    no: "Không",
    noSave: "Thiết bị này chưa có tiến độ đã lưu.",
    failure: "Chưa mở được trò chơi. Hãy thử lại.",
    loading: "Đang mở trò chơi…",
    defaultPolicy: "Trình duyệt trên thiết bị này lưu tiến độ và cài đặt trò chơi. Bạn có thể xóa dữ liệu đó trong phần cài đặt trình duyệt.",
    untitled: "Trò chơi chưa đặt tên",
  },
};

const languageName = { en: "English", vi: "Tiếng Việt" };
const normalizeLanguage = (value) => String(value).toLowerCase().split(/[-_]/)[0] === "vi" ? "vi" : "en";
const coverTypes = "image/png,image/jpeg,image/webp,image/avif,image/gif";
const validCover = (value) => typeof value === "string" && /^data:image\/(?:png|jpeg|webp|avif|gif);base64,[\w+/=]+$/i.test(value);

function translated(value, fallback) {
  return Object.fromEntries(locales.map((locale) => {
    const text = typeof value === "string" ? value : value?.[locale];
    return [locale, typeof text === "string" && text.trim() ? text : words[locale][fallback]];
  }));
}

export function readGameShell(project) {
  const raw = project?.gameShell || {};
  const gate = raw.eligibility || {};
  return {
    language: normalizeLanguage(raw.language),
    allowVietnamese: raw.allowVietnamese !== false,
    cover: validCover(raw.cover) ? raw.cover : "",
    policy: translated(raw.policy, "defaultPolicy"),
    eligibility: {
      enabled: gate.enabled === true,
      prompt: translated(gate.prompt, "eligibilityPrompt"),
      accept: translated(gate.accept, "yes"),
      decline: translated(gate.decline, "no"),
    },
  };
}

function node(tag, className, text) {
  const value = document.createElement(tag);
  if (className) value.className = className;
  if (text != null) value.textContent = text;
  return value;
}

function action(label, run, key, color = "") {
  const button = node("button", `game-shell-button${color ? ` game-shell-${color}` : ""}`, label);
  button.type = "button";
  if (key) button.dataset.shellAction = key;
  button.addEventListener("click", run);
  return button;
}

function languageSelect(value, available) {
  const select = node("select");
  for (const locale of available) {
    const option = node("option", "", languageName[locale]);
    option.value = locale;
    option.lang = locale;
    select.append(option);
  }
  select.value = value;
  return select;
}

export class GameShell {
  constructor({ project, mode, title, description, mount, start, load, hasSave, settings, dev, author, onClose, exit }) {
    Object.assign(this, { project, mode, title, description, mount, start, load, hasSave, settings, dev, author, onClose, exit });
    this.preference = { language: "en", sound: false };
  }

  get isOpen() {
    return Boolean(this.dialog?.open);
  }

  get language() {
    return this.preference.language;
  }

  get preferences() {
    return { ...this.preference };
  }

  get text() {
    return words[this.language];
  }

  get config() {
    return readGameShell(this.project());
  }

  get availableLanguages() {
    return this.dev?.() || this.config.allowVietnamese ? locales : ["en"];
  }

  open({ inGame = false } = {}) {
    if (this.isOpen) return;
    const project = this.project();
    const scope = this.dev?.() ? "preview" : "release";
    const key = `canh-game-settings:v1:${scope}:${project?.projectId || project?.name || "default"}`;
    if (key !== this.key) {
      this.key = key;
      this.preference = this.restorePreferences();
    }
    this.inGame = inGame;
    this.panel = "home";
    this.message = "";
    this.pending = false;
    this.returnFocus = document.activeElement;
    if (!this.dialog) this.createDialog();
    this.refresh(false);
    this.settings?.(this.preferences);
    this.render();
    this.dialog.showModal();
    this.focus(inGame ? "resume" : "new");
  }

  createDialog() {
    const dialog = node("dialog", "game-shell");
    dialog.setAttribute("aria-labelledby", "game-shell-heading");
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      if (this.pending) return;
      if (this.panel !== "home") this.go("home");
      else if (this.inGame) this.close();
    });
    (this.mount || document.body).append(dialog);
    this.dialog = dialog;
  }

  restorePreferences() {
    let saved = null;
    try {
      saved = JSON.parse(window.localStorage.getItem(this.key));
    } catch {
      // Session settings still work when the browser blocks storage.
    }
    const language = normalizeLanguage(saved?.language || this.config.language);
    return {
      language: this.availableLanguages.includes(language) ? language : "en",
      sound: saved?.sound === true,
    };
  }

  close() {
    if (!this.isOpen) return;
    const inGame = this.inGame;
    this.dialog.close();
    if (this.returnFocus?.isConnected) this.returnFocus.focus({ preventScroll: true });
    this.returnFocus = null;
    this.onClose?.({ inGame });
  }

  refresh(apply = true) {
    if (!this.availableLanguages.includes(this.language)) {
      this.preference = { ...this.preference, language: "en" };
      if (apply) this.settings?.(this.preferences);
    }
    if (this.isOpen) this.render();
  }

  setPreference(changes) {
    this.preference = { ...this.preference, ...changes };
    try {
      window.localStorage.setItem(this.key, JSON.stringify(this.preference));
    } catch {
      // Preferences remain available for the current session.
    }
    this.settings?.(this.preferences);
    this.render();
  }

  focus(key) {
    const target = [...this.dialog.querySelectorAll("[data-shell-action]")].find((control) => control.dataset.shellAction === key);
    if (target && !target.disabled) target.focus({ preventScroll: true });
  }

  go(panel, focus) {
    this.panel = panel;
    this.message = "";
    this.render();
    this.focus(focus || (panel === "home" ? this.inGame ? "resume" : "new" : "heading"));
  }

  request(kind) {
    if (this.pending) return;
    if (kind === "new" && this.hasSave?.()) {
      this.go("reset", "cancel");
      return;
    }
    this.confirmEligibility(kind);
  }

  confirmEligibility(kind) {
    this.requested = kind;
    if (this.config.eligibility.enabled) this.go("eligibility", "decline");
    else this.run(kind);
  }

  async run(kind) {
    if (this.pending) return;
    this.pending = true;
    this.message = "loading";
    this.render();
    this.focus("status");
    try {
      const result = await (kind === "load" ? this.load?.(this.preferences) : this.start?.(this.preferences));
      if (result === false) {
        this.panel = "home";
        this.message = kind === "load" ? "noSave" : "failure";
      } else {
        this.close();
      }
    } catch {
      this.panel = "home";
      this.message = "failure";
    } finally {
      this.pending = false;
      if (this.isOpen) {
        this.render();
        this.focus(kind === "load" && this.hasSave?.() ? "load" : "new");
      }
    }
  }

  render() {
    const focused = this.dialog.contains(document.activeElement) ? document.activeElement.dataset.shellAction : null;
    this.dialog.lang = this.language;
    this.dialog.classList.toggle("game-shell-pause", this.inGame);
    this.dialog.setAttribute("aria-busy", String(this.pending));
    const frame = node("div", `game-shell-frame${this.panel === "home" ? " game-shell-home" : ""}`);
    const cover = this.panel === "home" && !this.inGame ? this.config.cover : "";
    if (cover) {
      frame.classList.add("game-shell-cover");
      frame.style.setProperty("--shell-cover-image", `url("${cover}")`);
    }
    const card = node("section", "game-shell-card");
    frame.append(card);
    const heading = node("h1", "game-shell-heading", this.heading());
    heading.id = "game-shell-heading";
    heading.dataset.shellAction = "heading";
    heading.tabIndex = -1;
    if (this.panel === "home") card.append(node("span", "game-shell-signet"));
    card.append(heading);
    if (this.pending) {
      const status = node("p", "game-shell-message", this.text.loading);
      status.setAttribute("role", "status");
      status.dataset.shellAction = "status";
      status.tabIndex = -1;
      card.append(status);
    } else {
      if (this.panel === "home") this.renderHome(card);
      if (this.panel === "settings") this.renderSettings(card);
      if (this.panel === "policy") this.renderPolicy(card);
      if (this.panel === "eligibility" || this.panel === "reset") this.renderConfirmation(card);
      if (this.message) {
        const status = node("p", "game-shell-message", this.text[this.message]);
        status.setAttribute("role", "status");
        card.append(status);
      }
    }
    this.dialog.replaceChildren(frame);
    if (focused && this.isOpen) this.focus(focused);
  }

  heading() {
    if (this.panel === "reset") return this.text.resetTitle;
    if (this.panel !== "home") return this.text[this.panel];
    const project = this.project();
    const storyTitle = (this.mode?.() || "story") === "story" ? project?.summer?.title : null;
    return this.title?.(this.language) || storyTitle || project?.name || this.text.untitled;
  }

  renderHome(card) {
    const premise = !this.inGame && this.description?.(this.language);
    if (premise) card.append(node("p", "game-shell-description", premise));
    const menu = node("nav", "game-shell-menu");
    menu.setAttribute("aria-label", this.text.menu);
    if (this.inGame) menu.append(action(this.text.resume, () => this.close(), "resume", "primary"));
    menu.append(action(this.text.newGame, () => this.request("new"), "new", this.inGame ? "" : "primary"));
    const load = action(this.text.loadGame, () => this.request("load"), "load");
    load.disabled = !this.hasSave?.();
    if (load.disabled) load.title = this.text.noSave;
    menu.append(load);
    const secondary = node("div", "game-shell-secondary");
    secondary.append(
      action(this.text.settings, () => this.go("settings"), "settings"),
      action(this.text.policy, () => this.go("policy"), "policy"),
    );
    if (this.exit) secondary.append(action(this.text.leave, () => {
      this.close();
      this.exit();
    }, "exit", "quiet"));
    card.append(menu, secondary);
  }

  renderSettings(card) {
    const choices = node("div", "game-shell-settings");
    if (this.availableLanguages.length > 1) {
      const row = node("label", "game-shell-setting");
      const select = languageSelect(this.language, this.availableLanguages);
      select.dataset.shellAction = "language";
      select.addEventListener("change", () => this.setPreference({ language: select.value }));
      row.append(node("strong", "", this.text.language), select);
      choices.append(row);
    }
    const sound = node("label", "game-shell-setting");
    const copy = node("span");
    copy.append(node("strong", "", this.text.sound), node("small", "", this.text.soundHint));
    const toggle = node("input");
    toggle.type = "checkbox";
    toggle.checked = this.preference.sound;
    toggle.dataset.shellAction = "sound";
    toggle.addEventListener("change", () => this.setPreference({ sound: toggle.checked }));
    sound.append(copy, toggle);
    choices.append(sound);
    card.append(choices, this.submenuActions("settings"));
  }

  renderPolicy(card) {
    card.append(node("div", "game-shell-policy", this.config.policy[this.language]), this.submenuActions("policy"));
  }

  submenuActions(panel) {
    const footer = node("div", "game-shell-actions");
    footer.append(action(this.text.back, () => this.go("home", panel), "back", "quiet"));
    if (this.dev?.() && this.author) {
      const label = panel === "policy" ? this.text.editPolicy : this.text.editSettings;
      footer.append(action(label, () => this.author(panel), "edit"));
    }
    return footer;
  }

  renderConfirmation(card) {
    const gate = this.config.eligibility;
    const reset = this.panel === "reset";
    const prompt = reset ? this.text.resetPrompt : gate.prompt[this.language];
    card.append(node("p", "game-shell-prompt", prompt));
    const controls = node("div", "game-shell-actions");
    controls.append(
      action(reset ? this.text.cancel : gate.decline[this.language], () => this.go("home"), reset ? "cancel" : "decline"),
      action(reset ? this.text.resetAccept : gate.accept[this.language], () => {
        if (reset) this.confirmEligibility("new");
        else this.run(this.requested);
      }, "accept", "primary"),
    );
    card.append(controls);
  }
}

function editorField(label, input) {
  const field = node("label", "game-shell-editor-field");
  field.append(node("span", "", label), input);
  return field;
}

function bilingualControls(host, label, values, multiline) {
  const pair = node("div", "game-shell-editor-pair");
  const fields = {};
  for (const locale of locales) {
    const input = node(multiline ? "textarea" : "input");
    input.lang = locale;
    input.value = values[locale];
    if (multiline) input.rows = 4;
    else input.type = "text";
    fields[locale] = input;
    pair.append(editorField(`${label} · ${languageName[locale]}`, input));
  }
  host.append(pair);
  return () => Object.fromEntries(locales.map((locale) => [locale, fields[locale].value.trim()]));
}

function coverControl(host, initial, error) {
  let cover = initial;
  let version = 0;
  let request = Promise.resolve();
  const preview = node("img", "game-shell-editor-cover");
  preview.alt = "Ảnh bìa hiện tại";
  const input = node("input");
  input.type = "file";
  input.accept = coverTypes;
  const remove = action("Gỡ ảnh bìa", () => {
    version++;
    cover = "";
    input.value = "";
    paint();
  });
  const paint = () => {
    preview.hidden = !cover;
    if (cover) preview.src = cover;
    else preview.removeAttribute("src");
    remove.disabled = !cover;
  };
  input.addEventListener("change", () => {
    const file = input.files[0];
    if (!file) return;
    const current = ++version;
    request = new Promise((resolve) => {
      const reader = new FileReader();
      reader.addEventListener("load", () => {
        if (current === version) {
          if (validCover(reader.result)) cover = reader.result;
          else error?.(Error("Ảnh bìa cần ở định dạng PNG, JPEG, WebP, AVIF hoặc GIF."));
          paint();
        }
        resolve();
      });
      reader.addEventListener("error", () => {
        if (current === version) error?.(Error("Không đọc được ảnh bìa."));
        resolve();
      });
      reader.readAsDataURL(file);
    });
  });
  const controls = node("div", "game-shell-editor-cover-actions");
  controls.append(editorField("Ảnh bìa", input), remove);
  host.append(preview, controls);
  paint();
  return async () => {
    await request;
    return cover;
  };
}

export function editGameShell(project, { modal, save, error, scope, onChange }) {
  const config = readGameShell(project);
  modal("Cấu hình màn hình trò chơi", '<div data-game-shell-editor class="game-shell-editor"></div>');
  const host = document.querySelector("[data-game-shell-editor]");
  if (!host) return;

  const release = node("section", "game-shell-editor-section");
  const language = languageSelect(config.language, locales);
  const allow = node("input");
  allow.type = "checkbox";
  allow.checked = config.allowVietnamese;
  const syncLanguage = () => {
    const vietnamese = language.querySelector('[value="vi"]');
    vietnamese.disabled = !allow.checked;
    if (!allow.checked && language.value === "vi") language.value = "en";
  };
  allow.addEventListener("change", syncLanguage);
  syncLanguage();
  release.append(
    node("h3", "", "Ngôn ngữ bản xuất"),
    editorField("Ngôn ngữ mặc định", language),
    editorField("Cho phép người chơi chọn tiếng Việt", allow),
  );
  const cover = node("section", "game-shell-editor-section");
  cover.append(node("h3", "", "Màn hình mở đầu"));
  const readCover = coverControl(cover, config.cover, error);

  const policy = node("section", "game-shell-editor-section");
  policy.append(node("h3", "", "Chính sách"));
  const readPolicy = bilingualControls(policy, "Nội dung", config.policy, true);

  const gate = node("section", "game-shell-editor-section");
  const enabled = node("input");
  enabled.type = "checkbox";
  enabled.checked = config.eligibility.enabled;
  gate.append(node("h3", "", "Xác nhận trước khi chơi"), editorField("Hiện hộp xác nhận", enabled));
  const gateFields = node("div", "game-shell-editor-section");
  const readPrompt = bilingualControls(gateFields, "Câu hỏi", config.eligibility.prompt, true);
  const readAccept = bilingualControls(gateFields, "Nút xác nhận", config.eligibility.accept, false);
  const readDecline = bilingualControls(gateFields, "Nút từ chối", config.eligibility.decline, false);
  gateFields.hidden = !enabled.checked;
  enabled.addEventListener("change", () => { gateFields.hidden = !enabled.checked; });
  gate.append(gateFields);

  const saveButton = action("Lưu cấu hình", async () => {
    saveButton.disabled = true;
    try {
      project.gameShell = {
        language: language.value,
        allowVietnamese: allow.checked,
        cover: await readCover(),
        policy: readPolicy(),
        eligibility: { enabled: enabled.checked, prompt: readPrompt(), accept: readAccept(), decline: readDecline() },
      };
      await save?.();
      host.closest("dialog")?.close();
      onChange?.();
    } catch (cause) {
      error?.(cause);
      saveButton.disabled = false;
    }
  }, "", "primary");
  host.append(release, cover, policy, gate, saveButton);
  if (scope === "policy") policy.querySelector("textarea").focus();
  if (scope === "settings") language.focus();
}
