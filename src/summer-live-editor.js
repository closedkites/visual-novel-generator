import { createSceneTemplate, sceneTemplates } from "./scene-templates.js";
import {
  action,
  checkbox,
  field,
  make,
  multiPick,
  number,
  removeSummerDialogueLink,
  sceneResultFields,
  select,
  setMember,
  setNumber,
  setOptional,
  slot,
  summerDialogueLinks,
  timingSelection,
  writeTiming,
} from "./summer-editor.js";
import {
  matchesSummerRoom,
  matchesSummerTiming,
  shareSummerRooms,
  summerRoomIds,
  validateSummerConfig,
} from "./summer-rules.js";

const $ = (id) => document.getElementById(id);

export function editLiveContext(project, context, { modal, save, onApplied }) {
  const draft = structuredClone(project.summer);
  const residents = draft.people.filter(({ id }) => id !== draft.playerId);
  const people = residents.map(({ id, name }) => [id, name]);
  const locations = draft.rooms.map(({ id, name }) => [id, name]);
  const days = draft.weekdays.map((name, i) => [i, name]);
  const shifts = draft.shifts.map(({ label, time }, i) => [
    i,
    label + " · " + time,
  ]);
  const room = draft.rooms.find(({ id }) => id === context.roomId);
  if (!room) return false;

  const newScenes = [];
  const newAssets = [];
  const trail = [];
  const calendarWindow = () => ({
    days: [context.weekday],
    shifts: [context.shift],
  });
  const roomEdit = { ...calendarWindow(), moves: new Map() };
  const doorEdit = { ...calendarWindow(), mode: "" };
  let edit = { ...context };
  let roomTab = context.type === "door" ? "door" : "room";
  const isRoom = context.type === "room" || context.type === "door";
  const title = isRoom ? room.name : "Chỉnh tương tác tại " + room.name;
  const clock = [
    draft.weekdays[context.weekday],
    draft.shifts[context.shift]?.label,
  ]
    .filter(Boolean)
    .join(" · ");

  modal(
    title,
    '<div id="summerLiveContext"></div><p id="summerLiveError" role="alert" hidden></p>' +
      '<div class="dialogActions"><button id="summerLiveCancel" type="button" class="outline">Hủy</button>' +
      '<button id="summerLiveApply" type="button" class="accent">Lưu vào project</button></div>',
  );
  const root = $("summerLiveContext");
  const error = $("summerLiveError");
  root.addEventListener("input", () => (error.hidden = true));

  function draw() {
    root.replaceChildren();
    if (clock) make("p", clock, root).className = "summerLiveTime";
    if (isRoom) {
      const tabs = make("div", null, root);
      tabs.className = "tabs summerLiveTabs";
      for (const [key, label] of [
        ["room", "Lịch xuất hiện"],
        ["door", "Cửa phòng"],
      ]) {
        const button = action(tabs, label, () => {
          roomTab = key;
          draw();
        });
        button.className = roomTab === key ? "on" : "";
        button.setAttribute("aria-pressed", String(roomTab === key));
      }
      if (roomTab === "room") drawOccupancy();
      else drawDoor();
    } else if (edit.type === "routine") drawRoutine();
    else drawScript();
  }

  function pickWindow(parent, window) {
    multiPick(
      parent,
      "Ngày trong tuần",
      days,
      window.days,
      (values) => (window.days = values),
      "Cả tuần",
    );
    multiPick(
      parent,
      "Buổi",
      shifts,
      window.shifts,
      (values) => (window.shifts = values),
      "Cả ngày",
    );
  }

  function drawOccupancy() {
    make(
      "p",
      "Mỗi NPC có một địa điểm mỗi buổi. Chuyển một NPC vào phòng này sẽ cập nhật lịch ở phòng trước.",
      root,
    );
    pickWindow(root, roomEdit);
    for (const { id, name } of residents) {
      const now = draft.schedules[context.weekday]?.[id]?.[context.shift];
      const current =
        locations.find(([candidate]) => candidate === now)?.[1] || "Vắng nhà";
      const choices = [
        ["", "Giữ lịch hiện tại"],
        ["room:" + room.id, "Chuyển vào " + room.name],
        ["leave", "Đặt vắng nhà nếu đang ở phòng này"],
        ...locations
          .filter(([candidate]) => candidate !== room.id)
          .map(([id, label]) => ["room:" + id, label]),
      ];
      select(
        root,
        name + " · hiện ở " + current,
        choices,
        roomEdit.moves.get(id) || "",
        (v) => {
          if (v) roomEdit.moves.set(id, v);
          else roomEdit.moves.delete(id);
        },
      );
    }
  }

  function drawDoor() {
    select(
      root,
      "Cách vào phòng",
      [
        ["default", "Theo kiểu của phòng"],
        ["direct", "Vào trực tiếp"],
        ["knock", "Gõ cửa"],
      ],
      room.entry ?? "default",
      (v) => setOptional(room, "entry", v === "default" ? undefined : v),
    );
    pickWindow(root, doorEdit);
    const scheduled = room.doorSchedule?.[context.weekday]?.[context.shift];
    const summary =
      scheduled === true
        ? "Khóa"
        : scheduled === false
          ? "Mở khóa"
          : "Theo quy tắc của phòng";
    make("p", "Lịch cửa ở buổi đang xem · " + summary, root);
    select(
      root,
      "Áp dụng trạng thái cửa",
      [
        ["", "Giữ lịch hiện tại"],
        ["open", "Mở khóa"],
        ["locked", "Khóa"],
        ["default", "Theo quy tắc của phòng"],
      ],
      doorEdit.mode,
      (v) => (doorEdit.mode = v),
    );
    conditions(
      slot(root, "Điều kiện mở cửa bổ sung", true),
      room,
      "doorRequires",
    );
  }

  function drawRoutine() {
    const person = residents.find(({ id }) => id === edit.personId);
    if (!person) {
      make("p", "Chọn một NPC để chỉnh nội dung trò chuyện.", root);
      return;
    }
    const matching = draft.actions.filter(
      (row) =>
        row.personId === person.id &&
        (row.id === edit.actionId ||
          (matchesSummerTiming(context, row) &&
            matchesSummerRoom(row, room.id))),
    );
    const row = matching.find(({ id }) => id === edit.actionId) ?? matching[0];
    if (row) {
      edit.actionId = row.id;
      select(
        root,
        "Tương tác với " + person.name,
        matching.map(({ id, label }) => [id, label]),
        row.id,
        (id) => {
          edit.actionId = id;
          draw();
        },
      );
    }
    action(root, "Thêm tương tác", () => {
      const item = {
        id: crypto.randomUUID(),
        personId: person.id,
        roomId: room.id,
        weekday: context.weekday,
        shift: context.shift,
        label: "Trò chuyện với " + person.name,
        text: "Hai người trò chuyện một lát.",
        delta: 0,
      };
      draft.actions.push(item);
      edit.actionId = item.id;
      draw();
    });
    if (!row) return;
    field(
      root,
      "Lời mở đầu khi nói chuyện",
      "textarea",
      row.prompt ?? "",
      (v) => setOptional(row, "prompt", v),
    );
    field(root, "Nhãn lựa chọn", "text", row.label, (v) => (row.label = v));
    field(
      root,
      "Kết quả sau khi chọn",
      "textarea",
      row.text,
      (v) => (row.text = v),
    );
    number(
      root,
      "Điểm thiện cảm",
      row.delta,
      (v) => (row.delta = v),
      draft.affectionMax,
      -draft.affectionMax,
    );
    schedule(slot(root, "Lịch và vị trí xuất hiện", true), row, true);
    conditions(slot(root, "Điều kiện chọn"), row);
    links(slot(root, "Game scene và hội thoại tiếp theo", true), row, row);
  }

  function drawScript() {
    if (trail.length)
      action(root, "Về lựa chọn trước", () => {
        edit = trail.pop();
        draw();
      });
    const encounter = edit.type === "encounter";
    const observation = edit.type === "observation";
    const list = encounter
      ? draft.encounters
      : observation
        ? draft.observations
        : draft.dialogues;
    const id = encounter
      ? edit.encounterId
      : observation
        ? edit.observationId
        : edit.dialogueId;
    const row = list?.find((item) => item.id === id);
    if (!row) {
      make("p", "Chưa có hội thoại hoặc quan sát ở đây.", root);
      return;
    }
    field(root, "Tên trong Studio", "text", row.title ?? "", (v) =>
      setOptional(row, "title", v),
    );
    if (!encounter) {
      select(
        root,
        observation ? "Nhân vật được quan sát" : "Người nói",
        people,
        row.personId,
        (v) => setOptional(row, "personId", v),
        observation ? "Không gắn nhân vật" : undefined,
      );
    }
    const prompt = encounter ? "dialogue" : "prompt";
    field(
      root,
      observation ? "Nội dung quan sát" : "Lời thoại mở đầu",
      "textarea",
      row[prompt] ?? "",
      (v) => setOptional(row, prompt, v),
    );
    if (encounter) {
      field(
        root,
        "Mô tả cuộc gặp",
        "textarea",
        row.description,
        (v) => (row.description = v),
      );
    }
    const timing = slot(root, "Lịch và vị trí xuất hiện");
    schedule(timing, row, !encounter);
    if (observation) {
      const chance = number(
        timing,
        "Xác suất khi vào phòng (%)",
        row.probability * 100,
        (v) => (row.probability = v / 100),
        100,
      );
      chance.step = "any";
      select(
        timing,
        "Cảnh minh họa khi quan sát",
        [...project.scenes, ...newScenes].map(({ id, name }) => [id, name]),
        row.previewSceneId,
        (v) => setOptional(row, "previewSceneId", v),
        "Dùng cảnh của phòng",
      );
    } else if (!encounter) {
      checkbox(
        timing,
        "Chỉ mở từ một lựa chọn trước",
        row.entry === false,
        (checked) => setOptional(row, "entry", checked ? false : undefined),
      );
    }
    conditions(slot(root, "Điều kiện xuất hiện"), row);
    const choices = row.choices ?? [];
    const choice = choices.find(({ id }) => id === edit.choiceId) ?? choices[0];
    if (choice) {
      edit.choiceId = choice.id;
      select(
        root,
        "Lựa chọn đang sửa",
        choices.map(({ id, label }) => [id, label]),
        choice.id,
        (v) => {
          edit.choiceId = v;
          draw();
        },
      );
    }
    action(root, "Thêm lựa chọn", () => {
      const item = {
        id: crypto.randomUUID(),
        label: "Lựa chọn mới",
        ...(encounter ? { text: "Ren lắng nghe.", rewards: {} } : {}),
      };
      (row.choices ??= []).push(item);
      edit.choiceId = item.id;
      draw();
    });
    if (!choice) return;
    field(
      root,
      "Nhãn lựa chọn",
      "text",
      choice.label,
      (v) => (choice.label = v),
    );
    field(root, "Kết quả sau khi chọn", "textarea", choice.text ?? "", (v) =>
      setOptional(choice, "text", v),
    );
    if (observation) {
      checkbox(root, "Rời phòng sau khi chọn", choice.leave, (checked) => {
        setOptional(choice, "leave", checked || undefined);
        if (checked) {
          delete choice.sceneId;
          delete choice.nextDialogueId;
          delete choice.sceneResult;
        }
        draw();
      });
    }
    const rewards = slot(root, "Thay đổi thiện cảm");
    for (const [id, name] of people) {
      number(
        rewards,
        "Điểm với " + name,
        choice.rewards?.[id],
        (v) => setNumber(choice, "rewards", id, v),
        draft.affectionMax,
        -draft.affectionMax,
        true,
      );
    }
    conditions(slot(root, "Điều kiện chọn"), choice);
    if (!choice.leave)
      links(slot(root, "Game scene và hội thoại tiếp theo", true), row, choice);
    if (choices.length > 1)
      action(root, "Bỏ lựa chọn", () => {
        choices.splice(choices.indexOf(choice), 1);
        edit.choiceId = choices[0].id;
        draw();
      });
  }

  function schedule(parent, row, editableLocation) {
    multiPick(
      parent,
      "Ngày trong tuần",
      days,
      timingSelection(row, "weekday", days),
      (values) => writeTiming(row, "weekday", values, days.length),
      "Cả tuần",
    );
    multiPick(
      parent,
      "Buổi",
      shifts,
      timingSelection(row, "shift", shifts),
      (values) => writeTiming(row, "shift", values, shifts.length),
      "Cả ngày",
    );
    if (editableLocation) {
      multiPick(
        parent,
        "Vị trí",
        locations,
        summerRoomIds(row) ?? locations.map(([id]) => id),
        (values) => {
          const generic = edit.type === "routine";
          if (values.length)
            row.roomId = values.includes(room.id) ? room.id : values[0];
          if (generic && values.length === locations.length) delete row.roomId;
          if (
            values.length === 1 ||
            (generic && values.length === locations.length)
          )
            delete row.roomIds;
          else row.roomIds = values;
          reportCrossRoomLinks();
        },
        "Mọi phòng",
      );
    } else {
      select(parent, "Vị trí", locations, row.roomId, (v) => {
        row.roomId = v;
        reportCrossRoomLinks();
      });
    }
    const date = field(
      parent,
      "Ngày cụ thể (tùy chọn)",
      "date",
      row.date ?? "",
      (v) => setOptional(row, "date", v),
    );
    date.min = draft.startDate;
    date.max = draft.endDate;
  }

  function crossRoomLinks(config) {
    return summerDialogueLinks(config).filter((link) => {
      const target = config.dialogues?.find(({ id }) => id === link.id);
      return target && !shareSummerRooms(link.source, target);
    });
  }

  function reportCrossRoomLinks() {
    const count = crossRoomLinks(draft).length;
    if (count) {
      error.textContent =
        "Khi lưu, Studio sẽ gỡ " +
        count +
        " liên kết hội thoại giữa các phòng không còn trùng nhau.";
      error.hidden = false;
    }
  }

  function conditions(parent, row, key = "requires") {
    for (const [id, name] of people) {
      const rule = row[key];
      const current = rule?.present?.includes(id)
        ? "present"
        : rule?.absent?.includes(id)
          ? "absent"
          : "any";
      select(
        parent,
        "Hiện diện · " + name,
        [
          ["any", "Không yêu cầu"],
          ["present", "Có mặt trong phòng"],
          ["absent", "Vắng nhà"],
        ],
        current,
        (v) => {
          const gate = (row[key] ??= {});
          setMember(gate, "present", id, v === "present");
          setMember(gate, "absent", id, v === "absent");
        },
      );
      number(
        parent,
        "Thiện cảm tối thiểu · " + name,
        rule?.affection?.[id],
        (v) => setNumber((row[key] ??= {}), "affection", id, v),
        draft.affectionMax,
        0,
        true,
      );
    }
  }

  function links(parent, source, choice) {
    const endings = new Set(draft.endings.map(({ sceneId }) => sceneId));
    const scenes = [...project.scenes, ...newScenes].filter(
      ({ id }) =>
        !endings.has(id) &&
        (edit.type !== "encounter" || id !== source.sceneId),
    );
    const sceneOptions = scenes.map(({ id, name }) => [id, name]);
    const dialogues = (draft.dialogues ?? [])
      .filter((row) => shareSummerRooms(source, row))
      .map(({ id, title, prompt }) => [id, title || prompt]);
    select(
      parent,
      "Game scene khi chọn",
      sceneOptions,
      choice.sceneId,
      (v) => {
        setOptional(choice, "sceneId", v);
        refreshResults();
      },
      "Không chạy game scene",
    );
    const name = field(parent, "Tên Game scene mới", "text", "", () => {});
    const template = select(
      parent,
      "Mẫu Game scene mới",
      sceneTemplates.map(({ id, title }) => [id, title]),
      "blank",
      () => {},
    );
    action(parent, "Tạo và gắn Game scene", () => {
      const base = project.scenes.find(({ id }) => id === room.sceneId);
      const bundle = createSceneTemplate(
        template.value,
        {
          ...project,
          scenes: [...project.scenes, ...newScenes],
          assets: [...project.assets, ...newAssets],
        },
        { sourceScene: base },
      );
      bundle.scene.name =
        name.value.trim() ||
        (template.value === "blank" ? choice.label.trim() : "") ||
        bundle.scene.name;
      if (template.value === "blank") bundle.scene.gain = 100;
      newScenes.push(...bundle.scenes);
      newAssets.push(...bundle.assets);
      choice.sceneId = bundle.scene.id;
      draw();
    });
    const refreshResults = sceneResultFields(
      parent,
      choice,
      sceneOptions,
      dialogues,
    );
    select(
      parent,
      "Hội thoại tiếp theo",
      dialogues,
      choice.nextDialogueId,
      (v) => {
        setOptional(choice, "nextDialogueId", v);
        openButton.disabled = !v;
      },
      "Kết thúc hội thoại",
    );
    const openScript = (id) => {
      trail.push(edit);
      edit = { ...edit, type: "dialogue", dialogueId: id, choiceId: undefined };
      draw();
      root.scrollTop = 0;
    };
    const openButton = action(parent, "Sửa hội thoại đã gắn", () =>
      openScript(choice.nextDialogueId),
    );
    openButton.disabled = !choice.nextDialogueId;
    action(parent, "Tạo hội thoại tiếp theo", () => {
      const who =
        residents.find(
          ({ id }) => id === source.personId || id === source.speaker,
        ) ||
        residents.find(({ id }) => id === context.personId) ||
        residents[0];
      const roomIds = summerRoomIds(source);
      const row = {
        id: crypto.randomUUID(),
        personId: who.id,
        roomId: roomIds?.includes(room.id) || !roomIds ? room.id : roomIds[0],
        title: "Hội thoại tiếp nối",
        prompt: "Còn chuyện gì nữa không?",
        entry: false,
        choices: [{ id: crypto.randomUUID(), label: "Kết thúc" }],
        ...(roomIds?.length > 1 ? { roomIds: roomIds.slice() } : {}),
      };
      (draft.dialogues ??= []).push(row);
      choice.nextDialogueId = row.id;
      openScript(row.id);
    });
  }

  function apply() {
    if (roomEdit.moves.size) {
      if (!roomEdit.days.length || !roomEdit.shifts.length)
        throw Error("Chọn ít nhất một ngày và một buổi cho lịch xuất hiện.");
    }
    if (doorEdit.mode && (!doorEdit.days.length || !doorEdit.shifts.length))
      throw Error("Chọn ít nhất một ngày và một buổi cho lịch cửa.");
    const next = structuredClone(draft);
    const nextRoom = next.rooms.find(({ id }) => id === room.id);
    for (const day of roomEdit.days)
      for (const shift of roomEdit.shifts) {
        for (const [personId, move] of roomEdit.moves) {
          const schedule = next.schedules[day][personId];
          if (move !== "leave") schedule[shift] = move.slice(5);
          else if (schedule[shift] === room.id) schedule[shift] = "away";
        }
      }
    if (doorEdit.mode) {
      const schedule = (nextRoom.doorSchedule ??= days.map(() =>
        shifts.map(() => null),
      ));
      for (const day of doorEdit.days)
        for (const shift of doorEdit.shifts) {
          schedule[day][shift] =
            doorEdit.mode === "default" ? null : doorEdit.mode === "locked";
        }
    }
    const removed = crossRoomLinks(next);
    for (const link of removed) removeSummerDialogueLink(link);
    const scenes = [...project.scenes, ...newScenes];
    validateSummerConfig(next, scenes, project.story);
    project.summer = next;
    if (newScenes.length) project.scenes.push(...newScenes);
    if (newAssets.length) project.assets.push(...newAssets);
    return removed.length;
  }

  $("summerLiveCancel").onclick = () => $("dialog").close();
  $("summerLiveApply").onclick = () => {
    let removedLinks;
    try {
      removedLinks = apply();
    } catch (e) {
      error.textContent = e.message;
      error.hidden = false;
      return;
    }
    $("dialog").close();
    save();
    onApplied?.({
      ...context,
      project,
      removedLinks,
      sceneIds: newScenes.map(({ id }) => id),
    });
  };
  draw();
  return true;
}
