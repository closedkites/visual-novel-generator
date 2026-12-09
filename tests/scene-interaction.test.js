import assert from "node:assert/strict";
import test from "node:test";
import {
  applySceneRewards,
  eligibleSceneChoices,
  SceneInteraction,
} from "../src/scene-interaction.js";

function runtime(
  template,
  { context = {}, heatRate = 0, limit = 70, cool = 20 } = {},
) {
  const events = [];
  const clips = [];
  const session = {
    i: 0,
    heat: 0,
    progress: [0],
    blocked: false,
    resting: false,
    done: false,
    scene: { id: "scene", interaction: template, heatRate, limit, cool },
    advance(gain, heat) {
      this.heat = Math.min(100, this.heat + heat);
      if (heat > 0 && this.heat >= this.scene.limit) {
        this.blocked = true;
        return "fail";
      }
      this.progress[this.i] = Math.min(100, this.progress[this.i] + gain);
      if (this.progress[this.i] < 100) return "hit";
      this.done = true;
      return "complete";
    },
  };
  const player = new SceneInteraction({
    context: () => context,
    setContext: (next) => {
      context = next;
    },
    playClip: (...args) => clips.push(args),
    outcome: (event) =>
      events.push({ ...event, quests: [...(context.quests || [])] }),
  });
  player.bind(null, session);
  return { player, session, events, clips, context: () => context };
}

function loops(goal = 2) {
  return {
    type: "loops",
    actorId: "actor",
    rounds: Array.from({ length: 5 }, (_, i) => ({
      id: `r${i}`,
      goal,
      clip: `clip-${i}`,
    })),
    questId: "practice-complete",
  };
}

test("dialogue requires both affection and quest completion and commits the branch once", () => {
  const choice = {
    id: "join",
    label: "Join",
    text: "Meet at the gate.",
    nextSceneId: "garden",
    requires: { affection: { a: 6 }, quests: ["packed"] },
    rewards: { affection: { a: 2 }, quests: ["invited"] },
  };
  assert.deepEqual(
    eligibleSceneChoices([choice], { affection: { a: 6 }, quests: [] }),
    [],
  );
  assert.deepEqual(
    eligibleSceneChoices([choice], { affection: { a: 5 }, quests: ["packed"] }),
    [],
  );
  const state = runtime(
    { type: "dialogue", choices: [choice] },
    { context: { affection: { a: 6 }, quests: ["packed"] } },
  );
  state.player.chooseDialogue("join");
  state.player.chooseDialogue("join");
  assert.equal(state.context().affection.a, 8);
  assert.deepEqual(state.events, []);
  state.player.finishDialogue(choice);
  state.player.finishDialogue(choice);
  assert.deepEqual(state.events, [
    {
      result: "branch",
      from: 0,
      nextSceneId: "garden",
      choiceId: "join",
      text: choice.text,
      quests: ["packed", "invited"],
    },
  ]);
  assert.deepEqual(
    applySceneRewards(state.context(), {
      affection: { a: -20 },
      quests: ["invited"],
    }),
    { affection: { a: 0 }, quests: ["packed", "invited"] },
  );
});

test("five passive rounds fill equal notches and need an explicit selection each time", () => {
  const { player, session, events, clips } = runtime(loops());
  player.selectRound(1);
  player.tick(3);
  assert.equal(session.progress[0], 0);
  player.selectRound(0);
  assert.deepEqual(clips.at(-1), ["actor", "clip-0"]);
  player.tick(1);
  assert.equal(session.progress[0], 10);
  session.resting = true;
  player.tick(10);
  assert.equal(session.progress[0], 10);
  assert.equal(player.animates, false);
  session.resting = false;
  player.tick(1);
  player.tick(8);
  assert.equal(session.progress[0], 20);
  for (let i = 1; i < 5; i++) {
    player.selectRound(i);
    player.tick(2);
  }
  assert.equal(session.progress[0], 100);
  assert.deepEqual(
    events.map(({ result }) => result),
    ["hit", "hit", "hit", "hit", "complete"],
  );
  assert.deepEqual(events.at(-1).quests, ["practice-complete"]);
});

test("heat failure keeps an unfinished round and resumes after cooling", () => {
  const { player, session, events } = runtime(loops(), {
    heatRate: 30,
    limit: 40,
    cool: 20,
  });
  player.selectRound(0);
  player.tick(1);
  player.tick(0.5);
  assert.equal(session.blocked, true);
  assert.equal(player.snapshot().scene.roundTime.r0, 1);
  assert.equal(events.at(-1).result, "fail");
  player.tick(1);
  assert.equal(session.blocked, false);
  assert.equal(player.snapshot().scene.roundTime.r0, 1);
  player.tick(0.25);
  assert.equal(player.snapshot().scene.roundTime.r0, 1.25);
});

test("a heat recovery that rolls back two progress values clears both corresponding records", () => {
  const { player, session } = runtime(loops());
  const previous = session.scene;
  player.selectRound(0);
  player.tick(1);
  session.i = 1;
  session.scene = { ...previous, id: "second" };
  session.progress.push(0);
  player.bind(null, session);
  player.selectRound(0);
  session.advance = () => {
    session.i = 0;
    session.scene = previous;
    session.progress = [0, 0];
    return "fail";
  };
  player.tick(1);
  assert.deepEqual(player.snapshot(), {});
  player.bind(null, session);
  assert.equal(player.snapshot().scene.roundId, null);
});

test("a restored runtime retains the active animation and partial scene progress", () => {
  const original = runtime(loops());
  original.player.selectRound(0);
  original.player.tick(0.75);
  const snapshot = JSON.parse(JSON.stringify(original.player.snapshot()));
  const restored = runtime(loops());
  restored.session.progress[0] = original.session.progress[0];
  restored.player.restore(snapshot);
  assert.deepEqual(restored.clips.at(-1), ["actor", "clip-0"]);
  assert.equal(restored.player.snapshot().scene.roundTime.r0, 0.75);
  restored.player.tick(1.25);
  assert.equal(restored.session.progress[0], 20);
  assert.equal(restored.player.roundUnlocked(1), true);
  assert.equal(original.player.snapshot().scene.roundTime.r0, 0.75);
});

test("ordered failure can route away; an unrouted retry completes its quest", () => {
  const { player, session, events } = runtime({
    type: "ordered",
    order: ["a", "b"],
    questId: "packed",
    wrongText: "Wrong order",
    successText: "Packed",
  });
  player.chooseOrdered("b");
  assert.deepEqual(events[0], {
    result: "fail",
    from: 0,
    text: "Wrong order",
    quests: [],
  });
  assert.equal(session.progress[0], 0);
  player.chooseOrdered("a");
  player.chooseOrdered("b");
  assert.deepEqual(events.at(-1), {
    result: "complete",
    from: 0,
    text: "Packed",
    quests: ["packed"],
  });
});

test("timed observation holds answers until elapsed, routes a wrong answer, and then permits replay", () => {
  const { player, session, events } = runtime({
    type: "timed",
    durationSeconds: 3,
    answer: "red",
    wrongText: "Observe again",
  });
  player.bind(null, session, { loading: true });
  player.tick(5);
  assert.equal(player.snapshot().scene.elapsed, 0);
  player.bind(null, session);
  player.chooseTimed("red");
  assert.deepEqual(events, []);
  player.tick(3);
  player.chooseTimed("blue");
  assert.deepEqual(events[0], {
    result: "fail",
    from: 0,
    text: "Observe again",
    quests: [],
  });
  assert.equal(player.observing(), true);
  player.tick(3);
  player.chooseTimed("red");
  assert.equal(events.at(-1).result, "complete");
});

function touch() {
  return {
    type: "touch",
    actorId: "actor",
    prompt: "Chạm vào nhân vật",
    zones: [
      { id: "hair", label: "Tóc", effect: "grab", soft: "hair", clip: "Toc", text: "Tóc bay" },
      { id: "shoulder", label: "Vai", effect: "poke", clip: "Quay", goal: 2 },
      { id: "extra", label: "Thêm", effect: "poke", required: false },
    ],
    questId: "touched-all",
  };
}

test("mẫu chạm: kéo tóc, chạm vai đủ số lần thì hoàn thành và phát clip", () => {
  const touches = [];
  const { player, session, events, clips, context } = runtime(touch());
  player.setTouch = (spec) => touches.push(spec);
  player.touchKey = null;
  player.syncTouch();
  assert.equal(touches.at(-1).actorId, "actor");
  assert.equal(player.touchZone("hair", "tap"), false, "hair needs a drag");
  assert.equal(session.progress[0], 0);
  assert.equal(player.touchZone("hair", "drag"), true);
  assert.equal(session.progress[0], 50);
  assert.deepEqual(clips.at(-1), ["actor", "Toc"]);
  assert.equal(events.at(-1).text, "Tóc bay");
  player.touchZone("extra", "tap");
  assert.equal(session.progress[0], 50, "optional zones do not count");
  player.touchZone("shoulder", "tap");
  assert.equal(session.progress[0], 50);
  assert.deepEqual(clips.at(-1), ["actor", "Quay"]);
  player.touchZone("shoulder", "tap");
  assert.equal(session.progress[0], 100);
  assert.equal(events.at(-1).result, "complete");
  assert.deepEqual(context().quests, ["touched-all"]);
  assert.equal(touches.at(-1), null, "touch zones switch off when complete");
  assert.equal(player.touchZone("shoulder", "tap"), false);
});

test("mẫu chạm: nút trên bảng thay cho thao tác kéo, lưu và khôi phục tiến độ", () => {
  const { player, session } = runtime(touch());
  assert.equal(player.touchZone("hair", "button"), true);
  const saved = player.snapshot();
  assert.deepEqual(saved.scene.touched, { hair: 1 });
  const again = runtime(touch());
  again.player.restore(saved);
  assert.equal(again.player.state.touched.hair, 1);
  assert.equal(session.progress[0], 50);
});
