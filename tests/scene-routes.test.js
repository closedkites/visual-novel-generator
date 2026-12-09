import assert from "node:assert/strict";
import test from "node:test";
import { summerContent } from "../src/summer-content.js";
import {
  actionsFor,
  chooseResponse,
  currentExchange,
  finishActivity,
  hasSceneFailureRoute,
  interact,
  newSummerState,
  startDialogue,
  validateSummerConfig,
} from "../src/summer-rules.js";

function fixture() {
  const config = structuredClone(summerContent);
  config.schedules[0].yui[0] = "living";
  config.dialogues.push({
    id: "after-photo",
    personId: "yui",
    roomId: "living",
    entry: false,
    prompt: "Ảnh đã xong.",
    choices: [{ id: "done", label: "Kết thúc" }],
  });
  const action = {
    id: "photo-test",
    personId: "yui",
    roomId: "living",
    label: "Chụp ảnh",
    text: "Yui lấy máy ảnh.",
    delta: 1,
    once: true,
    sceneId: "camera-test",
    nextDialogueId: "after-photo",
    sceneResult: {
      success: { kind: "return" },
      failure: { kind: "scene", id: "photo-retry" },
    },
  };
  config.actions.push(action);
  return { config, action, state: newSummerState(config) };
}

test("returning to a routine reopens its action without granting more affection", () => {
  const { config, action, state } = fixture();
  const launched = interact(config, state, "yui", action.id);
  const won = finishActivity(config, launched, action.sceneId);
  assert.equal(won.returnInteraction?.id, action.id);
  assert.ok(
    actionsFor(config, won, "yui").some(
      ({ id, available }) => id === action.id && available,
    ),
  );

  const replay = interact(config, won, "yui", action.id);
  assert.equal(replay.affection.yui, launched.affection.yui);
  assert.deepEqual(replay.usedActions, [action.id]);
});

test("failure launches the chosen raw scene, then continues along the original branch", () => {
  const { config, action, state } = fixture();
  const launched = interact(config, state, "yui", action.id);
  assert.ok(hasSceneFailureRoute(config, launched));
  const relay = finishActivity(
    config,
    launched,
    action.sceneId,
    false,
    undefined,
    "failure",
  );
  assert.equal(relay.activityId, "photo-retry");
  assert.equal(hasSceneFailureRoute(config, relay), false);
  assert.equal(
    finishActivity(config, relay, "photo-retry").dialogueId,
    "after-photo",
  );
});

test("cancel stays distinct from both configured outcomes", () => {
  const { config, action, state } = fixture();
  const launched = interact(config, state, "yui", action.id);
  const canceled = finishActivity(config, launched, action.sceneId, false);
  assert.equal(canceled.activityId, null);
  assert.equal(canceled.dialogueId, null);
  assert.equal(canceled.returnInteraction, null);
});

test("the old next-dialogue link still runs when no explicit success route exists", () => {
  const { config, action, state } = fixture();
  delete action.sceneResult;
  const launched = interact(config, state, action.personId, action.id);
  assert.equal(hasSceneFailureRoute(config, launched), false);
  assert.equal(
    finishActivity(config, launched, action.sceneId).dialogueId,
    "after-photo",
  );
});

test("a scripted return restores the same exchange and preserves earned rewards", () => {
  const { config, state } = fixture();
  const choice = {
    id: "take-photo",
    label: "Chụp ảnh",
    rewards: { yui: 1 },
    sceneId: "camera-test",
    sceneResult: { failure: { kind: "return" } },
  };
  config.dialogues.push({
    id: "photo-dialogue",
    roomId: "living",
    personId: "yui",
    prompt: "Cậu muốn chụp ảnh không?",
    choices: [choice],
  });
  const dialogue = startDialogue(config, state, "photo-dialogue", "living");
  const launched = chooseResponse(config, dialogue, choice.id);
  const failed = finishActivity(
    config,
    launched,
    choice.sceneId,
    false,
    undefined,
    "failure",
  );
  assert.equal(currentExchange(config, failed)?.id, "photo-dialogue");
  assert.equal(chooseResponse(config, failed, choice.id).affection.yui, 1);
  choice.sceneResult.failure = { kind: "scene", id: choice.sceneId };
  assert.throws(() => validateSummerConfig(config), /photo-dialogue/);
});
