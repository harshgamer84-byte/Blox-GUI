import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEasing,
  captureCameraShotAtPlayhead,
  createStarterTimelineProject,
  evaluateCameraAtTime,
  evaluateCaptionAtTime,
  evaluateCharacterAtTime,
  evaluateLightingAtTime,
  evaluateVfxAtTime,
  formatTimecode,
  stepFrames,
  upsertCharacterKeyframeAtPlayhead,
} from './timelineEngine';
import type {
  CharacterActingKeyframe,
  LightingTimelineKeyframe,
  SceneObject,
  ShotClip,
} from '../types/studio';

test('applyEasing handles linear, easeInOut, easeOutExpo, and step curves', () => {
  assert.equal(applyEasing(0.5, 'linear'), 0.5);
  assert.equal(applyEasing(0, 'easeInOut'), 0);
  assert.equal(applyEasing(0.5, 'easeInOut'), 0.5);
  assert.equal(applyEasing(1, 'easeInOut'), 1);
  assert.ok(applyEasing(0.25, 'easeOutExpo') > 0.7);
  assert.equal(applyEasing(0.99, 'step'), 0);
  assert.equal(applyEasing(1, 'step'), 1);
});

test('formatTimecode and stepFrames compute exact SMPTE frames at 24/30/60fps', () => {
  assert.deepEqual(formatTimecode(12.5, 24), { smpte: '00:12.12', frame: 300 });
  assert.deepEqual(formatTimecode(65, 30), { smpte: '01:05.00', frame: 1950 });

  const steppedUp = stepFrames(1.0, 1, 24, 30);
  assert.ok(Math.abs(steppedUp - 25 / 24) < 0.001);

  const clampedLow = stepFrames(0.1, -10, 24, 30);
  assert.equal(clampedLow, 0);

  const clampedHigh = stepFrames(29.9, 10, 24, 30);
  assert.equal(clampedHigh, 30);
});

test('evaluateCameraAtTime interpolates linear shot and applies hitchcock_dolly_zoom counter-dolly', () => {
  const linearShot: ShotClip = {
    id: 's1',
    label: 'Linear',
    startSec: 0,
    endSec: 4,
    startPos: [0, 2, 6],
    startTarget: [0, 1, 0],
    startFov: 40,
    endPos: [4, 2, 6],
    endTarget: [0, 1, 0],
    endFov: 60,
    easing: 'linear',
    cameraEffect: 'none',
  };
  const mid = evaluateCameraAtTime([linearShot], 2);
  assert.ok(mid);
  assert.equal(mid.pos[0], 2);
  assert.equal(mid.fov, 50);

  // Hitchcock dolly zoom: as FOV widens from 30 -> 60, camera must move CLOSER to target to keep subject constant
  const vertigoShot: ShotClip = {
    ...linearShot,
    id: 's2',
    startPos: [0, 1, 8],
    endPos: [0, 1, 8],
    startFov: 30,
    endFov: 60,
    cameraEffect: 'hitchcock_dolly_zoom',
  };
  const startV = evaluateCameraAtTime([vertigoShot], 0);
  const endV = evaluateCameraAtTime([vertigoShot], 4);
  assert.ok(startV && endV);
  assert.ok(endV.pos[2] < startV.pos[2], 'Camera must dolly closer as FOV widens');
});

test('evaluateCharacterAtTime smoothly interpolates transforms/bones and snaps expression within 1 frame', () => {
  const kfs: CharacterActingKeyframe[] = [
    {
      id: 'k1',
      objectId: 'actor-1',
      timeSec: 0,
      position: [0, 0, 0],
      rotationY: 0,
      pose: 'idle_breath',
      expression: 'neutral',
      expressionSnap: true,
      lookX: 0,
      lookY: 0,
      blink: 0,
      customBoneOffsets: { rightShoulderPitch: 0, rightElbowBend: 0 },
    },
    {
      id: 'k2',
      objectId: 'actor-1',
      timeSec: 4,
      position: [4, 0, 2],
      rotationY: Math.PI / 2,
      pose: 'victory_fist',
      expression: 'furious',
      expressionSnap: true,
      lookX: 0.8,
      lookY: -0.4,
      blink: 1,
      customBoneOffsets: { rightShoulderPitch: -1.2, rightElbowBend: 1.0 },
    },
  ];

  // Midpoint: smooth bone + transform interpolation, but expression stays 'neutral' because k2.expressionSnap is true
  const mid = evaluateCharacterAtTime(kfs, 'actor-1', 2, 24);
  assert.ok(mid);
  assert.ok(Math.abs(mid.position[0] - 2) < 0.001);
  assert.ok(Math.abs((mid.customBoneOffsets.rightShoulderPitch ?? 0) - -0.6) < 0.001);
  assert.equal(mid.expression, 'neutral');

  // Within half a frame of k2.timeSec (4.0s at 24fps): expression snaps sharply to 'furious'
  const snapped = evaluateCharacterAtTime(kfs, 'actor-1', 3.99, 24);
  assert.ok(snapped);
  assert.equal(snapped.expression, 'furious');
});

test('evaluateLightingAtTime respects transitionMs window for Kelvin, exposure, and fogDensity', () => {
  const kfs: LightingTimelineKeyframe[] = [
    {
      id: 'l1',
      timeSec: 0,
      lightingPreset: 'storm_betrayal',
      kelvin: 6000,
      exposure: 1.0,
      fogDensity: 0.05,
      transitionMs: 450,
    },
    {
      id: 'l2',
      timeSec: 5,
      lightingPreset: 'golden_hour',
      kelvin: 3000,
      exposure: 1.4,
      fogDensity: 0.02,
      transitionMs: 2000, // 2.0s transition window from 5.0s -> 7.0s
    },
  ];

  const atHalfTransition = evaluateLightingAtTime(kfs, 6.0);
  assert.ok(atHalfTransition);
  assert.ok(Math.abs(atHalfTransition.kelvin - 4500) < 5);
  assert.ok(Math.abs(atHalfTransition.exposure - 1.2) < 0.01);

  const afterTransition = evaluateLightingAtTime(kfs, 7.5);
  assert.ok(afterTransition);
  assert.equal(afterTransition.kelvin, 3000);
  assert.equal(afterTransition.fogDensity, 0.02);
});

test('evaluateVfxAtTime and evaluateCaptionAtTime resolve timed clips and starter project keyframes work', () => {
  const actor: SceneObject = {
    id: 'obj-actor-kael',
    name: 'Kael',
    kind: 'character',
    assetId: 'char-kael',
    position: [-1, 0, 0],
    rotation: [0, 0.5, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
    expression: 'determined',
    pose: 'dramatic_turn',
    customBoneOffsets: { headPitch: 0.2 },
  };
  const project = createStarterTimelineProject([actor]);
  assert.equal(project.fps, 24);
  assert.equal(project.durationSec, 30);
  assert.ok(project.shots.length >= 3);

  const vfxMid = evaluateVfxAtTime(project.vfxClips, 8.0);
  assert.equal(vfxMid.vfxType, 'fire_embers');
  assert.ok(vfxMid.intensity > 1);

  const vfxEmpty = evaluateVfxAtTime(project.vfxClips, 28.0);
  assert.equal(vfxEmpty.vfxType, 'none');

  const cap = evaluateCaptionAtTime(project.captionCues, 7.5);
  assert.ok(cap);
  assert.equal(cap.speaker, 'VEX');
  assert.ok(cap.chapterBadge?.includes('ACT II'));

  const camResult = captureCameraShotAtPlayhead(
    { ...project, currentTimeSec: 22 },
    { pos: [1, 2, 3], target: [0, 1, 0], fov: 45 }
  );
  assert.equal(camResult.mode, 'created');
  assert.equal(camResult.timeline.shots.length, project.shots.length + 1);

  const kfResult = upsertCharacterKeyframeAtPlayhead(
    { ...project, currentTimeSec: 15 },
    actor
  );
  assert.ok(
    kfResult.timeline.characterKeyframes.some(
      (k) => k.id === kfResult.keyframeId && k.timeSec === 15
    )
  );
});
