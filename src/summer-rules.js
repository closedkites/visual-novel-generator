import { validSceneResults } from "./scene-routes.js";
import { validateCameraFxOverride } from "./camera-fx-data.js";
import { validateCastPose } from "./part-shape-data.js";

const DAY = 24 * 60 * 60 * 1000;
const AWAY = "away";
const own = (object, key) => Object.hasOwn(object, key);
const find = (items, id) => items.find((item) => item.id === id);
const listPeople = (config) =>
  config.people.filter(({ id }) => id !== config.playerId);
const dateValue = (date) => Date.parse(date + "T00:00:00Z");
const dayOfWeek = (date) => (new Date(dateValue(date)).getUTCDay() + 6) % 7;
const nextDate = (date) =>
  new Date(dateValue(date) + DAY).toISOString().slice(0, 10);
const validInteger = (value, min, max = Number.MAX_SAFE_INTEGER) =>
  Number.isInteger(value) && value >= min && value <= max;
const validText = (value) =>
  typeof value === "string" && value.trim().length > 0;
const validMap = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const validDate = (date) =>
  typeof date === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(dateValue(date)) &&
  new Date(dateValue(date)).toISOString().slice(0, 10) === date;

export const summerRoomIds = (item) =>
  item.roomIds ?? (item.roomId === undefined ? undefined : [item.roomId]);

export function matchesSummerRoom(item, roomId) {
  return summerRoomIds(item)?.includes(roomId) ?? true;
}

export function matchesSummerTiming(state, item) {
  return (
    (item.date === undefined || item.date === state.date) &&
    (item.weekdays?.includes(state.weekday) ??
      (item.weekday === undefined || item.weekday === state.weekday)) &&
    (item.shifts?.includes(state.shift) ??
      (item.shift === undefined || item.shift === state.shift))
  );
}

export function shareSummerRooms(left, right) {
  const rooms = summerRoomIds(left);
  const other = summerRoomIds(right);
  return !rooms || !other || rooms.some((room) => other.includes(room));
}

function validate(condition, text) {
  if (!condition) throw Error("Kỳ nghỉ hè · " + text);
}

function validateList(items, description) {
  validate(
    Array.isArray(items) &&
      items.length > 0 &&
      items.every((item) => item && validText(item.id)) &&
      new Set(items.map(({ id }) => id)).size === items.length,
    description,
  );
}

function validateOptionalList(items, description) {
  if (items === undefined) return;
  validate(Array.isArray(items), description);
  if (items.length) validateList(items, description);
}

export function validateSummerConfig(config, scenes, story) {
  validate(
    config && config.version === 1,
    "Phiên bản lịch mùa hè không được hỗ trợ.",
  );
  validate(
    validText(config.title) && validText(config.intro),
    "Cần tên và lời mở đầu.",
  );
  validate(
    validDate(config.startDate) &&
      validDate(config.endDate) &&
      config.startDate <= config.endDate,
    "Mốc bắt đầu hoặc kết thúc không hợp lệ.",
  );
  validate(
    validInteger(config.affectionMax, 1) &&
      validInteger(config.dailyAffectionCap, 1, config.affectionMax),
    "Giới hạn thân thiết không hợp lệ.",
  );
  validate(
    Array.isArray(config.weekdays) &&
      config.weekdays.length === 7 &&
      config.weekdays.every(validText),
    "Lịch cần tên của cả bảy ngày.",
  );
  validateList(config.shifts, "Các buổi trong ngày cần mã riêng.");
  validate(
    config.shifts.length === 4 &&
      config.shifts.every(
        ({ label, time }, index) =>
          validText(label) &&
          typeof time === "string" &&
          /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time) &&
          (index === 0 || time > config.shifts[index - 1].time),
      ),
    "Mỗi ngày cần bốn buổi theo đúng thứ tự giờ.",
  );
  validateList(config.rooms, "Danh sách phòng cần mã riêng.");
  validateList(config.people, "Danh sách nhân vật cần mã riêng.");
  validateList(config.actions, "Các lựa chọn tương tác cần mã riêng.");
  validateList(config.milestones, "Các hoạt động mùa hè cần mã riêng.");
  validateList(config.endings, "Các kết thúc cần mã riêng.");
  validateOptionalList(config.encounters, "Các tình huống cần mã riêng.");
  validateOptionalList(config.dialogues, "Các hội thoại cần mã riêng.");
  validateOptionalList(config.observations, "Các quan sát cần mã riêng.");

  const sceneIds = scenes && new Set(scenes.map(({ id }) => id));
  const rooms = new Set(config.rooms.map(({ id }) => id));
  const people = new Set(config.people.map(({ id }) => id));
  const npcs = listPeople(config);
  const npcIds = new Set(npcs.map(({ id }) => id));
  const activities = new Set(config.milestones.map(({ id }) => id));
  const hasScene = (id) => validText(id) && (!sceneIds || sceneIds.has(id));
  const validAffection = (map, minimum = 0) =>
    validMap(map) &&
    Object.entries(map).every(
      ([id, value]) =>
        npcIds.has(id) && validInteger(value, minimum, config.affectionMax),
    );
  const validPeople = (items, allowed) =>
    Array.isArray(items) &&
    new Set(items).size === items.length &&
    items.every((id) => allowed.has(id));
  const validActivities = (items) =>
    Array.isArray(items) && items.every((id) => activities.has(id));
  const validRequirements = (requires, hasRoom = false) =>
    requires === undefined ||
    (validMap(requires) &&
      (requires.affection === undefined ||
        validAffection(requires.affection)) &&
      (requires.activities === undefined ||
        validActivities(requires.activities)) &&
      (requires.present === undefined ||
        (hasRoom && validPeople(requires.present, npcIds))) &&
      (requires.absent === undefined ||
        (hasRoom && validPeople(requires.absent, npcIds))) &&
      (requires.present ?? []).every((id) => !requires.absent?.includes(id)) &&
      (requires.maxAffection === undefined || requires.maxAffection === true));
  const validShift = (shift) =>
    validInteger(shift, 0, config.shifts.length - 1);
  const validWeekday = (weekday) =>
    validInteger(weekday, 0, config.weekdays.length - 1);
  const validSlots = (values, accepts) =>
    Array.isArray(values) &&
    values.length > 0 &&
    new Set(values).size === values.length &&
    values.every(accepts);
  const validTiming = ({ shift, weekday, date, weekdays, shifts }) =>
    (shift === undefined || validShift(shift)) &&
    (weekday === undefined || validWeekday(weekday)) &&
    (weekdays === undefined || validSlots(weekdays, validWeekday)) &&
    (shifts === undefined || validSlots(shifts, validShift)) &&
    (date === undefined ||
      (validDate(date) &&
        date >= config.startDate &&
        date <= config.endDate &&
        (weekdays?.includes(dayOfWeek(date)) ??
          (weekday === undefined || dayOfWeek(date) === weekday))));
  const validRooms = (item) =>
    (item.roomId === undefined || rooms.has(item.roomId)) &&
    (item.roomIds === undefined ||
      validSlots(item.roomIds, (roomId) => rooms.has(roomId)));
  const dialogues = new Map(
    (config.dialogues ?? []).map((row) => [row.id, row]),
  );
  const endingScenes = new Set(config.endings.map(({ sceneId }) => sceneId));
  const validDialogue = (source, id) =>
    dialogues.has(id) && shareSummerRooms(source, dialogues.get(id));
  const validScene = (id) => hasScene(id) && !endingScenes.has(id);
  const validLinks = (source, choice) =>
    (choice.nextDialogueId === undefined ||
      validDialogue(source, choice.nextDialogueId)) &&
    (choice.sceneId === undefined || validScene(choice.sceneId)) &&
    (choice.sceneResult === undefined ||
      (choice.sceneId !== undefined &&
        validSceneResults(choice.sceneResult, {
          dialogue: (id) => validDialogue(source, id),
          scene: (id) => id !== choice.sceneId && validScene(id),
        })));

  validate(
    people.has(config.playerId) && npcs.length > 0,
    "Thiếu nhân vật chính hoặc người trong nhà.",
  );
  for (const person of config.people) {
    validate(validText(person.name), "Thiếu tên nhân vật " + person.id + ".");
  }
  for (const room of config.rooms) {
    validate(
      validText(room.name) &&
        room.id !== AWAY &&
        validText(room.description) &&
        validInteger(room.floor, 1, 2) &&
        [room.x, room.y, room.w, room.h].every(Number.isFinite) &&
        room.x >= 0 &&
        room.y >= 0 &&
        room.w > 0 &&
        room.h > 0 &&
        room.x + room.w <= 100 &&
        room.y + room.h <= 100 &&
        (!room.private || people.has(room.owner)) &&
        (room.entry === undefined ||
          room.entry === "knock" ||
          room.entry === "direct") &&
        (room.doorSchedule === undefined ||
          (Array.isArray(room.doorSchedule) &&
            room.doorSchedule.length === config.weekdays.length &&
            room.doorSchedule.every(
              (slots) =>
                Array.isArray(slots) &&
                slots.length === config.shifts.length &&
                slots.every(
                  (locked) => locked === null || typeof locked === "boolean",
                ),
            ))) &&
        validRequirements(room.doorRequires, true) &&
        (room.minAffection === undefined ||
          validInteger(room.minAffection, 0, config.affectionMax)) &&
        hasScene(room.sceneId),
      "Phòng " + room.id + " có vị trí, chủ phòng hoặc cảnh chưa hợp lệ.",
    );
    if (room.cast != null) {
      validate(validMap(room.cast), "Danh sách vị trí nhân vật trong phòng " + room.id + " chưa hợp lệ.");
      for (const [personId, pose] of Object.entries(room.cast)) {
        validate(people.has(personId), "Thiếu nhân vật " + personId + " trong phòng " + room.id + ".");
        if (pose != null) validateCastPose(pose, room.name + " · " + personId);
      }
    }
    const visit = room.cameraFx && Array.isArray(story?.nodes)
      ? story.nodes.find(({ id }) => id === "visit-" + room.id)
      : null;
    const sets = room.cameraFx && scenes?.filter(({ id }) =>
      id === visit?.setId || id === room.sceneId || id === room.doorSceneId);
    validateCameraFxOverride(room, (id) =>
      id.startsWith("person:")
        ? people.has(id.slice("person:".length))
        : !sets || sets.some((set) => set.objects?.some((object) => object.id === id)),
      room.name,
    );
  }
  const startRoom = find(config.rooms, config.startRoom);
  validate(
    startRoom && (!startRoom.private || startRoom.owner === config.playerId),
    "Không thể vào phòng bắt đầu.",
  );
  validate(
    Array.isArray(config.schedules) &&
      config.schedules.length === config.weekdays.length &&
      config.schedules.every(
        (schedule) =>
          validMap(schedule) &&
          Object.keys(schedule).every((id) => npcIds.has(id)) &&
          npcs.every(
            ({ id }) =>
              Array.isArray(schedule[id]) &&
              schedule[id].length === config.shifts.length &&
              schedule[id].every(
                (roomId) => roomId === AWAY || rooms.has(roomId),
              ),
          ),
      ),
    "Lịch cần xếp mọi nhân vật vào phòng cho đủ bốn buổi mỗi ngày.",
  );

  for (const action of config.actions) {
    validate(
      npcIds.has(action.personId) &&
        validText(action.label) &&
        validText(action.text) &&
        (action.prompt === undefined || validText(action.prompt)) &&
        validInteger(action.delta, -config.affectionMax, config.affectionMax) &&
        validTiming(action) &&
        validRooms(action) &&
        validLinks(action, action) &&
        validRequirements(action.requires, true),
      "Tương tác " + action.id + " có điều kiện hoặc nội dung chưa hợp lệ.",
    );
  }
  const activityScenes = new Set(config.rooms.map(({ sceneId }) => sceneId));
  for (const activity of config.milestones) {
    validate(
      hasScene(activity.sceneId) &&
        !activityScenes.has(activity.sceneId) &&
        rooms.has(activity.roomId) &&
        validText(activity.title) &&
        validText(activity.description) &&
        validDate(activity.date) &&
        activity.date >= config.startDate &&
        activity.date <= config.endDate &&
        validShift(activity.shift) &&
        validRequirements(activity.requires, true) &&
        !activity.requires?.activities?.includes(activity.id) &&
        (activity.rewards === undefined || validAffection(activity.rewards)),
      "Hoạt động " + activity.id + " có lịch, điều kiện hoặc cảnh chưa hợp lệ.",
    );
    activityScenes.add(activity.sceneId);
  }
  for (const encounter of config.encounters ?? []) {
    validate(
      !activities.has(encounter.id) &&
        hasScene(encounter.sceneId) &&
        !activityScenes.has(encounter.sceneId) &&
        rooms.has(encounter.roomId) &&
        validText(encounter.title) &&
        validText(encounter.description) &&
        (encounter.speaker === undefined || people.has(encounter.speaker)) &&
        (encounter.dialogue === undefined || validText(encounter.dialogue)) &&
        (encounter.actors === undefined ||
          validPeople(encounter.actors, people)) &&
        validTiming(encounter) &&
        (encounter.once === undefined || typeof encounter.once === "boolean") &&
        (encounter.exitWhenDone === undefined ||
          typeof encounter.exitWhenDone === "boolean") &&
        (encounter.blockWhilePresent === undefined ||
          (typeof encounter.blockWhilePresent === "boolean" &&
            (!encounter.blockWhilePresent ||
              encounter.requires?.present?.length > 0))) &&
        validRequirements(encounter.requires, true) &&
        (encounter.rewards === undefined ||
          validAffection(encounter.rewards, -config.affectionMax)),
      "Tình huống " +
        encounter.id +
        " có lịch, điều kiện hoặc cảnh chưa hợp lệ.",
    );
    if (encounter.choices !== undefined) {
      validateList(
        encounter.choices,
        "Các lựa chọn trong tình huống " + encounter.id + " cần mã riêng.",
      );
      validate(
        encounter.choices.every(
          (choice) =>
            validText(choice.label) &&
            validText(choice.text) &&
            validAffection(choice.rewards, -config.affectionMax) &&
            validRequirements(choice.requires, true) &&
            validLinks(encounter, choice) &&
            choice.sceneId !== encounter.sceneId,
        ),
        "Lựa chọn trong tình huống " +
          encounter.id +
          " thiếu lời đáp hoặc có mức thiện cảm chưa hợp lệ.",
      );
    }
    activityScenes.add(encounter.sceneId);
  }
  config.endings.forEach((ending, index) => {
    validate(
      hasScene(ending.sceneId) &&
        !activityScenes.has(ending.sceneId) &&
        (ending.roomId === undefined || rooms.has(ending.roomId)) &&
        validText(ending.title) &&
        validText(ending.text) &&
        validRequirements(ending.requires) &&
        (index === config.endings.length - 1
          ? ending.requires === undefined
          : ending.requires !== undefined),
      "Cần cảnh riêng cho kết thúc " +
        ending.id +
        " và một kết thúc dự phòng ở cuối danh sách.",
    );
    activityScenes.add(ending.sceneId);
  });

  for (const [label, items] of [
    ["Hội thoại", config.dialogues ?? []],
    ["Quan sát", config.observations ?? []],
  ]) {
    for (const item of items) {
      const name = label + " " + item.id;
      validate(
        rooms.has(item.roomId) &&
          validRooms(item) &&
          validText(item.prompt) &&
          validTiming(item) &&
          (item.title === undefined || validText(item.title)) &&
          validRequirements(item.requires, true),
        name + " có nội dung, phòng hoặc lịch chưa hợp lệ.",
      );
      validateList(item.choices, name + " cần lựa chọn có mã riêng.");
      validate(
        item.choices.every(
          (choice) =>
            validText(choice.label) &&
            (choice.text === undefined || typeof choice.text === "string") &&
            validRequirements(choice.requires, true) &&
            (choice.rewards === undefined ||
              validAffection(choice.rewards, -config.affectionMax)) &&
            validLinks(item, choice) &&
            (choice.leave === undefined ||
              (typeof choice.leave === "boolean" &&
                (!choice.leave ||
                  (!choice.nextDialogueId && !choice.sceneId)))),
        ),
        name + " có nhánh, điều kiện hoặc lựa chọn chưa hợp lệ.",
      );
    }
  }
  for (const item of config.dialogues ?? []) {
    validate(
      npcIds.has(item.personId) &&
        (item.entry === undefined || typeof item.entry === "boolean"),
      "Hội thoại " + item.id + " có nhân vật hoặc cách mở chưa hợp lệ.",
    );
  }
  for (const item of config.observations ?? []) {
    validate(
      Number.isFinite(item.probability) &&
        item.probability >= 0 &&
        item.probability <= 1 &&
        (item.personId === undefined || npcIds.has(item.personId)) &&
        (item.previewSceneId === undefined || hasScene(item.previewSceneId)) &&
        (item.previewActors === undefined ||
          validPeople(item.previewActors, people)),
      "Quan sát " +
        item.id +
        " có xác suất, nhân vật hoặc cảnh xem trước chưa hợp lệ.",
    );
  }
  return config;
}

export function newSummerState(config) {
  validateSummerConfig(config);
  return {
    day: 0,
    date: config.startDate,
    weekday: dayOfWeek(config.startDate),
    shift: 0,
    affection: Object.fromEntries(listPeople(config).map(({ id }) => [id, 0])),
    dailyGains: {},
    periodPeople: [],
    usedActions: [],
    activityId: null,
    completedActivities: [],
    completedEncounters: [],
    periodEncounters: [],
    periodDialogues: [],
    dialogueId: null,
    observationId: null,
    exchangeRoomId: null,
    returnInteraction: null,
    pendingDialogueId: null,
    branchScene: null,
    endingId: null,
    notice: "",
    lastInteraction: null,
  };
}

function residentRoom(config, state, personId) {
  return config.schedules[state.weekday]?.[personId]?.[state.shift];
}

export function occupants(config, state) {
  const present = Object.fromEntries(config.rooms.map(({ id }) => [id, []]));
  for (const { id } of listPeople(config)) {
    const roomId = residentRoom(config, state, id);
    if (roomId !== undefined && own(present, roomId)) present[roomId].push(id);
  }
  return present;
}

function encounterMatches(config, state, encounter) {
  return (
    matchesSummerTiming(state, encounter) &&
    !requirementReason(config, state, encounter.requires, encounter.roomId)
  );
}

function encountered(state, encounter) {
  return (
    (encounter.once !== false &&
      (state.completedEncounters ?? []).includes(encounter.id)) ||
    (state.periodEncounters ?? []).includes(encounter.id)
  );
}

export function doorStatus(config, state, roomId) {
  const room = find(config.rooms, roomId);
  const scheduled = room?.doorSchedule?.[state.weekday]?.[state.shift];
  let reason = "";
  if (!room) reason = "Không thấy phòng này trên sơ đồ.";
  else if (scheduled === true) {
    reason = "Cửa đang khóa vào buổi này.";
  } else if (
    config.encounters?.some(
      (item) =>
        item.roomId === roomId &&
        item.blockWhilePresent &&
        encountered(state, item) &&
        matchesSummerTiming(state, item) &&
        item.requires.present.some(
          (id) => residentRoom(config, state, id) === roomId,
        ),
    )
  ) {
    reason = "Đang có người ở trong. Ren để họ yên và sẽ quay lại sau.";
  } else if (
    room.private &&
    room.owner !== config.playerId &&
    scheduled == null
  ) {
    const name = find(config.people, room.owner).name;
    if (residentRoom(config, state, room.owner) !== room.id) {
      reason = name + " đang ở nơi khác. Hãy ghé lại khi có người mở cửa.";
    } else if (state.affection[room.owner] < (room.minAffection ?? 0)) {
      reason =
        "Cần thân thiết với " +
        name +
        " ở mức " +
        room.minAffection +
        " để được mời vào.";
    }
  }
  if (!reason)
    reason = requirementReason(config, state, room.doorRequires, roomId);
  return { locked: Boolean(reason), reason };
}

export function roomAccess(config, state, roomId) {
  const { locked, reason } = doorStatus(config, state, roomId);
  return { available: !locked, reason };
}

function requirementReason(config, state, requires, roomId) {
  for (const id of requires?.present ?? []) {
    if (residentRoom(config, state, id) !== roomId) {
      return find(config.people, id).name + " chưa có mặt ở đây.";
    }
  }
  for (const id of requires?.absent ?? []) {
    if (residentRoom(config, state, id) !== AWAY) {
      return find(config.people, id).name + " vẫn đang ở nhà.";
    }
  }
  if (requires?.maxAffection) {
    for (const person of listPeople(config)) {
      if (state.affection[person.id] < config.affectionMax) {
        return "Cần đạt tối đa điểm thân thiết với " + person.name + ".";
      }
    }
  }
  for (const [id, minimum] of Object.entries(requires?.affection ?? {})) {
    if ((state.affection[id] ?? 0) < minimum) {
      return (
        "Cần thân thiết với " +
        find(config.people, id).name +
        " ở mức " +
        minimum +
        "."
      );
    }
  }
  for (const id of requires?.activities ?? []) {
    if (!state.completedActivities.includes(id)) {
      return "Cần hoàn thành “" + find(config.milestones, id).title + "”.";
    }
  }
  return "";
}

function remainingGain(config, state, personId) {
  return Math.max(
    0,
    Math.min(
      config.affectionMax - state.affection[personId],
      config.dailyAffectionCap - gainToday(state, personId),
    ),
  );
}

function gainToday(state, personId) {
  return own(state.dailyGains, personId) ? state.dailyGains[personId] : 0;
}

function affectionChange(config, state, id, value) {
  return (
    Math.max(
      -state.affection[id],
      Math.min(value, remainingGain(config, state, id)),
    ) || 0
  );
}

export function actionsFor(config, state, personId) {
  const roomId = residentRoom(config, state, personId);
  if (
    !roomId ||
    roomId === AWAY ||
    state.endingId ||
    state.activityId ||
    exchangeOpen(state)
  )
    return [];
  const access = roomAccess(config, state, roomId);
  const returned =
    state.returnInteraction?.type === "routine" &&
    state.returnInteraction.personId === personId &&
    state.returnInteraction.roomId === roomId;
  return config.actions
    .filter(
      (action) =>
        action.personId === personId &&
        matchesSummerRoom(action, roomId) &&
        matchesSummerTiming(state, action) &&
        (!action.once ||
          !state.usedActions.includes(action.id) ||
          (returned && state.returnInteraction.id === action.id)),
    )
    .map((action) => {
      let reason =
        access.reason ||
        requirementReason(config, state, action.requires, roomId);
      if (!reason && !returned && state.periodPeople.includes(personId)) {
        reason = "Hai người đã dành thời gian cho nhau trong buổi này.";
      }
      if (
        !reason &&
        action.sceneId &&
        !canOpenBranchScene(config, state, action.sceneId, roomId)
      )
        reason = "Game scene chưa sẵn sàng vào buổi này.";
      return {
        ...action,
        roomId,
        delta: returned
          ? 0
          : affectionChange(config, state, personId, action.delta),
        available: !reason,
        reason,
      };
    });
}

export function gainAffection(config, state, rewards) {
  const gains = Object.entries(rewards).map(([id, reward]) => [
    id,
    affectionChange(config, state, id, reward),
  ]);
  const [first, ...others] = gains.map(([personId, delta]) => ({
    personId,
    delta,
  }));
  return {
    affection: {
      ...state.affection,
      ...Object.fromEntries(
        gains.map(([id, gain]) => [id, state.affection[id] + gain]),
      ),
    },
    dailyGains: {
      ...state.dailyGains,
      ...Object.fromEntries(
        gains
          .filter(([, gain]) => gain > 0)
          .map(([id, gain]) => [id, gainToday(state, id) + gain]),
      ),
    },
    lastInteraction: first
      ? { ...first, ...(others.length && { others }) }
      : null,
  };
}

function checkEarlyEnding(config, state) {
  const ending = config.endings.find(
    (item) =>
      item.requires?.maxAffection &&
      !requirementReason(config, state, item.requires),
  );
  return ending ? { ...state, endingId: ending.id } : state;
}

export function interact(config, state, personId, actionId) {
  const action = find(actionsFor(config, state, personId), actionId);
  if (!action?.available) return state;
  const returned =
    state.returnInteraction?.type === "routine" &&
    state.returnInteraction.personId === personId;
  const next = checkEarlyEnding(config, {
    ...state,
    ...gainAffection(
      config,
      state,
      returned ? {} : { [personId]: action.delta },
    ),
    returnInteraction: null,
    periodPeople: state.periodPeople.includes(personId)
      ? state.periodPeople
      : [...state.periodPeople, personId],
    usedActions:
      action.once && !state.usedActions.includes(actionId)
        ? [...state.usedActions, actionId]
        : state.usedActions,
    notice: action.text,
  });
  return followBranch(config, next, { ...action, type: "routine" }, action);
}

function exchangeChoices(config, state, exchange) {
  return exchange.choices.filter(
    (choice) =>
      !requirementReason(config, state, choice.requires, exchange.roomId) &&
      (!choice.sceneId ||
        canOpenBranchScene(config, state, choice.sceneId, exchange.roomId)),
  );
}

function canOpenBranchScene(config, state, sceneId, roomId) {
  const milestone = config.milestones.find((item) => item.sceneId === sceneId);
  if (milestone) {
    return Boolean(
      find(
        availableMilestones(config, closeExchange(config, state), roomId),
        milestone.id,
      )?.available,
    );
  }
  const encounter = config.encounters?.find((item) => item.sceneId === sceneId);
  if (encounter) {
    return (
      encounterAt(config, closeExchange(config, state), roomId)?.id ===
      encounter.id
    );
  }
  return !config.endings.some((item) => item.sceneId === sceneId);
}

function exchangeMatches(config, state, exchange, roomId) {
  return (
    matchesSummerRoom(exchange, roomId) &&
    matchesSummerTiming(state, exchange) &&
    roomAccess(config, state, roomId).available &&
    !requirementReason(config, state, exchange.requires, roomId) &&
    exchangeChoices(config, state, { ...exchange, roomId }).length > 0
  );
}

function dialogueMatches(config, state, dialogue, roomId) {
  return (
    residentRoom(config, state, dialogue.personId) === roomId &&
    !(state.periodDialogues ?? []).includes(dialogue.id) &&
    exchangeMatches(config, state, dialogue, roomId)
  );
}

function exchangeOpen(state) {
  return state.dialogueId || state.observationId;
}

export function availableDialogues(config, state, personId, roomId) {
  if (state.endingId || state.activityId || exchangeOpen(state)) return [];
  return (config.dialogues ?? []).filter(
    (dialogue) =>
      dialogue.personId === personId &&
      dialogue.entry !== false &&
      dialogueMatches(config, state, dialogue, roomId),
  );
}

export function startDialogue(config, state, dialogueId, roomId) {
  const dialogue = find(config.dialogues ?? [], dialogueId);
  if (
    !dialogue ||
    !find(
      availableDialogues(config, state, dialogue.personId, roomId),
      dialogueId,
    )
  )
    return state;
  return {
    ...state,
    dialogueId,
    exchangeRoomId: roomId,
    notice: "",
    lastInteraction: null,
  };
}

export function observeRoom(config, state, roomId, roll = Math.random()) {
  if (
    state.endingId ||
    state.activityId ||
    exchangeOpen(state) ||
    !(roll >= 0 && roll < 1)
  )
    return state;
  for (const observation of config.observations ?? []) {
    if (
      observation.personId &&
      residentRoom(config, state, observation.personId) !== roomId
    )
      continue;
    if (!exchangeMatches(config, state, observation, roomId)) continue;
    if (roll < observation.probability) {
      return {
        ...state,
        observationId: observation.id,
        exchangeRoomId: roomId,
        notice: "",
        lastInteraction: null,
      };
    }
    // Rescale the part of the sample outside this observation's interval.
    roll = (roll - observation.probability) / (1 - observation.probability);
  }
  return state;
}

export function currentExchange(config, state) {
  if (state.endingId || state.activityId) return null;
  const type = state.dialogueId ? "dialogue" : "observation";
  const exchange = state.dialogueId
    ? find(config.dialogues ?? [], state.dialogueId)
    : find(config.observations ?? [], state.observationId);
  if (!exchange) return null;
  const roomId = state.exchangeRoomId ?? exchange.roomId;
  const active = { ...exchange, roomId, type };
  return { ...active, choices: exchangeChoices(config, state, active) };
}

export function closeExchange(config, state) {
  return exchangeOpen(state) || state.returnInteraction
    ? {
        ...state,
        dialogueId: null,
        observationId: null,
        exchangeRoomId: null,
        returnInteraction: null,
      }
    : state;
}

function continuationId(config, state, id, roomId) {
  const dialogue = id && find(config.dialogues ?? [], id);
  return dialogue && dialogueMatches(config, state, dialogue, roomId)
    ? id
    : null;
}

function continueDialogue(config, state, id, roomId) {
  const dialogueId = continuationId(config, state, id, roomId);
  return { ...state, dialogueId, exchangeRoomId: dialogueId ? roomId : null };
}

function followBranch(config, state, source, choice) {
  if (state.endingId || (!choice.sceneId && !choice.nextDialogueId))
    return state;
  if (!choice.sceneId)
    return continueDialogue(
      config,
      state,
      choice.nextDialogueId,
      source.roomId,
    );
  return {
    ...state,
    activityId: choice.sceneId,
    pendingDialogueId: choice.nextDialogueId ?? null,
    branchScene: {
      id: source.id + ":" + choice.id,
      sceneId: choice.sceneId,
      roomId: source.roomId,
      title: choice.label,
      type: "branch",
      origin: {
        type: source.type,
        id: source.id,
        personId: source.personId,
        roomId: source.roomId,
        choiceId: choice.id,
      },
    },
  };
}

export function chooseResponse(config, state, choiceId) {
  const exchange = currentExchange(config, state);
  const choice = exchange && find(exchange.choices, choiceId);
  if (!choice) return state;
  const next = checkEarlyEnding(config, {
    ...closeExchange(config, state),
    ...gainAffection(
      config,
      state,
      state.returnInteraction?.id === exchange.id ? {} : (choice.rewards ?? {}),
    ),
    periodDialogues:
      exchange.type === "dialogue" &&
      !state.periodDialogues?.includes(exchange.id)
        ? [...(state.periodDialogues ?? []), exchange.id]
        : (state.periodDialogues ?? []),
    notice: choice.text ?? "",
  });
  return followBranch(config, next, exchange, choice);
}

export function activeScene(config, state) {
  if (!state.activityId) return null;
  if (state.branchScene?.sceneId === state.activityId) return state.branchScene;
  const encounter = (config.encounters ?? []).find(
    ({ sceneId }) => sceneId === state.activityId,
  );
  if (encounter) return { ...encounter, type: "encounter" };
  const milestone = config.milestones.find(
    ({ sceneId }) => sceneId === state.activityId,
  );
  return milestone ? { ...milestone, type: "milestone" } : null;
}

export function availableMilestones(config, state, roomId) {
  if (state.endingId || state.activityId || exchangeOpen(state)) return [];
  return config.milestones
    .filter(({ id }) => !state.completedActivities.includes(id))
    .map((milestone) => {
      const weekday = dayOfWeek(milestone.date);
      const shift = config.shifts[milestone.shift];
      const room = find(config.rooms, milestone.roomId);
      let reason = "";
      if (state.date < milestone.date) {
        const [, month, day] = milestone.date.split("-");
        reason = "Bắt đầu từ ngày " + Number(day) + "/" + Number(month) + ".";
      } else if (state.weekday !== weekday || state.shift !== milestone.shift) {
        reason =
          "Hẹn vào " +
          config.weekdays[weekday].toLocaleLowerCase("vi") +
          " lúc " +
          shift.time +
          ".";
      } else {
        reason =
          requirementReason(
            config,
            state,
            milestone.requires,
            milestone.roomId,
          ) || roomAccess(config, state, milestone.roomId).reason;
        if (!reason && roomId !== undefined && roomId !== milestone.roomId) {
          reason = "Đến " + room.name.toLocaleLowerCase("vi") + " để tham gia.";
        }
      }
      return { ...milestone, available: !reason, reason };
    });
}

export function currentMilestone(config, state, roomId) {
  const choices = availableMilestones(config, state, roomId);
  return choices.find((milestone) => milestone.available) ?? choices[0] ?? null;
}

export function startActivity(config, state, milestoneId, roomId) {
  const activity = find(
    availableMilestones(config, state, roomId),
    milestoneId,
  );
  if (!activity?.available || roomId !== activity.roomId) return state;
  return {
    ...state,
    activityId: activity.sceneId,
    notice: "",
    lastInteraction: null,
  };
}

export function encounterAt(config, state, roomId) {
  if (
    state.endingId ||
    state.activityId ||
    exchangeOpen(state) ||
    !roomAccess(config, state, roomId).available
  )
    return null;
  return (
    config.encounters?.find(
      (encounter) =>
        encounter.roomId === roomId &&
        !encountered(state, encounter) &&
        encounterMatches(config, state, encounter),
    ) ?? null
  );
}

export function startEncounter(config, state, encounterId, roomId) {
  const encounter = find(config.encounters ?? [], encounterId);
  const returned =
    state.returnInteraction?.type === "encounter" &&
    state.returnInteraction.id === encounterId &&
    state.returnInteraction.roomId === (roomId ?? encounter?.roomId);
  if (
    !encounter ||
    state.activityId ||
    state.endingId ||
    (roomId !== undefined && roomId !== encounter.roomId) ||
    (!returned &&
      encounterAt(config, state, encounter.roomId)?.id !== encounterId)
  )
    return state;
  return {
    ...state,
    activityId: encounter.sceneId,
    notice: "",
    lastInteraction: null,
  };
}

export function availableEncounterChoices(config, state, encounter) {
  const available = closeExchange(config, { ...state, activityId: null });
  return exchangeChoices(config, available, {
    ...encounter,
    choices: encounter.choices ?? [],
  });
}

function branchOrigin(config, saved) {
  if (!saved) return null;
  if (saved.type === "routine") return find(config.actions, saved.id);
  const list =
    saved.type === "dialogue"
      ? config.dialogues
      : saved.type === "observation"
        ? config.observations
        : config.encounters;
  return find(list ?? [], saved.id);
}

function currentBranchRoute(config, branch, outcome) {
  if (!branch || branch.relay) return undefined;
  const origin = branchOrigin(config, branch.origin);
  const choice =
    branch.origin?.type === "routine"
      ? origin
      : find(origin?.choices ?? [], branch.origin?.choiceId);
  return choice?.sceneResult?.[outcome];
}

export function hasSceneFailureRoute(config, state) {
  const branch = state?.branchScene;
  return !!(
    branch &&
    branch.sceneId === state.activityId &&
    currentBranchRoute(config, branch, "failure")
  );
}

function returnToInteraction(config, state, branch) {
  const origin = branchOrigin(config, branch.origin);
  if (!origin) return state;
  const { type, id } = branch.origin;
  const roomId = branch.roomId;
  const resume = { ...state, returnInteraction: branch.origin };
  if (type === "dialogue")
    return { ...resume, dialogueId: id, exchangeRoomId: roomId };
  if (type === "observation")
    return { ...resume, observationId: id, exchangeRoomId: roomId };
  return resume;
}

function applyBranchResult(config, state, previous, branch, outcome) {
  if (!branch || state.endingId || outcome === "cancel") return state;
  const route = currentBranchRoute(config, branch, outcome);
  if (route?.kind === "return")
    return returnToInteraction(config, state, branch);
  if (
    route?.kind === "dialogue" &&
    branch.origin?.type === "dialogue" &&
    route.id === branch.origin.id
  )
    return returnToInteraction(config, state, branch);
  if (route?.kind === "dialogue")
    return continueDialogue(config, state, route.id, branch.roomId);
  if (route?.kind === "scene") {
    return {
      ...state,
      activityId: route.id,
      pendingDialogueId: previous.pendingDialogueId,
      branchScene: { ...branch, sceneId: route.id, relay: true },
    };
  }
  return outcome === "success"
    ? continueDialogue(config, state, previous.pendingDialogueId, branch.roomId)
    : state;
}

export function finishActivity(
  config,
  state,
  sceneId,
  success = true,
  choiceId,
  outcome = success ? "success" : "cancel",
) {
  if (!sceneId || state.activityId !== sceneId) return state;
  const branch =
    state.branchScene?.sceneId === sceneId ? state.branchScene : null;
  const encounter =
    !branch?.relay &&
    config.encounters?.find((item) => item.sceneId === sceneId);
  const activity =
    encounter ||
    (!branch?.relay &&
      config.milestones.find((item) => item.sceneId === sceneId));
  if (!activity && !branch) return state;
  const next = {
    ...state,
    activityId: null,
    branchScene: null,
    pendingDialogueId: null,
    returnInteraction: null,
  };
  if (outcome !== "success") {
    return applyBranchResult(
      config,
      {
        ...next,
        notice: branch
          ? outcome === "failure"
            ? "Game scene thất bại."
            : "Ren dừng lại và quay về phòng."
          : "Bạn có thể quay lại hoạt động này khi sẵn sàng.",
        lastInteraction: branch ? state.lastInteraction : null,
      },
      state,
      branch,
      outcome,
    );
  }
  const choice =
    encounter?.choices &&
    find(availableEncounterChoices(config, state, encounter), choiceId);
  if (encounter?.choices && !choice) return state;
  if (activity) {
    const returned =
      encounter &&
      state.returnInteraction?.type === "encounter" &&
      state.returnInteraction.id === encounter.id;
    Object.assign(
      next,
      gainAffection(
        config,
        state,
        returned ? {} : (choice?.rewards ?? activity.rewards ?? {}),
      ),
    );
    next.notice = choice?.text ?? "Đã hoàn thành “" + activity.title + "”.";
    if (encounter) {
      next.completedEncounters = [
        ...new Set([...(state.completedEncounters ?? []), activity.id]),
      ];
      next.periodEncounters = [
        ...new Set([...(state.periodEncounters ?? []), activity.id]),
      ];
    } else {
      next.completedActivities = [...state.completedActivities, activity.id];
    }
  }
  const settled = checkEarlyEnding(config, next);
  if (currentBranchRoute(config, branch, outcome))
    return applyBranchResult(config, settled, state, branch, outcome);
  if (choice?.sceneId || choice?.nextDialogueId)
    return followBranch(
      config,
      settled,
      { ...encounter, type: "encounter" },
      choice,
    );
  return applyBranchResult(config, settled, state, branch, outcome);
}

export function advanceDay(config, state) {
  if (state.activityId || state.endingId) return state;
  if (state.date >= config.endDate) {
    const ending = config.endings.find(
      (item) => !requirementReason(config, state, item.requires),
    );
    return {
      ...closeExchange(config, state),
      endingId: ending.id,
      notice: "",
      lastInteraction: null,
    };
  }
  const date = nextDate(state.date);
  return {
    ...closeExchange(config, state),
    day: state.day + 1,
    date,
    weekday: dayOfWeek(date),
    shift: 0,
    dailyGains: {},
    periodPeople: [],
    periodEncounters: [],
    periodDialogues: [],
    notice: "",
    lastInteraction: null,
  };
}

export function advance(config, state) {
  if (state.activityId || state.endingId) return state;
  const shift = state.shift + 1;
  if (shift === config.shifts.length) return advanceDay(config, state);
  return {
    ...closeExchange(config, state),
    shift,
    periodPeople: [],
    periodEncounters: [],
    periodDialogues: [],
    notice: "",
    lastInteraction: null,
  };
}
