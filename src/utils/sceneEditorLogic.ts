import type {
  BloxForgeProjectFile,
  CustomBoneOffsets,
  CustomPosePreset,
  ModularPropId,
  RobloxCharacterAsset,
  SceneHistoryState,
  SceneObject,
  StageState,
  Vec3Tuple,
} from '../types/studio';

export const MAX_HISTORY_STEPS = 30;

export const MODULAR_PROP_CATALOG: Array<{
  id: ModularPropId;
  label: string;
  category: string;
  defaultScale: Vec3Tuple;
}> = [
  { id: 'lantern', label: 'Brass Lantern', category: 'Hero Prop', defaultScale: [1, 1, 1] },
  { id: 'rifle', label: 'Tactical Rifle', category: 'Hero Prop', defaultScale: [1, 1, 1] },
  { id: 'binoculars', label: 'Field Binoculars', category: 'Hero Prop', defaultScale: [1, 1, 1] },
  { id: 'wooden_crate', label: 'Wooden Crate', category: 'Set Dressing', defaultScale: [1, 1, 1] },
  { id: 'pine_tree', label: 'Pine Tree', category: 'Foliage', defaultScale: [1, 1, 1] },
  { id: 'cabin', label: 'Timber Cabin', category: 'Architecture', defaultScale: [1, 1, 1] },
  { id: 'table', label: 'Timber Table', category: 'Furniture', defaultScale: [1, 1, 1] },
];

export function createDefaultSceneObjects(
  characters: Pick<
    RobloxCharacterAsset,
    'id' | 'name' | 'defaultExpression' | 'defaultPose'
  >[]
): SceneObject[] {
  const first = characters[0];
  const second = characters[1] ?? characters[0];

  const actorA: SceneObject = {
    id: 'obj-actor-kael',
    name: first?.name ?? 'Kael (Rain Protagonist)',
    kind: 'character',
    assetId: first?.id ?? 'char-kael',
    position: [-1.25, 0, 0.15],
    rotation: [0, Math.PI * 0.36, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
    expression: first?.defaultExpression ?? 'determined',
    pose: first?.defaultPose ?? 'dramatic_turn',
    hairWind: 0.78,
    lookX: 0.25,
    lookY: 0,
    mouthOpen: 0,
    autoBlink: true,
    customBoneOffsets: {},
  };

  const actorB: SceneObject = {
    id: 'obj-actor-vex',
    name: second?.name ?? 'Vex (Crimson Antagonist)',
    kind: 'character',
    assetId: second?.id ?? 'char-vex',
    position: [1.3, 0, -0.15],
    rotation: [0, -Math.PI * 0.38, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
    expression: second?.defaultExpression ?? 'smirk',
    pose: second?.defaultPose ?? 'idle_breath',
    hairWind: 0.65,
    lookX: -0.22,
    lookY: 0,
    mouthOpen: 0,
    autoBlink: true,
    customBoneOffsets: {},
  };

  const starterCrate: SceneObject = {
    id: 'obj-prop-crate-1',
    name: 'Wooden Crate',
    kind: 'prop',
    assetId: 'wooden_crate',
    position: [-2.6, 0, -1.6],
    rotation: [0, 0.42, 0],
    scale: [1, 1, 1],
    visible: true,
    locked: false,
  };

  return [actorA, actorB, starterCrate];
}

export function createInitialStageState(
  characters: Pick<
    RobloxCharacterAsset,
    'id' | 'name' | 'defaultExpression' | 'defaultPose'
  >[]
): StageState {
  const sceneObjects = createDefaultSceneObjects(characters);
  const firstActor = sceneObjects[0];
  return {
    characterId: firstActor.assetId,
    dioramaId: 'wet_alley',
    lightingPreset: 'storm_betrayal',
    expression: firstActor.expression ?? 'determined',
    pose: firstActor.pose ?? 'dramatic_turn',
    vfx: 'rain_storm',
    hairWind: firstActor.hairWind ?? 0.78,
    fov: 42,
    cameraPreset: 'hero',
    explodedView: 0,
    playing: true,
    sceneObjects,
    selectedObjectId: firstActor.id,
    gizmoMode: 'translate',
    snapEnabled: false,
  };
}

export function cloneStageState(state: StageState): StageState {
  return {
    ...state,
    sceneObjects: state.sceneObjects.map((obj) => ({
      ...obj,
      position: [...obj.position] as Vec3Tuple,
      rotation: [...obj.rotation] as Vec3Tuple,
      scale: [...obj.scale] as Vec3Tuple,
      customBoneOffsets: obj.customBoneOffsets ? { ...obj.customBoneOffsets } : undefined,
    })),
  };
}

export function createHistory(initial: StageState): SceneHistoryState {
  return {
    past: [],
    present: cloneStageState(initial),
    future: [],
  };
}

export function pushHistory(
  history: SceneHistoryState,
  nextPresent: StageState,
  maxSteps = MAX_HISTORY_STEPS
): SceneHistoryState {
  const nextPast = [...history.past, cloneStageState(history.present)];
  const trimmedPast =
    nextPast.length > maxSteps ? nextPast.slice(nextPast.length - maxSteps) : nextPast;
  return {
    past: trimmedPast,
    present: cloneStageState(nextPresent),
    future: [],
  };
}

/**
 * Commit a single undo checkpoint captured before a continuous slider drag,
 * so live scrubbing updates `present` at 60fps while producing exactly 1 undo step on pointerUp.
 */
export function commitSnapshotToHistory(
  history: SceneHistoryState,
  preDragSnapshot: StageState,
  maxSteps = MAX_HISTORY_STEPS
): SceneHistoryState {
  if (JSON.stringify(preDragSnapshot) === JSON.stringify(history.present)) {
    return history;
  }
  const nextPast = [...history.past, cloneStageState(preDragSnapshot)];
  const trimmedPast =
    nextPast.length > maxSteps ? nextPast.slice(nextPast.length - maxSteps) : nextPast;
  return {
    past: trimmedPast,
    present: history.present,
    future: [],
  };
}

export function undoHistory(history: SceneHistoryState): SceneHistoryState {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  const remainingPast = history.past.slice(0, -1);
  return {
    past: remainingPast,
    present: cloneStageState(previous),
    future: [cloneStageState(history.present), ...history.future].slice(0, MAX_HISTORY_STEPS),
  };
}

export function redoHistory(history: SceneHistoryState): SceneHistoryState {
  if (history.future.length === 0) return history;
  const [next, ...remainingFuture] = history.future;
  return {
    past: [...history.past, cloneStageState(history.present)].slice(-MAX_HISTORY_STEPS),
    present: cloneStageState(next),
    future: remainingFuture,
  };
}

/**
 * Deterministic natural eye-blink curve (0 = open, 1 = fully closed).
 * Period varies between 2.8s and 4.2s per character seed, with a crisp ~66ms close,
 * ~22ms closed hold, and ~66ms open (2-frame close / 2-frame open at 30fps).
 */
export function computeNaturalBlinkAmount(
  timeSec: number,
  seedOffset: number,
  enabled: boolean
): number {
  if (!enabled || !Number.isFinite(timeSec) || timeSec < 0) return 0;
  const hash = Math.abs(Math.sin(seedOffset * 19.73 + 1.37) * 43758.5453) % 1;
  const period = 2.8 + hash * 1.4; // 2.8s .. 4.2s
  const phaseOffset = hash * 1.9;
  const localT = (timeSec + phaseOffset) % period;

  const blinkStart = period - 0.16;
  if (localT < blinkStart) return 0;

  const dt = localT - blinkStart;
  const closeDur = 0.065;
  const holdDur = 0.03;
  const openDur = 0.065;

  if (dt < closeDur) {
    return Math.min(1, Math.max(0, dt / closeDur));
  }
  if (dt < closeDur + holdDur) {
    return 1;
  }
  if (dt < closeDur + holdDur + openDur) {
    return Math.min(1, Math.max(0, 1 - (dt - closeDur - holdDur) / openDur));
  }
  return 0;
}

export function createCustomPosePreset(
  name: string,
  obj: SceneObject,
  id?: string
): CustomPosePreset {
  const cleanName = name.trim() || 'Custom Pose';
  const bones: CustomBoneOffsets = obj.customBoneOffsets
    ? { ...obj.customBoneOffsets }
    : {};
  return {
    id: id ?? `pose-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    name: cleanName,
    bones,
    expression: obj.expression,
    lookX: obj.lookX ?? 0,
    lookY: obj.lookY ?? 0,
    mouthOpen: obj.mouthOpen ?? 0,
  };
}

export function resetCharacterPosePatch(): Partial<SceneObject> {
  return {
    customBoneOffsets: {},
    lookX: 0,
    lookY: 0,
    mouthOpen: 0,
  };
}

export function computeNextSpawnPosition(existing: SceneObject[]): Vec3Tuple {
  const minClearance = 2.1;
  for (let attempt = 0; attempt < 24; attempt++) {
    const ring = Math.floor(attempt / 6);
    const radius = 2.4 + ring * 1.35;
    const angle = (attempt % 6) * ((Math.PI * 2) / 6) - Math.PI * 0.72 + ring * 0.35;
    const x = Number((Math.cos(angle) * radius).toFixed(2));
    const z = Number((Math.sin(angle) * radius * 0.82).toFixed(2));
    const clear = existing.every((o) => {
      const dx = o.position[0] - x;
      const dz = o.position[2] - z;
      return Math.hypot(dx, dz) >= minClearance;
    });
    if (clear) {
      return [x, 0, z];
    }
  }
  return [Number((2.8 + existing.length * 0.5).toFixed(2)), 0, -2.4];
}

export function addSceneObject(
  state: StageState,
  newObject: SceneObject
): StageState {
  const nextObjects = [...state.sceneObjects, newObject];
  return {
    ...state,
    sceneObjects: nextObjects,
    selectedObjectId: newObject.id,
    characterId:
      newObject.kind === 'character' ? newObject.assetId : state.characterId,
    expression:
      newObject.kind === 'character' && newObject.expression
        ? newObject.expression
        : state.expression,
    pose:
      newObject.kind === 'character' && newObject.pose
        ? newObject.pose
        : state.pose,
    hairWind:
      newObject.kind === 'character' && typeof newObject.hairWind === 'number'
        ? newObject.hairWind
        : state.hairWind,
  };
}

export function updateSceneObject(
  state: StageState,
  objectId: string,
  patch: Partial<SceneObject>,
  options?: { allowWhenLocked?: boolean; replaceBones?: boolean }
): StageState {
  const target = state.sceneObjects.find((o) => o.id === objectId);
  if (!target) return state;

  const isOnlyMetaToggle =
    Object.keys(patch).every((k) => k === 'locked' || k === 'visible' || k === 'name');
  if (target.locked && !options?.allowWhenLocked && !isOnlyMetaToggle) {
    return state;
  }

  const nextObjects = state.sceneObjects.map((o) => {
    if (o.id !== objectId) return o;
    let nextBones = o.customBoneOffsets;
    if (patch.customBoneOffsets !== undefined) {
      const isEmptyReset = Object.keys(patch.customBoneOffsets).length === 0;
      nextBones =
        options?.replaceBones || isEmptyReset
          ? { ...patch.customBoneOffsets }
          : { ...(o.customBoneOffsets ?? {}), ...patch.customBoneOffsets };
    }
    return {
      ...o,
      ...patch,
      customBoneOffsets: nextBones,
    };
  });

  const updated = nextObjects.find((o) => o.id === objectId);
  const isSelectedChar =
    updated && updated.id === state.selectedObjectId && updated.kind === 'character';

  return {
    ...state,
    sceneObjects: nextObjects,
    characterId: isSelectedChar ? updated.assetId : state.characterId,
    expression:
      isSelectedChar && updated.expression ? updated.expression : state.expression,
    pose: isSelectedChar && updated.pose ? updated.pose : state.pose,
    hairWind:
      isSelectedChar && typeof updated.hairWind === 'number'
        ? updated.hairWind
        : state.hairWind,
  };
}

export function duplicateSceneObject(
  state: StageState,
  objectId: string,
  newId: string
): StageState {
  const source = state.sceneObjects.find((o) => o.id === objectId);
  if (!source) return state;

  const copy: SceneObject = {
    ...source,
    id: newId,
    name: `${source.name} Copy`,
    locked: false,
    position: [
      Number((source.position[0] + 0.85).toFixed(2)),
      source.position[1],
      Number((source.position[2] + 0.55).toFixed(2)),
    ],
    rotation: [...source.rotation] as Vec3Tuple,
    scale: [...source.scale] as Vec3Tuple,
    customBoneOffsets: source.customBoneOffsets
      ? { ...source.customBoneOffsets }
      : undefined,
  };

  return addSceneObject(state, copy);
}

export function removeSceneObject(state: StageState, objectId: string): StageState {
  const target = state.sceneObjects.find((o) => o.id === objectId);
  if (!target || target.locked) return state;

  const nextObjects = state.sceneObjects.filter((o) => o.id !== objectId);
  const nextSelectedId =
    state.selectedObjectId === objectId
      ? nextObjects[0]?.id ?? null
      : state.selectedObjectId;
  const nextSelected = nextObjects.find((o) => o.id === nextSelectedId);

  return {
    ...state,
    sceneObjects: nextObjects,
    selectedObjectId: nextSelectedId,
    characterId:
      nextSelected?.kind === 'character'
        ? nextSelected.assetId
        : nextObjects.find((o) => o.kind === 'character')?.assetId ?? state.characterId,
  };
}

/**
 * Bridges legacy single-character patches (from ChannelsView / AssetVaultView)
 * cleanly onto the multi-object SceneGraph so all existing tabs work seamlessly.
 */
export function applyStagePatchToScene(
  state: StageState,
  patch: Partial<StageState>,
  characters: Pick<
    RobloxCharacterAsset,
    'id' | 'name' | 'defaultExpression' | 'defaultPose'
  >[]
): StageState {
  // If caller already supplied sceneObjects directly, just merge
  if (patch.sceneObjects) {
    return { ...state, ...patch };
  }

  let next: StageState = { ...state, ...patch };

  // Handle characterId selection/spawning from Asset Vault or Channels
  if (patch.characterId) {
    const existing = next.sceneObjects.find(
      (o) => o.kind === 'character' && o.assetId === patch.characterId
    );
    if (existing) {
      next = {
        ...next,
        selectedObjectId: existing.id,
        sceneObjects: next.sceneObjects.map((o) =>
          o.id === existing.id
            ? {
                ...o,
                expression: patch.expression ?? o.expression,
                pose: patch.pose ?? o.pose,
                hairWind: patch.hairWind ?? o.hairWind,
              }
            : o
        ),
      };
    } else {
      const charSpec = characters.find((c) => c.id === patch.characterId);
      const spawnPos = computeNextSpawnPosition(next.sceneObjects);
      const newObj: SceneObject = {
        id: `obj-char-${patch.characterId}-${Date.now().toString(36)}`,
        name: charSpec?.name ?? patch.characterId,
        kind: 'character',
        assetId: patch.characterId,
        position: spawnPos,
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        visible: true,
        locked: false,
        expression: patch.expression ?? charSpec?.defaultExpression ?? 'neutral',
        pose: patch.pose ?? charSpec?.defaultPose ?? 'idle_breath',
        hairWind: patch.hairWind ?? 0.55,
        customBoneOffsets: {},
      };
      next = addSceneObject(next, newObj);
    }
    return next;
  }

  // If expression/pose/hairWind changed directly, apply to selected character (or first character)
  if (
    patch.expression !== undefined ||
    patch.pose !== undefined ||
    patch.hairWind !== undefined
  ) {
    const selected = next.sceneObjects.find((o) => o.id === next.selectedObjectId);
    const targetChar =
      selected?.kind === 'character'
        ? selected
        : next.sceneObjects.find((o) => o.kind === 'character');
    if (targetChar) {
      next = updateSceneObject(next, targetChar.id, {
        ...(patch.expression !== undefined ? { expression: patch.expression } : {}),
        ...(patch.pose !== undefined ? { pose: patch.pose } : {}),
        ...(patch.hairWind !== undefined ? { hairWind: patch.hairWind } : {}),
      });
    }
  }

  return next;
}

export function serializeProjectFile(
  stageState: StageState,
  selectedChannelId: string,
  timeline?: BloxForgeProjectFile['timeline']
): string {
  const payload: BloxForgeProjectFile = {
    schemaVersion: 1,
    app: 'BloxForge Studio',
    exportedAt: new Date().toISOString(),
    selectedChannelId,
    stageState: cloneStageState(stageState),
    ...(timeline ? { timeline } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

function isVec3Tuple(v: unknown): v is Vec3Tuple {
  return (
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

export function parseProjectFile(
  rawJson: string
): { ok: true; project: BloxForgeProjectFile } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'File is not valid JSON.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Project file must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.app !== 'BloxForge Studio' || obj.schemaVersion !== 1) {
    return {
      ok: false,
      error: 'Unsupported project format. Expected a BloxForge Studio v1 (.bloxforge.json) file.',
    };
  }

  const stage = obj.stageState as Record<string, unknown> | undefined;
  if (!stage || typeof stage !== 'object' || !Array.isArray(stage.sceneObjects)) {
    return { ok: false, error: 'Project file is missing a valid stageState.sceneObjects array.' };
  }

  for (const item of stage.sceneObjects) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'One or more sceneObjects entries are malformed.' };
    }
    const so = item as Record<string, unknown>;
    if (
      typeof so.id !== 'string' ||
      typeof so.name !== 'string' ||
      !['character', 'prop', 'glb'].includes(String(so.kind)) ||
      typeof so.assetId !== 'string' ||
      !isVec3Tuple(so.position) ||
      !isVec3Tuple(so.rotation) ||
      !isVec3Tuple(so.scale)
    ) {
      return {
        ok: false,
        error: `Scene object "${String(so.name ?? so.id ?? 'unknown')}" has invalid transform or metadata.`,
      };
    }
    if (so.remoteRepoPath !== undefined) {
      if (
        typeof so.remoteRepoPath !== 'string' ||
        so.remoteRepoPath.startsWith('/') ||
        so.remoteRepoPath.includes('..') ||
        !so.remoteRepoPath.endsWith('.glb') ||
        !/^[a-zA-Z0-9._/-]+$/.test(so.remoteRepoPath)
      ) {
        return {
          ok: false,
          error: `Scene object "${String(so.name)}" has an invalid cloud Blender repo path.`,
        };
      }
    }
  }

  return { ok: true, project: parsed as BloxForgeProjectFile };
}
