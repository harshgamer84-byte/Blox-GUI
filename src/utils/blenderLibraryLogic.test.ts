import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeGlbNormalizationScale,
  createCloudGlbSceneObject,
  filterBlenderAssets,
  formatAssetSizeKb,
  validateBlenderRepoPath,
} from './blenderLibraryLogic';
import {
  createInitialStageState,
  parseProjectFile,
  serializeProjectFile,
} from './sceneEditorLogic';
import type { BlenderLibraryAsset } from '../types/studio';

const SAMPLE_ASSETS: BlenderLibraryAsset[] = [
  {
    id: 'blender-vehicles-police-cruiser',
    name: 'Police Cruiser (Patrol)',
    category: 'vehicles',
    categoryLabel: 'Vehicles',
    pack: 'v4-city',
    tags: ['police', 'car', 'vehicle', 'chase'],
    repoPath: '06_city_vehicles/glb/police_cruiser.glb',
    sizeKb: 842.4,
  },
  {
    id: 'blender-weapons-katana',
    name: 'Crimson Katana',
    category: 'weapons',
    categoryLabel: 'Weapons & Gear',
    pack: 'v5-combat',
    tags: ['katana', 'blade', 'sword'],
    repoPath: '04_weapons/glb/crimson_katana.glb',
    sizeKb: 164.2,
  },
  {
    id: 'blender-town-snow-school',
    name: 'Snowy High School Exterior',
    category: 'buildings_sets',
    categoryLabel: 'Buildings & Sets',
    pack: 'v5.2-winter',
    tags: ['school', 'snow', 'building', 'town'],
    repoPath: '08_winter_never_ends_v5/buildings/school_exterior.glb',
    sizeKb: 2450,
  },
];

test('validateBlenderRepoPath accepts valid repo .glb paths and blocks traversal/non-glb inputs', () => {
  const valid = validateBlenderRepoPath(
    '08_winter_never_ends_v5/characters/glb/infantry_soldier.glb'
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.path, '08_winter_never_ends_v5/characters/glb/infantry_soldier.glb');
  }

  // Must reject path traversal, leading slash, non-glb, spaces, protocol URLs, empty
  const invalidCases = [
    '',
    '../secrets/model.glb',
    'a/../../etc/passwd.glb',
    '/08_winter/model.glb',
    '08_winter/readme.md',
    '08_winter/model.gltf',
    '08_winter/model.glb?foo=bar',
    'https://evil.example/model.glb',
    'folder//double_slash.glb',
    'folder\\windows_sep.glb',
    'folder/space name.glb',
  ];
  for (const bad of invalidCases) {
    const res = validateBlenderRepoPath(bad);
    assert.equal(res.ok, false, `Expected "${bad}" to be rejected`);
  }
});

test('filterBlenderAssets matches across name, categoryLabel, pack, and tags with category filtering', () => {
  assert.equal(filterBlenderAssets(SAMPLE_ASSETS, '', 'all').length, 3);
  assert.equal(filterBlenderAssets(SAMPLE_ASSETS, 'police', 'all').length, 1);
  assert.equal(filterBlenderAssets(SAMPLE_ASSETS, 'katana', 'all')[0].id, 'blender-weapons-katana');
  assert.equal(filterBlenderAssets(SAMPLE_ASSETS, 'snow school', 'all')[0].id, 'blender-town-snow-school');
  assert.equal(filterBlenderAssets(SAMPLE_ASSETS, '', 'vehicles').length, 1);
  assert.equal(filterBlenderAssets(SAMPLE_ASSETS, 'katana', 'vehicles').length, 0);
});

test('computeGlbNormalizationScale preserves realistic 4m-28m buildings and only scales extreme outliers', () => {
  // Normal characters (2.4m), vehicles (4.8m), buildings (12m), full towns (26m) keep 1:1 scale
  assert.equal(computeGlbNormalizationScale(2.4), 1);
  assert.equal(computeGlbNormalizationScale(4.8), 1);
  assert.equal(computeGlbNormalizationScale(12), 1);
  assert.equal(computeGlbNormalizationScale(26), 1);

  // Oversized (> 28m) scales down cleanly without shrinking below 4m
  const bigScale = computeGlbNormalizationScale(100);
  assert.ok(bigScale > 0 && bigScale * 100 >= 15);

  // Tiny (< 0.2m) scales up cleanly
  const tinyScale = computeGlbNormalizationScale(0.05);
  assert.ok(tinyScale > 1 && tinyScale * 0.05 >= 1.0);
});

test('createCloudGlbSceneObject preserves remoteRepoPath across .bloxforge.json save and load', () => {
  const stage = createInitialStageState([
    { id: 'char-kael', name: 'Kael', defaultExpression: 'determined', defaultPose: 'dramatic_turn' },
  ]);
  const cloudObj = createCloudGlbSceneObject(SAMPLE_ASSETS[0], stage.sceneObjects, 'obj-cloud-test');
  assert.equal(cloudObj.kind, 'glb');
  assert.equal(cloudObj.remoteRepoPath, SAMPLE_ASSETS[0].repoPath);
  assert.equal(cloudObj.assetId, `cloud-glb-${SAMPLE_ASSETS[0].id}`);

  const nextStage = { ...stage, sceneObjects: [...stage.sceneObjects, cloudObj] };
  const json = serializeProjectFile(nextStage, 'ch-bloxcinema');
  const parsed = parseProjectFile(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    const loaded = parsed.project.stageState.sceneObjects.find((o) => o.id === 'obj-cloud-test');
    assert.ok(loaded);
    assert.equal(loaded?.remoteRepoPath, SAMPLE_ASSETS[0].repoPath);
  }

  // Reject tampered remoteRepoPath in imported project JSON
  const tampered = json.replace(SAMPLE_ASSETS[0].repoPath, '../evil.glb');
  const badParsed = parseProjectFile(tampered);
  assert.equal(badParsed.ok, false);
});

test('formatAssetSizeKb formats KB and MB cleanly', () => {
  assert.equal(formatAssetSizeKb(164.2), '164 KB');
  assert.equal(formatAssetSizeKb(2450), '2.4 MB');
});
