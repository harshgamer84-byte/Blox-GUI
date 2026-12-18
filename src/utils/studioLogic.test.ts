import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildScriptCombineBrief,
  cosineSimilarity,
  generateRobloxStudioLuau,
  kelvinToRgb,
  rankByEmbedding,
  validateChannelFolderInput,
} from './studioLogic';
import type { ChannelFolderProfile } from '../types/studio';

test('kelvinToRgb outputs warm amber at 2200K and cool blue-white at 9500K', () => {
  const warm = kelvinToRgb(2200);
  const cool = kelvinToRgb(9500);

  assert.ok(warm.r > warm.b, '2200K should have higher red than blue');
  assert.ok(cool.b >= cool.r, '9500K should have blue >= red');
  assert.ok(warm.r <= 1 && warm.g >= 0 && cool.b <= 1, 'RGB channels stay normalized in [0, 1]');
});

test('cosineSimilarity and rankByEmbedding sort candidates accurately', () => {
  assert.equal(cosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
  assert.equal(cosineSimilarity([1, 0, 0], [0, 1, 0]), 0);
  assert.equal(cosineSimilarity([], []), 0);

  const ranked = rankByEmbedding(
    [0.9, 0.1, 0],
    [
      { id: 'c', vector: [0, 0, 1] },
      { id: 'a', vector: [0.95, 0.05, 0] },
      { id: 'b', vector: [0.5, 0.5, 0] },
    ],
    2
  );

  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].item.id, 'a');
  assert.equal(ranked[1].item.id, 'b');
  assert.ok(ranked[0].score > ranked[1].score);
});

test('validateChannelFolderInput enforces clean separate channel folder parameters', () => {
  const invalid = validateChannelFolderInput({
    folderName: 'A',
    channelHandle: 'noAtSign',
    fpsTarget: 5,
    fovBase: 140,
  });
  assert.equal(invalid.valid, false);
  assert.equal(invalid.errors.length, 4);

  const valid = validateChannelFolderInput({
    folderName: 'BloxCinema Originals',
    channelHandle: '@BloxCinema',
    fpsTarget: 24,
    fovBase: 42,
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.errors.length, 0);
});

test('generateRobloxStudioLuau emits Future lighting, TweenService, and VFX emitter', () => {
  const channel: ChannelFolderProfile = {
    id: 'ch-test',
    folderName: 'StormShorts',
    channelHandle: '@StormShorts',
    styleTier: 'Cinema PBR',
    playlistReference: 'Test Playlist',
    analyzedVideoCount: 12,
    avgRetentionPct: 84,
    fpsTarget: 24,
    fovBase: 44,
    fovClimax: 28,
    cameraTrauma: 0.05,
    colorGradeSummary: 'Cool storm teal / warm amber rim',
    defaultLighting: 'storm_betrayal',
    defaultVfx: 'fire_embers',
    defaultDiorama: 'wet_alley',
    defaultCharacterId: 'char-kael',
    lightingShifts: [
      {
        id: 'ls-1',
        occasion: 'Betrayal Reveal',
        triggerTimestampSec: 6.4,
        fromKelvin: 3800,
        toKelvin: 7800,
        transitionMs: 450,
        keyIntensity: 2.1,
        fillIntensity: 0.65,
        rimIntensity: 2.6,
        exposure: 1.0,
        fogDensity: 0.036,
        fogHex: '#0D121A',
        presetId: 'storm_betrayal',
      },
    ],
    expressionCues: [],
    motionSpecs: [],
    voiceEffectIds: [],
    vfxRecipeIds: [],
    notes: '',
  };

  const lua = generateRobloxStudioLuau(channel);
  assert.ok(lua.includes('Enum.Technology.Future'));
  assert.ok(lua.includes('FieldOfView = 28'));
  assert.ok(lua.includes('TweenInfo.new(0.45'));
  assert.ok(lua.includes('ParticleEmitter'));
});

test('buildScriptCombineBrief merges multiple source scripts with headers', () => {
  const brief = buildScriptCombineBrief(
    [
      { title: 'Rain Alley Betrayal', hookType: 'Cold Open', scriptText: 'Line one.' },
      { title: 'Magma Bridge Fall', hookType: 'In Medias Res', scriptText: 'Line two.' },
    ],
    'BloxCinema Originals'
  );
  assert.ok(brief.includes('Target Channel Profile: BloxCinema Originals'));
  assert.ok(brief.includes('Script 1: Rain Alley Betrayal'));
  assert.ok(brief.includes('Script 2: Magma Bridge Fall'));
});
