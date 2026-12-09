import {
  matchesSummerRoom,
  matchesSummerTiming,
  shareSummerRooms,
  summerRoomIds,
  validateSummerConfig,
} from "./summer-rules.js";
import {
  parseSceneResult,
  sceneOutcomes,
  sceneResultValue,
  setSceneResult,
} from "./scene-routes.js";
const $ = (id) => document.getElementById(id);
const make = (tag, text, parent) => {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  parent?.append(el);
  return el;
};
function field(parent, name, type, value, changed) {
  const label = make("label", name, parent);
  label.className = "vnField";
  const input = make(
    type === "select" ? "select" : type === "textarea" ? "textarea" : "input",
    null,
    label,
  );
  if (input.tagName === "INPUT") input.type = type;
  input.setAttribute("aria-label", name);
  if (Array.isArray(value)) {
    for (const [key, text, chosen] of value) {
      const op = make("option", text, input);
      op.value = key;
      op.selected = !!chosen;
    }
  } else input.value = value;
  input.onchange = () =>
    changed(input.type === "number" ? input.valueAsNumber : input.value, input);
  return input;
}
function action(parent, text, fn, primary = false) {
  const b = make("button", text, parent);
  b.type = "button";
  b.className = primary ? "accent" : "outline";
  b.onclick = fn;
  return b;
}

function select(parent, label, entries, value, changed, emptyLabel) {
  const options = entries.map(([key, name]) => [key, name, key === value]);
  if (emptyLabel)
    options.unshift(["", emptyLabel, value == null || value === ""]);
  return field(parent, label, "select", options, changed);
}
function number(parent, label, value, changed, max, min = 0, optional = false) {
  const input = field(parent, label, "number", value ?? "", (n, el) =>
    changed(optional && el.value === "" ? undefined : n),
  );
  input.min = min;
  input.max = max;
  return input;
}
function checkbox(parent, label, value, changed) {
  const row = make("label", null, make("p", null, parent));
  const input = make("input", null, row);
  input.type = "checkbox";
  input.checked = !!value;
  row.append(" " + label);
  input.onchange = () => changed(input.checked);
  return input;
}
function slot(parent, label, open = false) {
  const section = make("details", null, parent);
  section.className = "scheduleSlot";
  section.open = open;
  make("summary", label, section);
  return section;
}
function setOptional(record, key, value) {
  if (value === undefined || value === "") delete record[key];
  else record[key] = value;
}
function setMember(record, key, member, enabled) {
  const members = (record[key] ?? []).filter((id) => id !== member);
  if (enabled) members.push(member);
  setOptional(record, key, members.length ? members : undefined);
}
function setNumber(record, key, id, value) {
  if (value !== undefined) record[key] = { ...record[key], [id]: value };
  else if (record[key]) delete record[key][id];
}
export {
  make,
  field,
  action,
  select,
  number,
  checkbox,
  slot,
  setOptional,
  setMember,
  setNumber,
};

export function multiPick(parent, title, entries, initial, changed, allLabel) {
  const group = make("fieldset", null, parent);
  group.className = "summerMulti";
  make("legend", title, group);
  const all = checkbox(group, allLabel || "Chọn tất cả", false, (checked) => {
    update(checked ? entries.map(([value]) => value) : []);
    changed(values());
  });
  const list = make("div", null, group);
  list.className = "summerMultiOptions";
  const inputs = entries.map(([value, label]) => [
    value,
    checkbox(list, label, false, () => {
      sync();
      changed(values());
    }),
  ]);
  function values() {
    return inputs.filter(([, input]) => input.checked).map(([value]) => value);
  }
  function sync() {
    const count = values().length;
    all.checked = count === entries.length;
    all.indeterminate = count > 0 && count < entries.length;
  }
  function update(selected) {
    for (const [value, input] of inputs)
      input.checked = selected.includes(value);
    sync();
  }
  update(initial);
  return { values, update };
}

export function timingSelection(row, key, entries) {
  return (
    row[key + "s"] ??
    (row[key] === undefined ? entries.map(([v]) => v) : [row[key]])
  );
}

export function writeTiming(row, key, values, total) {
  delete row[key];
  delete row[key + "s"];
  if (values.length === total) return;
  if (values.length === 1) row[key] = values[0];
  else row[key + "s"] = values;
}

export function sceneResultFields(parent, choice, scenes, dialogues) {
  const root = make("div", null, parent);
  function draw() {
    root.replaceChildren();
    if (!choice.sceneId) {
      delete choice.sceneResult;
      return;
    }
    const section = slot(
      root,
      "Sau khi Game scene kết thúc",
      !!choice.sceneResult,
    );
    for (const outcome of sceneOutcomes) {
      const success = outcome === "success";
      const current = choice.sceneResult?.[outcome];
      if (current?.kind === "scene" && current.id === choice.sceneId)
        setSceneResult(choice, outcome, undefined);
      select(
        section,
        success ? "Khi thắng" : "Khi thua",
        [
          ["", success ? "Theo mặc định của lựa chọn" : "Theo luật Game scene"],
          ["return", "Quay lại bước hội thoại này"],
          ...dialogues.map(([id, name]) => [
            "dialogue:" + id,
            "Hội thoại · " + name,
          ]),
          ...scenes
            .filter(([id]) => id !== choice.sceneId)
            .map(([id, name]) => ["scene:" + id, "Game scene · " + name]),
        ],
        sceneResultValue(choice.sceneResult?.[outcome]),
        (v) => setSceneResult(choice, outcome, parseSceneResult(v)),
      );
    }
  }
  draw();
  return draw;
}

export function summerDialogueLinks(config) {
  const sources = [
    ...config.actions,
    ...(config.dialogues ?? []),
    ...(config.observations ?? []),
    ...(config.encounters ?? []),
  ];
  const links = [];
  for (const source of sources)
    for (const choice of source.choices ?? [source]) {
      if (choice.nextDialogueId)
        links.push({ source, choice, id: choice.nextDialogueId });
      for (const outcome of sceneOutcomes) {
        const route = choice.sceneResult?.[outcome];
        if (route?.kind === "dialogue")
          links.push({ source, choice, id: route.id, outcome });
      }
    }
  return links;
}

export function removeSummerDialogueLink({ choice, outcome }) {
  if (outcome) setSceneResult(choice, outcome, undefined);
  else delete choice.nextDialogueId;
}
export function editSummerCalendar(project, { modal, save }) {
  const draft = structuredClone(project.summer);
  const cast = draft.people.filter((p) => p.id !== draft.playerId);
  const people = draft.people.map(({ id, name }) => [id, name]);
  const residents = cast.map(({ id, name }) => [id, name]);
  const rooms = draft.rooms.map((r) => [
    r.id,
    "Tầng " + r.floor + " · " + r.name,
  ]);
  const weekdays = draft.weekdays.map((name, index) => [index, name]);
  const shifts = draft.shifts.map((period, index) => [
    index,
    period.label + " · " + period.time,
  ]);
  const encounters = draft.encounters ?? [];
  const dialogues = {
    items: draft.dialogues ?? [],
    personId: cast[0].id,
  };
  const observations = {
    items: draft.observations ?? [],
    selected: draft.observations?.[0]?.id,
  };
  dialogues.selected = dialogues.items.find(
    (row) => row.personId === dialogues.personId,
  )?.id;
  let day = 0;
  let who = cast[0].id;
  let roomId = draft.rooms[0].id;
  let encounter = encounters[0];
  let activity = draft.milestones[0];
  let openDialogue = false;
  let openChoice;
  modal(
    "Lịch sinh hoạt",
    '<div class="tabs" id="scheduleTabs" role="group" aria-label="Nội dung lịch"></div><div id="scheduleEdit"></div><p id="scheduleError" role="alert" hidden></p><div class="dialogActions"><button id="calendarCancel" type="button" class="outline">Hủy</button><button id="calendarApply" type="button" class="accent">Lưu lịch và điều kiện</button></div>',
  );
  const root = $("scheduleEdit");
  root.addEventListener("input", () => {
    $("scheduleError").hidden = true;
  });
  const dialogueTab = ["Hội thoại", () => drawScripts("dialogues")];
  const tabs = [
    ["Nhân vật", drawRoutines],
    ["Cửa phòng", drawDoors],
    dialogueTab,
    ["Quan sát", () => drawScripts("observations")],
    ["Cuộc gặp", drawEncounters],
    ["Hoạt động", drawActivities],
  ];
  let active = 0;
  const buttons = tabs.map(([label], i) => {
    const button = make("button", label, $("scheduleTabs"));
    button.type = "button";
    button.onclick = () => {
      active = i;
      root.scrollTop = 0;
      draw();
    };
    return button;
  });

  function draw() {
    root.replaceChildren();
    buttons.forEach((button, i) => {
      button.classList.toggle("on", active === i);
      button.setAttribute("aria-pressed", String(active === i));
    });
    tabs[active][1]();
  }
  function chooseDay() {
    select(root, "Ngày trong tuần", weekdays, day, (value) => {
      day = +value;
      draw();
    });
  }
  function drawRoutines() {
    chooseDay();
    select(root, "Nhân vật", residents, who, (value) => {
      who = value;
      draw();
    });
    const locations = draft.schedules[day][who];
    for (const [i, label] of shifts) {
      const section = slot(root, label, i === 0);
      const body = document.createElement("div");
      select(
        section,
        "Địa điểm",
        [...rooms, ["away", "Vắng nhà"]],
        locations[i],
        (value) => {
          locations[i] = value;
          body.hidden = value === "away";
        },
      );
      body.hidden = locations[i] === "away";
      section.append(body);
      action(body, "Hội thoại trong buổi này", () => {
        const roomId = locations[i];
        dialogues.defaults = { weekday: day, shift: i, roomId };
        dialogues.personId = who;
        dialogues.selected = dialogues.items.find(
          (row) =>
            row.personId === who &&
            matchesSummerRoom(row, roomId) &&
            row.entry !== false &&
            matchesSummerTiming(
              { weekday: day, shift: i, date: row.date },
              row,
            ),
        )?.id;
        active = tabs.indexOf(dialogueTab);
        root.scrollTop = 0;
        draw();
        buttons[active].focus({ preventScroll: true });
      });
      const activities = draft.actions.filter(
        (a) =>
          a.personId === who &&
          matchesSummerTiming({ weekday: day, shift: i, date: a.date }, a) &&
          matchesSummerRoom(a, locations[i]),
      );
      for (const [j, act] of activities.entries()) {
        const form = j === 0 ? body : slot(body, act.label);
        field(
          form,
          j === 0 ? "Hoạt động" : "Nhãn lựa chọn",
          "text",
          act.label,
          (v) => {
            act.label = v;
            if (j !== 0) form.querySelector("summary").textContent = v;
          },
        );
        if (j === 0 || act.prompt !== undefined) {
          field(
            form,
            "Lời mở đầu khi nói chuyện",
            "textarea",
            act.prompt ?? "",
            (v) => setOptional(act, "prompt", v),
          );
        }
        field(form, "Kết quả", "textarea", act.text, (v) => (act.text = v));
        number(
          form,
          "Điểm thiện cảm",
          act.delta,
          (v) => (act.delta = v),
          draft.affectionMax,
          -draft.affectionMax,
        );
        pickChoiceScene(slot(form, "Game scene và kết quả"), act, act);
      }
    }
  }
  function drawDoors() {
    select(root, "Phòng", rooms, roomId, (value) => {
      roomId = value;
      draw();
    });
    const room = draft.rooms.find((r) => r.id === roomId);
    select(
      root,
      "Khi đến cửa",
      [
        ["default", "Theo kiểu của phòng"],
        ["direct", "Vào trực tiếp"],
        ["knock", "Gõ cửa"],
      ],
      room.entry ?? "default",
      (v) => setOptional(room, "entry", v === "default" ? undefined : v),
    );
    select(
      root,
      "Quy tắc đóng mở",
      [
        ["default", "Quy tắc của phòng"],
        ["weekly", "Lịch khóa cửa hằng tuần"],
      ],
      room.doorSchedule ? "weekly" : "default",
      (v) => {
        if (v === "weekly") {
          room.doorSchedule = draft.weekdays.map(() =>
            draft.shifts.map(() =>
              room.private && room.owner !== draft.playerId ? null : false,
            ),
          );
        } else delete room.doorSchedule;
        draw();
      },
    );
    peopleConditions(
      slot(root, "Điều kiện mở cửa bổ sung"),
      room,
      true,
      "doorRequires",
    );
    if (!room.doorSchedule) {
      make(
        "p",
        room.private && room.owner !== draft.playerId
          ? "Cửa mở khi chủ phòng có mặt và đủ thiện cảm."
          : "Cửa mở theo mặc định.",
        root,
      );
      return;
    }
    chooseDay();
    for (const [i, label] of shifts) {
      select(
        root,
        label,
        [
          ["open", "Mở khóa"],
          ["locked", "Khóa"],
          ["default", "Theo quy tắc của phòng"],
        ],
        room.doorSchedule[day][i] === null
          ? "default"
          : room.doorSchedule[day][i]
            ? "locked"
            : "open",
        (v) =>
          (room.doorSchedule[day][i] = v === "default" ? null : v === "locked"),
      );
    }
  }
  function pickDate(parent, row, optional = false) {
    const input = field(
      parent,
      optional ? "Ngày cụ thể" : "Từ ngày",
      "date",
      row.date ?? "",
      (v) => setOptional(row, "date", v),
    );
    input.min = draft.startDate;
    input.max = draft.endDate;
  }
  function pickSchedule(parent, row) {
    pickDate(parent, row, true);
    const fields = [];
    for (const [key, label, entries, any, all] of [
      ["weekday", "Ngày trong tuần", weekdays, "Ngày nào cũng được", "Cả tuần"],
      ["shift", "Buổi", shifts, "Buổi nào cũng được", "Cả ngày"],
    ]) {
      let picker;
      const current = () => (row[key + "s"] ? "many" : String(row[key] ?? ""));
      const input = select(
        parent,
        label,
        [...entries, ["many", "Theo nhóm đã chọn"]],
        row[key + "s"] ? "many" : row[key],
        (v) => {
          if (v === "many") {
            advanced.open = true;
            input.value = current();
            return;
          }
          const values = v ? [+v] : entries.map(([id]) => id);
          writeTiming(row, key, values, entries.length);
          picker.update(values);
        },
        any,
      );
      fields.push((section) => {
        picker = multiPick(
          section,
          label,
          entries,
          timingSelection(row, key, entries),
          (values) => {
            writeTiming(row, key, values, entries.length);
            input.value = current();
          },
          all,
        );
      });
    }
    const advanced = slot(
      parent,
      "Chọn nhiều ngày hoặc buổi",
      !!(row.weekdays || row.shifts),
    );
    fields.forEach((mount) => mount(advanced));
  }
  function pickScene(parent, row) {
    const used = new Set(
      [...draft.rooms, ...draft.milestones, ...encounters, ...draft.endings]
        .filter((other) => other !== row)
        .map((other) => other.sceneId),
    );
    const available = project.scenes.filter((s) => !used.has(s.id));
    select(
      parent,
      "Game scene",
      available.map((s) => [s.id, s.name]),
      row.sceneId,
      (v) => (row.sceneId = v),
      "Chọn game scene",
    );
    if (!available.length) {
      make(
        "p",
        "Thêm hoặc nhân đôi một game scene để có cảnh liên kết cho cuộc gặp mới.",
        parent,
      );
    }
  }
  function pickChoiceScene(parent, source, choice, excludedScene) {
    const blocked = new Set(draft.endings.map(({ sceneId }) => sceneId));
    if (excludedScene) blocked.add(excludedScene);
    const scenes = project.scenes
      .filter(({ id }) => !blocked.has(id))
      .map(({ id, name }) => [id, name]);
    const dialoguesForChoice = dialogues.items
      .filter((row) => shareSummerRooms(source, row))
      .map(({ id, title, prompt }) => [id, title || prompt]);
    const game = select(
      parent,
      "Game scene khi chọn",
      scenes,
      choice.sceneId,
      (v) => {
        setOptional(choice, "sceneId", v);
        refresh();
      },
      "Không chạy game scene",
    );
    game.disabled = !!choice.leave;
    const refresh = sceneResultFields(
      parent,
      choice,
      scenes,
      dialoguesForChoice,
    );
  }
  function rewards(parent, row) {
    for (const person of cast) {
      number(
        parent,
        "Thay đổi thiện cảm với " + person.name,
        row.rewards?.[person.id],
        (v) => setNumber(row, "rewards", person.id, v),
        draft.affectionMax,
        -draft.affectionMax,
        true,
      );
    }
  }
  function peopleConditions(parent, row, isEncounter, key = "requires") {
    for (const person of cast) {
      const { id, name } = person;
      make("h3", name, parent);
      const present = row[key]?.present?.includes(id);
      select(
        parent,
        "Yêu cầu có mặt · " + name,
        [
          ["any", "Không yêu cầu"],
          ["present", "Có mặt tại phòng"],
          ...(isEncounter ? [["absent", "Vắng nhà"]] : []),
        ],
        present ? "present" : row[key]?.absent?.includes(id) ? "absent" : "any",
        (v) => {
          const conditions = (row[key] ??= {});
          setMember(conditions, "present", id, v === "present");
          if (isEncounter) setMember(conditions, "absent", id, v === "absent");
        },
      );
      number(
        parent,
        "Thiện cảm tối thiểu · " + name,
        row[key]?.affection?.[id],
        (v) => setNumber((row[key] ??= {}), "affection", id, v),
        draft.affectionMax,
        0,
        true,
      );
    }
  }
  function drawScripts(key) {
    const observation = key === "observations";
    const page = observation ? observations : dialogues;
    const name = observation ? "Quan sát" : "Hội thoại";
    const items = observation
      ? page.items
      : page.items.filter((row) => row.personId === page.personId);
    if (!observation) {
      select(root, "Lọc theo nhân vật", residents, page.personId, (v) => {
        page.personId = v;
        page.defaults = undefined;
        page.selected = page.items.find((row) => row.personId === v)?.id;
        page.openChoice = undefined;
        draw();
      });
    }
    const scriptName = (row) =>
      row.title?.trim() || row.prompt.trim() || name + " mới";
    const selection = select(
      root,
      name,
      items.map((row) => [row.id, scriptName(row)]),
      page.selected,
      (v) => {
        page.selected = v;
        page.openChoice = undefined;
        page.notice = "";
        draw();
      },
      "Chọn " + name.toLowerCase(),
    );
    action(root, "Thêm " + name.toLowerCase(), () => {
      const row = {
        id: crypto.randomUUID(),
        roomId: observation
          ? draft.rooms[0].id
          : draft.schedules[day][page.personId].find((id) => id !== "away") ||
            draft.rooms[0].id,
        prompt: observation
          ? "Bạn nhận thấy điều gì đó khi bước vào phòng."
          : "Cậu muốn nói chuyện gì?",
        choices: [{ id: crypto.randomUUID(), label: "Tiếp tục" }],
        ...(observation
          ? { probability: 1 }
          : { personId: page.personId, ...page.defaults }),
      };
      (draft[key] ??= page.items).push(row);
      page.selected = row.id;
      page.openChoice = row.choices[0].id;
      page.notice = "";
      draw();
    });
    const row = items.find(({ id }) => id === page.selected);
    if (!row) return;

    select(
      root,
      observation ? "Nhân vật được quan sát" : "Người nói",
      residents,
      row.personId,
      (v) => {
        setOptional(row, "personId", v);
        if (!observation) {
          page.personId = v;
          page.defaults = undefined;
          draw();
        } else checkScheduledRoom();
      },
      observation ? "Không gắn nhân vật" : undefined,
    );
    select(root, "Phòng", rooms, row.roomId, (v) => {
      row.roomId = v;
      delete row.roomIds;
      let cleared = 0;
      for (const link of summerDialogueLinks(draft)) {
        if (link.source !== row && link.id !== row.id) continue;
        const target = dialogues.items.find((item) => item.id === link.id);
        if (target && !shareSummerRooms(link.source, target)) {
          removeSummerDialogueLink(link);
          cleared++;
        }
      }
      page.notice = cleared
        ? "Đã bỏ " + cleared + " liên kết hội thoại giữa hai phòng khác nhau."
        : "";
      page.openChoice = undefined;
      draw();
    });
    if (page.notice)
      make("p", page.notice, root).setAttribute("role", "status");
    const renameScript = () => {
      selection.selectedOptions[0].textContent = scriptName(row);
    };
    field(root, "Tên trong Studio", "text", row.title ?? "", (v) => {
      setOptional(row, "title", v.trim());
      renameScript();
    });
    field(
      root,
      observation ? "Nội dung quan sát" : "Lời thoại mở đầu",
      "textarea",
      row.prompt,
      (v) => {
        row.prompt = v;
        renameScript();
      },
    );
    const when = slot(root, "Lịch và kích hoạt", true);
    pickSchedule(when, row);
    const places = slot(when, "Áp dụng cho nhiều phòng", !!row.roomIds);
    multiPick(
      places,
      "Phòng xuất hiện",
      rooms,
      summerRoomIds(row),
      (values) => {
        if (values.length && !values.includes(row.roomId))
          row.roomId = values[0];
        if (values.length === 1) delete row.roomIds;
        else row.roomIds = values;
      },
      "Mọi phòng",
    );
    const scheduleHint = make(
      "p",
      "Nhân vật chưa có lịch ở phòng này vào buổi đã chọn. Đổi lịch tại mục Nhân vật.",
      when,
    );
    function checkScheduledRoom() {
      if (!row.personId) {
        scheduleHint.hidden = true;
        return;
      }
      const dateWeekday = row.date
        ? (new Date(row.date + "T00:00:00Z").getUTCDay() + 6) % 7
        : undefined;
      const scheduled = draft.schedules.some(
        (day, weekday) =>
          (dateWeekday === undefined || dateWeekday === weekday) &&
          day[row.personId]?.some(
            (id, shift) =>
              matchesSummerRoom(row, id) &&
              matchesSummerTiming({ weekday, shift, date: row.date }, row),
          ),
      );
      scheduleHint.hidden = scheduled;
    }
    scheduleHint.hidden = true;
    when.addEventListener("change", checkScheduledRoom);
    checkScheduledRoom();
    if (observation) {
      const chance = number(
        when,
        "Xác suất khi vào phòng (%)",
        Math.round(row.probability * 10000) / 100,
        (v) => (row.probability = v / 100),
        100,
      );
      chance.step = "any";
      select(
        when,
        "Cảnh minh họa khi quan sát",
        project.scenes.map((s) => [s.id, s.name]),
        row.previewSceneId,
        (v) => setOptional(row, "previewSceneId", v),
        "Dùng cảnh mặc định của phòng",
      );
      const preview = slot(when, "Nhân vật thêm vào cảnh quan sát");
      const previewCast = document.createElement("div");
      select(
        preview,
        "Dàn nhân vật bổ sung",
        [
          ["default", "Theo cảnh và người trong phòng"],
          ["custom", "Chọn riêng"],
        ],
        row.previewActors === undefined ? "default" : "custom",
        (v) => {
          if (v === "custom") row.previewActors = [];
          else delete row.previewActors;
          for (const input of previewCast.querySelectorAll("input"))
            input.checked = false;
          previewCast.hidden = v !== "custom";
        },
      );
      previewCast.hidden = row.previewActors === undefined;
      preview.append(previewCast);
      for (const [id, label] of people) {
        checkbox(
          previewCast,
          "Đưa " + label + " vào cảnh",
          row.previewActors?.includes(id),
          (checked) => {
            const actors = row.previewActors.filter((actor) => actor !== id);
            if (checked) actors.push(id);
            row.previewActors = actors;
          },
        );
      }
    } else {
      checkbox(
        when,
        "Chỉ xuất hiện khi lựa chọn khác dẫn tới",
        row.entry === false,
        (checked) => setOptional(row, "entry", checked ? false : undefined),
      );
    }
    peopleConditions(slot(root, "Điều kiện xuất hiện"), row, true);

    for (const [i, choice] of row.choices.entries()) {
      const prefix = "Lựa chọn " + (i + 1) + " · ";
      const form = slot(
        root,
        prefix + choice.label,
        page.openChoice === choice.id,
      );
      field(form, "Nhãn lựa chọn", "text", choice.label, (v) => {
        choice.label = v;
        form.querySelector("summary").textContent = prefix + v;
      });
      field(form, "Kết quả sau khi chọn", "textarea", choice.text ?? "", (v) =>
        setOptional(choice, "text", v),
      );
      if (observation || choice.leave) {
        checkbox(form, "Rời phòng sau khi chọn", choice.leave, (checked) => {
          setOptional(choice, "leave", checked || undefined);
          if (checked) {
            delete choice.sceneId;
            delete choice.nextDialogueId;
            delete choice.sceneResult;
          }
          page.openChoice = choice.id;
          draw();
        });
      }
      if (!choice.leave) {
        pickChoiceScene(form, row, choice);
        const nextDialogues = dialogues.items
          .filter(
            (next) =>
              shareSummerRooms(next, row) || next.id === choice.nextDialogueId,
          )
          .map((next) => [
            next.id,
            (cast.find((npc) => npc.id === next.personId)?.name ?? "") +
              " · " +
              scriptName(next),
          ]);
        const next = select(
          form,
          "Hội thoại tiếp theo",
          nextDialogues,
          choice.nextDialogueId,
          (v) => {
            setOptional(choice, "nextDialogueId", v);
            wrongRoom.hidden = true;
          },
          "Kết thúc hội thoại",
        );
        const existing = dialogues.items.find(
          (item) => item.id === choice.nextDialogueId,
        );
        const wrongRoom = make(
          "p",
          "Chọn hội thoại tiếp theo diễn ra ở cùng phòng.",
          form,
        );
        wrongRoom.hidden = !existing || shareSummerRooms(existing, row);
        next.title = "Hội thoại tiếp theo phải đủ điều kiện tại phòng này.";
      }
      peopleConditions(slot(form, "Điều kiện chọn"), choice, true);
      rewards(slot(form, "Thay đổi thiện cảm"), choice);
      if (row.choices.length > 1) {
        action(form, "Bỏ lựa chọn", () => {
          row.choices.splice(i, 1);
          page.openChoice = undefined;
          draw();
        });
      }
    }
    const rowActions = make("div", null, root);
    rowActions.className = "dialogActions";
    action(rowActions, "Thêm lựa chọn", () => {
      const choice = { id: crypto.randomUUID(), label: "Lựa chọn mới" };
      row.choices.push(choice);
      page.openChoice = choice.id;
      draw();
      root
        .querySelector(":scope > details[open]:last-of-type")
        ?.scrollIntoView({ block: "nearest" });
    });
    const references = observation
      ? []
      : summerDialogueLinks(draft).filter((link) => link.id === row.id);
    action(rowActions, "Bỏ " + name.toLowerCase(), () => {
      page.items.splice(page.items.indexOf(row), 1);
      page.selected = items.find((item) => item.id !== row.id)?.id;
      page.openChoice = undefined;
      page.notice = "";
      for (const link of references) removeSummerDialogueLink(link);
      draw();
    });
    if (references.some((link) => !row.choices.includes(link.choice))) {
      make("p", "Bỏ hội thoại này cũng xóa các liên kết dẫn tới nó.", root);
    }
  }
  function drawEncounters() {
    let encounterSelect;
    if (encounters.length) {
      encounterSelect = select(
        root,
        "Cuộc gặp",
        encounters.map((e) => [e.id, e.title || "Cuộc gặp mới"]),
        encounter?.id,
        (id) => {
          encounter = encounters.find((e) => e.id === id);
          openDialogue = false;
          openChoice = undefined;
          draw();
        },
      );
    }
    action(root, "Thêm cuộc gặp", () => {
      encounter = {
        id: crypto.randomUUID(),
        title: "Cuộc gặp mới",
        description: "",
        roomId: draft.rooms[0].id,
        sceneId: "",
        once: true,
      };
      (draft.encounters ??= encounters).push(encounter);
      openDialogue = false;
      openChoice = undefined;
      draw();
    });
    if (!encounter) return;
    const e = encounter;
    const title = field(root, "Tên cuộc gặp", "text", e.title, (value) => {
      e.title = value;
      const option = encounterSelect.selectedOptions[0];
      option.textContent = value.trim() || "Cuộc gặp mới";
    });
    title.required = true;
    field(
      root,
      "Mô tả cuộc gặp",
      "textarea",
      e.description,
      (v) => (e.description = v),
    );
    pickScene(root, e);
    select(root, "Phòng diễn ra", rooms, e.roomId, (v) => (e.roomId = v));

    const when = slot(root, "Ngày và buổi", true);
    make("p", "Cuộc gặp cần thỏa tất cả điều kiện đã chọn.", when);
    pickSchedule(when, e);
    checkbox(when, "Chỉ xuất hiện một lần", e.once !== false, (checked) => {
      e.once = checked;
    });
    const needs = slot(root, "Nhân vật và điều kiện");
    peopleConditions(needs, e, true);
    checkbox(
      needs,
      "Chặn vào phòng khi người được yêu cầu có mặt",
      e.blockWhilePresent,
      (checked) => setOptional(e, "blockWhilePresent", checked || undefined),
    );
    checkbox(
      needs,
      "Về phòng trước đó khi cuộc gặp kết thúc",
      e.exitWhenDone,
      (checked) => setOptional(e, "exitWhenDone", checked || undefined),
    );

    const dialogue = slot(root, "Lời thoại và lựa chọn", openDialogue);
    dialogue.ontoggle = () => {
      if (dialogue.isConnected) openDialogue = dialogue.open;
    };
    select(
      dialogue,
      "Người nói",
      draft.people.map((p) => [p.id, p.name]),
      e.speaker,
      (v) => setOptional(e, "speaker", v),
      "Lời dẫn",
    );
    field(dialogue, "Lời thoại", "textarea", e.dialogue ?? "", (v) =>
      setOptional(e, "dialogue", v),
    );
    const castOnStage = slot(dialogue, "Nhân vật xuất hiện trong cảnh");
    for (const { id, name } of draft.people) {
      checkbox(
        castOnStage,
        "Đưa " + name + " vào cảnh",
        e.actors?.includes(id),
        (checked) => setMember(e, "actors", id, checked),
      );
    }
    if (!e.choices?.length) {
      make("h3", "Thiện cảm khi kết thúc", dialogue);
      rewards(dialogue, e);
    }
    for (const [i, choice] of (e.choices ?? []).entries()) {
      const option = slot(
        dialogue,
        "Lựa chọn " + (i + 1) + " · " + choice.label,
        choice.id === openChoice,
      );
      field(option, "Nhãn lựa chọn", "text", choice.label, (v) => {
        choice.label = v;
        option.querySelector("summary").textContent =
          "Lựa chọn " + (i + 1) + " · " + v;
      });
      field(
        option,
        "Kết quả sau khi chọn",
        "textarea",
        choice.text,
        (v) => (choice.text = v),
      );
      rewards(option, choice);
      pickChoiceScene(option, e, choice, e.sceneId);
      action(option, "Bỏ lựa chọn", () => {
        e.choices.splice(i, 1);
        if (!e.choices.length) delete e.choices;
        openDialogue = true;
        openChoice = undefined;
        draw();
      });
    }
    action(dialogue, "Thêm lựa chọn", () => {
      const choice = {
        id: crypto.randomUUID(),
        label: "Lựa chọn mới",
        text: "",
        rewards: {},
      };
      (e.choices ??= []).push(choice);
      openDialogue = true;
      openChoice = choice.id;
      draw();
    });
    const removal = make("div", null, root);
    removal.className = "dialogActions";
    action(removal, "Bỏ cuộc gặp", () => {
      encounters.splice(encounters.indexOf(e), 1);
      encounter = encounters[0];
      openDialogue = false;
      openChoice = undefined;
      draw();
    });
  }
  function drawActivities() {
    number(
      root,
      "Nấc thiện cảm tối đa",
      draft.affectionMax,
      (v) => (draft.affectionMax = v),
      Number.MAX_SAFE_INTEGER,
      1,
    );
    select(
      root,
      "Hoạt động",
      draft.milestones.map((m) => [m.id, m.title]),
      activity.id,
      (v) => {
        activity = draft.milestones.find((m) => m.id === v);
        draw();
      },
    );
    pickDate(root, activity);
    select(root, "Buổi", shifts, activity.shift, (v) => (activity.shift = +v));
    select(
      root,
      "Phòng diễn ra",
      rooms,
      activity.roomId,
      (v) => (activity.roomId = v),
    );
    pickScene(root, activity);
    peopleConditions(slot(root, "Nhân vật và điều kiện"), activity, false);
  }

  $("calendarCancel").onclick = () => $("dialog").close();
  $("calendarApply").onclick = () => {
    try {
      const next = structuredClone(draft);
      for (const link of summerDialogueLinks(next)) {
        const target = next.dialogues?.find(({ id }) => id === link.id);
        if (target && !shareSummerRooms(link.source, target))
          removeSummerDialogueLink(link);
      }
      validateSummerConfig(next, project.scenes, project.story);
      project.summer = next;
      save();
      $("dialog").close();
    } catch (e) {
      const error = $("scheduleError");
      let message = encounters.reduce(
        (message, item) =>
          message
            .replace(
              "Tình huống " + item.id,
              "Cuộc gặp “" + (item.title.trim() || "Cuộc gặp mới") + "”",
            )
            .replace(
              "tình huống " + item.id,
              "cuộc gặp “" + (item.title.trim() || "Cuộc gặp mới") + "”",
            ),
        e.message,
      );
      for (const [label, items] of [
        ["Hội thoại", dialogues.items],
        ["Quan sát", observations.items],
      ]) {
        for (const row of items) {
          const name = row.title || row.prompt.trim().split("\n")[0];
          message = message.replace(
            label + " " + row.id,
            label + " “" + (name || "Chưa có nội dung") + "”",
          );
        }
      }
      error.textContent = message;
      error.hidden = false;
      error.scrollIntoView({ block: "nearest" });
    }
  };
  draw();
}
export function validateTasks(rows) {
  if (rows === undefined) return;
  if (
    !Array.isArray(rows) ||
    !rows.every(
      (r) =>
        r &&
        typeof r.prompt === "string" &&
        r.prompt.trim() &&
        Array.isArray(r.options) &&
        r.options.length >= 2 &&
        r.options.every((s) => typeof s === "string" && s.trim()) &&
        Number.isInteger(r.answer) &&
        r.answer >= 0 &&
        r.answer < r.options.length &&
        (r.tones === undefined ||
          (Array.isArray(r.tones) &&
            r.tones.length === r.options.length &&
            r.tones.every(
              (hz) => Number.isFinite(hz) && hz >= 0 && hz <= 20000,
            ))),
    )
  )
    throw Error(
      "Mỗi bước cần một câu hỏi, ít nhất hai lựa chọn và một đáp án. Tần số mỗi lựa chọn phải từ 0 đến 20.000 Hz.",
    );
}
export function editTasks(scene, { modal, save }) {
  const rows = structuredClone(scene.taskSteps || []);
  modal(
    "Các bước tương tác",
    '<div id="taskEdit"></div><p id="taskEditError" role="alert"></p><button type="button" id="addTask" class="outline">Thêm bước</button><button type="button" id="applyTasks" class="accent">Lưu các bước</button>',
  );
  const root = $("taskEdit");
  function draw() {
    root.replaceChildren();
    rows.forEach((r, i) => {
      const row = make("section", null, root);
      row.className = "scheduleSlot";
      field(row, "Bước " + (i + 1), "text", r.prompt, (v) => (r.prompt = v));
      r.options.forEach((s, j) =>
        field(row, "Lựa chọn " + (j + 1), "text", s, (v) => (r.options[j] = v)),
      );
      field(
        row,
        "Đáp án",
        "select",
        r.options.map((_, j) => [j, "Lựa chọn " + (j + 1), j === r.answer]),
        (v) => (r.answer = +v),
      );
      const audio = slot(row, "Âm nốt cho từng lựa chọn");
      r.options.forEach((_, j) => {
        const tone = number(
          audio,
          "Tần số lựa chọn " + (j + 1) + " (Hz, 0 = im lặng)",
          r.tones?.[j],
          (value) => {
            const hz = value ?? 0;
            if (r.tones || hz !== 0)
              (r.tones ??= r.options.map(() => 0))[j] = hz;
          },
          20000,
          0,
          true,
        );
        tone.step = "any";
      });
      action(row, "Bỏ bước", () => {
        rows.splice(i, 1);
        draw();
      });
    });
  }
  $("addTask").onclick = () => {
    rows.push({
      prompt: "Chọn cách thực hiện",
      options: ["Cách thứ nhất", "Cách thứ hai", "Cách thứ ba"],
      answer: 0,
    });
    draw();
  };
  $("applyTasks").onclick = () => {
    try {
      validateTasks(rows);
      scene.taskSteps = rows;
      save();
      $("dialog").close();
    } catch (e) {
      $("taskEditError").textContent = e.message;
    }
  };
  draw();
}
