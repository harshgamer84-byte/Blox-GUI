import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addSceneObject,
  applyStagePatchToScene,
  commitSnapshotToHistory,
  computeNaturalBlinkAmount,
  createCustomPosePreset,
  createDefaultSceneObjects,
  createHistory,
  createInitialStageState,
  duplicateSceneObject,
  MAX_HISTORY_STEPS,
  parseProjectFile,
  pushHistory,
  redoHistory,
  removeSceneObject,
  resetCharacterPosePatch,
  serializeProjectFile,
  undoHistory,
  updateSceneObject,
} from './sceneEditorLogic';
import type { SceneObject } from '../types/studio';

const SAMPLE_CHARS = [
  {
    id: 'char-kael',
    name: 'Kael (Rain Protagonist)',
    defaultExpression: 'determined' as const,
    defaultPose: 'dramatic_turn' as const,
  },
  {
    id: 'char-vex',
    name: 'Vex (Crimson Antagonist)',
    defaultExpression: 'smirk' as const,
    defaultPose: 'idle_breath' as const,
  },
  {
    id: 'char-mira',
    name: 'Mira (Golden Hour Survivor)',
    defaultExpression: 'warm_smile' as const,
    defaultPose: 'fear_recoil' as const,
  },
];

test('createDefaultSceneObjects spawns 2 contrasting characters facing each other cleanly', () => {
  const objects = createDefaultSceneObjects(SAMPLE_CHARS);
  const chars = objects.filter((o) => o.kind === 'character');
  assert.equal(chars.length, 2);
  assert.notEqual(chars[0].assetId, chars[1].assetId);
  assert.ok(chars[0].position[0] < 0, 'First actor stands on left');
  assert.ok(chars[1].position[0] > 0, 'Second actor stands on right');
  assert.ok(chars[0].rotation[1] > 0 && chars[1].rotation[1] < 0, 'Actors face each other');
  assert.equal(chars[0].autoBlink, true);
});

test('30-step undo/redo history stack enforces cap and clears future branch on new edit', () => {
  let hist = createHistory(createInitialStageState(SAMPLE_CHARS));

  for (let i = 1; i <= 35; i++) {
    const next = { ...hist.present, fov: 30 + i };
    hist = pushHistory(hist, next);
  }

  assert.equal(hist.past.length, MAX_HISTORY_STEPS);
  assert.equal(hist.present.fov, 65);

  hist = undoHistory(hist);
  assert.equal(hist.present.fov, 64);
  assert.equal(hist.future.length, 1);

  hist = redoHistory(hist);
  assert.equal(hist.present.fov, 65);
  assert.equal(hist.future.length, 0);

  // Undo twice then make a fresh edit — future branch must clear
  hist = undoHistory(undoHistory(hist));
  assert.equal(hist.future.length, 2);
  hist = pushHistory(hist, { ...hist.present, fov: 50 });
  assert.equal(hist.future.length, 0);
  assert.equal(hist.present.fov, 50);
});

test('slider drag updates live without spamming undo stack and commits exactly 1 undo step on pointerUp', () => {
  let hist = createHistory(createInitialStageState(SAMPLE_CHARS));
  const actorId = hist.present.sceneObjects[0].id;
  const preDragSnapshot = hist.present;

  // Simulate 50 continuous live slider onChange updates (recordHistory: false)
  for (let i = 1; i <= 50; i++) {
    const liveNext = updateSceneObject(hist.present, actorId, {
      customBoneOffsets: { rightElbowBend: Number((i * 0.04).toFixed(2)) },
    });
    hist = { ...hist, present: liveNext };
  }

  assert.equal(hist.past.length, 0, 'Live scrubbing must not fill undo history');
  assert.equal(hist.present.sceneObjects[0].customBoneOffsets?.rightElbowBend, 2);

  // Commit single undo entry on pointerUp
  hist = commitSnapshotToHistory(hist, preDragSnapshot);
  assert.equal(hist.past.length, 1, 'PointerUp commits exactly one undo step');

  // Undoing once returns directly to pre-drag state
  hist = undoHistory(hist);
  assert.equal(hist.present.sceneObjects[0].customBoneOffsets?.rightElbowBend, undefined);
});

test('computeNaturalBlinkAmount blinks every 2.8-4.2s and returns 0 when disabled', () => {
  assert.equal(computeNaturalBlinkAmount(1.5, 0, false), 0);

  let closedFrames = 0;
  let openFrames = 0;
  for (let t = 0; t <= 10; t += 0.02) {
    const b = computeNaturalBlinkAmount(t, 1, true);
    assert.ok(b >= 0 && b <= 1, 'Blink value stays clamped in [0, 1]');
    if (b > 0.85) closedFrames++;
    if (b === 0) openFrames++;
  }
  assert.ok(closedFrames >= 2, 'Character blinks multiple times across 10 seconds');
  assert.ok(openFrames > closedFrames * 5, 'Eyes remain open most of the time');
});

test('createCustomPosePreset captures R15 bones & eye/mouth values, and resetCharacterPosePatch clears them', () => {
  let stage = createInitialStageState(SAMPLE_CHARS);
  const actorId = stage.sceneObjects[0].id;
  stage = updateSceneObject(stage, actorId, {
    expression: 'warm_smile',
    lookX: 0.6,
    lookY: -0.2,
    mouthOpen: 0.35,
    customBoneOffsets: {
      headPitch: 0.25,
      waistPitch: 0.3,
      rightElbowBend: 1.45,
      leftKneeBend: 0.85,
    },
  });

  const actor = stage.sceneObjects[0];
  const preset = createCustomPosePreset('Aiming Stance', actor, 'pose-aim');
  assert.equal(preset.id, 'pose-aim');
  assert.equal(preset.name, 'Aiming Stance');
  assert.equal(preset.bones.rightElbowBend, 1.45);
  assert.equal(preset.bones.leftKneeBend, 0.85);
  assert.equal(preset.lookX, 0.6);

  // Reset Pose clears customBoneOffsets & eye/mouth overrides completely
  stage = updateSceneObject(stage, actorId, resetCharacterPosePatch());
  const resetActor = stage.sceneObjects[0];
  assert.deepEqual(resetActor.customBoneOffsets, {});
  assert.equal(resetActor.lookX, 0);
  assert.equal(resetActor.mouthOpen, 0);
});

test('add, duplicate, lock guard, and remove SceneObject work accurately', () => {
  let stage = createInitialStageState(SAMPLE_CHARS);
  const initialCount = stage.sceneObjects.length;

  const prop: SceneObject = {
    id: 'obj-prop-pine',
    name: 'Pine Tree',
    kind: 'prop',
    assetId: 'pine_tree',
    position: [2.5, 0, -2.0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
  };

  stage = addSceneObject(stage, prop);
  assert.equal(stage.sceneObjects.length, initialCount + 1);
  assert.equal(stage.selectedObjectId, 'obj-prop-pine');

  // Lock prevents transform mutation & deletion
  stage = updateSceneObject(stage, 'obj-prop-pine', { locked: true });
  const afterLockedMove = updateSceneObject(stage, 'obj-prop-pine', { position: [9, 0, 9] });
  assert.deepEqual(
    afterLockedMove.sceneObjects.find((o) => o.id === 'obj-prop-pine')?.position,
    [2.5, 0, -2.0]
  );
  const afterLockedDelete = removeSceneObject(stage, 'obj-prop-pine');
  assert.equal(afterLockedDelete.sceneObjects.length, initialCount + 1);

  // Duplicate creates unlocked offset copy
  stage = duplicateSceneObject(stage, 'obj-prop-pine', 'obj-prop-pine-2');
  const dup = stage.sceneObjects.find((o) => o.id === 'obj-prop-pine-2');
  assert.ok(dup);
  assert.equal(dup.locked, false);
  assert.ok(dup.position[0] > 2.5);

  // Unlock and delete original
  stage = updateSceneObject(stage, 'obj-prop-pine', { locked: false });
  stage = removeSceneObject(stage, 'obj-prop-pine');
  assert.equal(stage.sceneObjects.find((o) => o.id === 'obj-prop-pine'), undefined);
});

test('applyStagePatchToScene bridges Asset Vault character preview into multi-object scene', () => {
  const stage = createInitialStageState(SAMPLE_CHARS);
  const updated = applyStagePatchToScene(
    stage,
    { characterId: 'char-mira', expression: 'furious', pose: 'victory_fist' },
    SAMPLE_CHARS
  );
  assert.equal(updated.sceneObjects.length, stage.sceneObjects.length + 1);
  const mira = updated.sceneObjects.find((o) => o.assetId === 'char-mira');
  assert.ok(mira);
  assert.equal(updated.selectedObjectId, mira.id);
  assert.equal(mira.expression, 'furious');
  assert.equal(mira.pose, 'victory_fist');
});

test('serializeProjectFile and parseProjectFile round-trip valid projects and reject invalid JSON', () => {
  const stage = createInitialStageState(SAMPLE_CHARS);
  const json = serializeProjectFile(stage, 'ch-bloxcinema');

  const parsed = parseProjectFile(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.project.selectedChannelId, 'ch-bloxcinema');
    assert.equal(parsed.project.stageState.sceneObjects.length, stage.sceneObjects.length);
  }

  const badJson = parseProjectFile('{not valid json');
  assert.equal(badJson.ok, false);

  const wrongSchema = parseProjectFile(JSON.stringify({ app: 'OtherApp', schemaVersion: 99 }));
  assert.equal(wrongSchema.ok, false);
});
