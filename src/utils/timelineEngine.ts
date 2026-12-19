import type {
  CameraEffectId,
  CaptionCue,
  CharacterActingKeyframe,
  CustomBoneOffsets,
  ExpressionId,
  LightingPresetId,
  LightingTimelineKeyframe,
  PoseMotionId,
  SceneObject,
  ShotClip,
  TimelineEasing,
  TimelineFps,
  TimelineProject,
  Vec3Tuple,
  VfxTimelineClip,
  VfxTypeId,
} from '../types/studio';
import { kelvinToRgb, LIGHTING_RIG_PRESETS } from './studioLogic';

export const MIN_TIMELINE_DURATION_SEC = 5;
export const MAX_TIMELINE_DURATION_SEC = 180;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

/**
 * Shortest-path angular interpolation in radians so characters never spin 350deg unnecessarily.
 */
export function lerpAngle(a: number, b: number, t: number): number {
  const twoPi = Math.PI * 2;
  let diff = ((b - a + Math.PI) % twoPi) - Math.PI;
  if (diff < -Math.PI) diff += twoPi;
  return a + diff * t;
}

export function applyEasing(rawT: number, easing: TimelineEasing): number {
  const t = clamp(rawT, 0, 1);
  switch (easing) {
    case 'linear':
      return t;
    case 'easeInOut':
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case 'easeOutExpo':
      return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
    case 'step':
      return t >= 1 ? 1 : 0;
  }
}

export function formatTimecode(
  timeSec: number,
  fps: TimelineFps
): { smpte: string; frame: number } {
  const safeSec = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);
  const totalFrames = Math.round(safeSec * fps);
  const frameInSec = totalFrames % fps;
  const totalWholeSec = Math.floor(totalFrames / fps);
  const mins = Math.floor(totalWholeSec / 60);
  const secs = totalWholeSec % 60;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return {
    smpte: `${pad2(mins)}:${pad2(secs)}.${pad2(frameInSec)}`,
    frame: totalFrames,
  };
}

export function stepFrames(
  currentSec: number,
  deltaFrames: number,
  fps: TimelineFps,
  durationSec: number
): number {
  const frameIndex = Math.round(currentSec * fps) + deltaFrames;
  const nextSec = frameIndex / fps;
  return Number(clamp(nextSec, 0, durationSec).toFixed(4));
}

export interface EvaluatedCameraState {
  shotId: string;
  label: string;
  pos: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
  effect: CameraEffectId;
}

/**
 * Evaluate the active camera shot clip at `timeSec`, including easing and cinematic camera effects:
 * - handheld_shake: organic multi-harmonic camera operator tremor
 * - whip_zoom: punchy mid-clip focal length surge and settle
 * - hitchcock_dolly_zoom: counter-dollies distance inversely with tan(fov/2) to preserve subject framing
 */
export function evaluateCameraAtTime(
  shots: ShotClip[],
  timeSec: number
): EvaluatedCameraState | null {
  if (shots.length === 0) return null;
  const sorted = [...shots].sort((a, b) => a.startSec - b.startSec);

  let active = sorted.find((s) => timeSec >= s.startSec && timeSec <= s.endSec);
  if (!active) {
    // Hold last finished shot if between clips, or first shot if before start
    const prior = [...sorted].reverse().find((s) => timeSec > s.endSec);
    active = prior ?? sorted[0];
  }

  const span = Math.max(0.001, active.endSec - active.startSec);
  const rawProgress = clamp((timeSec - active.startSec) / span, 0, 1);
  const eased = applyEasing(rawProgress, active.easing);

  const pos = lerpVec3(active.startPos, active.endPos, eased);
  const target = lerpVec3(active.startTarget, active.endTarget, eased);
  let fov = lerp(active.startFov, active.endFov, eased);

  if (active.cameraEffect === 'handheld_shake') {
    const shakeX = Math.sin(timeSec * 17.3) * 0.045 + Math.cos(timeSec * 31.1) * 0.022;
    const shakeY = Math.cos(timeSec * 13.7) * 0.04 + Math.sin(timeSec * 27.9) * 0.018;
    const shakeZ = Math.sin(timeSec * 11.4) * 0.02;
    pos[0] += shakeX;
    pos[1] += shakeY;
    pos[2] += shakeZ;
    target[0] += shakeX * 0.35;
    target[1] += shakeY * 0.35;
  } else if (active.cameraEffect === 'whip_zoom') {
    // Sharp bell-curve zoom punch peaking around 45% of shot
    const bell = Math.exp(-Math.pow((rawProgress - 0.45) / 0.14, 2));
    fov = clamp(fov - bell * 16, 18, 95);
    const kick = bell * 0.06;
    pos[1] += Math.sin(timeSec * 24) * kick;
  } else if (active.cameraEffect === 'hitchcock_dolly_zoom') {
    // Vertigo counter-dolly: keep frustum height at target constant as FOV widens/narrows
    const startFovRad = (clamp(active.startFov, 18, 95) * Math.PI) / 180;
    const currFovRad = (clamp(fov, 18, 95) * Math.PI) / 180;
    const dx = active.startPos[0] - active.startTarget[0];
    const dy = active.startPos[1] - active.startTarget[1];
    const dz = active.startPos[2] - active.startTarget[2];
    const baseDist = Math.max(0.5, Math.hypot(dx, dy, dz));
    const frustumHalfHeight = baseDist * Math.tan(startFovRad * 0.5);
    const desiredDist = clamp(frustumHalfHeight / Math.tan(currFovRad * 0.5), 1.4, 22);

    const curDx = pos[0] - target[0];
    const curDy = pos[1] - target[1];
    const curDz = pos[2] - target[2];
    const curLen = Math.max(0.001, Math.hypot(curDx, curDy, curDz));
    pos[0] = target[0] + (curDx / curLen) * desiredDist;
    pos[1] = target[1] + (curDy / curLen) * desiredDist;
    pos[2] = target[2] + (curDz / curLen) * desiredDist;
  }

  return {
    shotId: active.id,
    label: active.label,
    pos,
    target,
    fov: clamp(fov, 16, 100),
    effect: active.cameraEffect,
  };
}

export interface EvaluatedCharacterState {
  objectId: string;
  position: Vec3Tuple;
  rotationY: number;
  pose: PoseMotionId;
  expression: ExpressionId;
  lookX: number;
  lookY: number;
  blink: number;
  customBoneOffsets: CustomBoneOffsets;
}

const BONE_KEYS: Array<keyof CustomBoneOffsets> = [
  'headPitch',
  'headYaw',
  'headRoll',
  'waistPitch',
  'waistYaw',
  'leftShoulderPitch',
  'leftShoulderRoll',
  'leftElbowBend',
  'rightShoulderPitch',
  'rightShoulderRoll',
  'rightElbowBend',
  'leftHipPitch',
  'leftKneeBend',
  'rightHipPitch',
  'rightKneeBend',
];

function lerpBoneOffsets(
  a: CustomBoneOffsets,
  b: CustomBoneOffsets,
  t: number
): CustomBoneOffsets {
  const out: CustomBoneOffsets = {};
  for (const key of BONE_KEYS) {
    const va = a[key] ?? 0;
    const vb = b[key] ?? 0;
    if (va !== 0 || vb !== 0) {
      out[key] = lerp(va, vb, t);
    }
  }
  return out;
}

/**
 * Evaluate a character's animated acting state at `timeSec`.
 * Smoothly interpolates position, rotationY, gaze (lookX/Y), blink, and all R15 bone offsets.
 * Expression respects 1-frame snap (`expressionSnap`): snaps sharply within 1 frame of the incoming keyframe
 * (or switches cleanly at the midpoint when `expressionSnap` is false).
 */
export function evaluateCharacterAtTime(
  keyframes: CharacterActingKeyframe[],
  objectId: string,
  timeSec: number,
  fps: TimelineFps
): EvaluatedCharacterState | null {
  const list = keyframes
    .filter((k) => k.objectId === objectId)
    .sort((a, b) => a.timeSec - b.timeSec);
  if (list.length === 0) return null;

  if (timeSec <= list[0].timeSec) {
    const first = list[0];
    return {
      objectId,
      position: [...first.position] as Vec3Tuple,
      rotationY: first.rotationY,
      pose: first.pose,
      expression: first.expression,
      lookX: first.lookX,
      lookY: first.lookY,
      blink: first.blink,
      customBoneOffsets: { ...first.customBoneOffsets },
    };
  }

  const last = list[list.length - 1];
  if (timeSec >= last.timeSec) {
    return {
      objectId,
      position: [...last.position] as Vec3Tuple,
      rotationY: last.rotationY,
      pose: last.pose,
      expression: last.expression,
      lookX: last.lookX,
      lookY: last.lookY,
      blink: last.blink,
      customBoneOffsets: { ...last.customBoneOffsets },
    };
  }

  let prev = list[0];
  let next = list[1];
  for (let i = 0; i < list.length - 1; i++) {
    if (timeSec >= list[i].timeSec && timeSec <= list[i + 1].timeSec) {
      prev = list[i];
      next = list[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.timeSec - prev.timeSec);
  const rawT = clamp((timeSec - prev.timeSec) / span, 0, 1);
  const smoothT = applyEasing(rawT, 'easeInOut');
  const oneFrameSec = 1 / fps;

  // Expression snap: if next.expressionSnap is true, hold `prev.expression` until 1 frame before `next.timeSec`
  const expression: ExpressionId = next.expressionSnap
    ? timeSec >= next.timeSec - oneFrameSec * 0.5
      ? next.expression
      : prev.expression
    : rawT >= 0.5
      ? next.expression
      : prev.expression;

  const pose: PoseMotionId = rawT >= 0.99 ? next.pose : prev.pose;

  return {
    objectId,
    position: lerpVec3(prev.position, next.position, smoothT),
    rotationY: lerpAngle(prev.rotationY, next.rotationY, smoothT),
    pose,
    expression,
    lookX: lerp(prev.lookX, next.lookX, smoothT),
    lookY: lerp(prev.lookY, next.lookY, smoothT),
    blink: clamp(lerp(prev.blink, next.blink, rawT), 0, 1),
    customBoneOffsets: lerpBoneOffsets(
      prev.customBoneOffsets,
      next.customBoneOffsets,
      smoothT
    ),
  };
}

export interface EvaluatedLightingState {
  lightingPreset: LightingPresetId;
  kelvin: number;
  exposure: number;
  fogDensity: number;
  keyColorRgb: [number, number, number];
  keyIntensity: number;
  keyPosition: Vec3Tuple;
  hemiSkyHex: string;
  hemiGroundHex: string;
  hemiIntensity: number;
  rimColorHex: string;
  rimIntensity: number;
  bgHex: string;
  blendFromPreset?: LightingPresetId;
  blendAlpha: number;
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return [1, 1, 1];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function rgbTupleToHex(rgb: [number, number, number]): string {
  const toHex = (c: number) =>
    Math.round(clamp(c, 0, 1) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`;
}

function lerpHex(aHex: string, bHex: string, t: number): string {
  const a = hexToRgbTuple(aHex);
  const b = hexToRgbTuple(bHex);
  return rgbTupleToHex([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
}

/**
 * Evaluate the lighting track at `timeSec`, smoothly transitioning over `kf.transitionMs`
 * starting at `kf.timeSec` (e.g. a crisp 450ms storm shift or a lush 3000ms golden dawn shift).
 */
export function evaluateLightingAtTime(
  keyframes: LightingTimelineKeyframe[],
  timeSec: number
): EvaluatedLightingState | null {
  if (keyframes.length === 0) return null;
  const sorted = [...keyframes].sort((a, b) => a.timeSec - b.timeSec);

  // Find latest keyframe whose timeSec <= timeSec
  let activeIdx = 0;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].timeSec <= timeSec) {
      activeIdx = i;
    } else {
      break;
    }
  }

  const curr = sorted[activeIdx];
  const prev = activeIdx > 0 ? sorted[activeIdx - 1] : curr;
  const currRig = LIGHTING_RIG_PRESETS[curr.lightingPreset];
  const prevRig = LIGHTING_RIG_PRESETS[prev.lightingPreset];

  const transSec = Math.max(0.01, curr.transitionMs / 1000);
  const rawAlpha =
    activeIdx === 0 || timeSec < curr.timeSec
      ? 1
      : clamp((timeSec - curr.timeSec) / transSec, 0, 1);
  const alpha = applyEasing(rawAlpha, 'easeInOut');

  const kelvin = lerp(prev.kelvin, curr.kelvin, alpha);
  const exposure = lerp(prev.exposure, curr.exposure, alpha);
  const fogDensity = lerp(prev.fogDensity, curr.fogDensity, alpha);

  // Blend physical Kelvin tint with preset key color so both Kelvin slider and preset mood read richly
  const kelvinRgb = kelvinToRgb(kelvin);
  const presetKeyRgb = hexToRgbTuple(lerpHex(prevRig.keyColorHex, currRig.keyColorHex, alpha));
  const keyColorRgb: [number, number, number] = [
    lerp(presetKeyRgb[0], kelvinRgb.r, 0.55),
    lerp(presetKeyRgb[1], kelvinRgb.g, 0.55),
    lerp(presetKeyRgb[2], kelvinRgb.b, 0.55),
  ];

  return {
    lightingPreset: curr.lightingPreset,
    kelvin,
    exposure,
    fogDensity,
    keyColorRgb,
    keyIntensity: lerp(prevRig.keyIntensity, currRig.keyIntensity, alpha),
    keyPosition: lerpVec3(prevRig.keyPosition, currRig.keyPosition, alpha),
    hemiSkyHex: lerpHex(prevRig.hemiSkyHex, currRig.hemiSkyHex, alpha),
    hemiGroundHex: lerpHex(prevRig.hemiGroundHex, currRig.hemiGroundHex, alpha),
    hemiIntensity: lerp(prevRig.hemiIntensity, currRig.hemiIntensity, alpha),
    rimColorHex: lerpHex(prevRig.rimColorHex, currRig.rimColorHex, alpha),
    rimIntensity: lerp(prevRig.rimIntensity, currRig.rimIntensity, alpha),
    bgHex: lerpHex(prevRig.bgHex, currRig.bgHex, alpha),
    blendFromPreset: activeIdx > 0 ? prev.lightingPreset : undefined,
    blendAlpha: alpha,
  };
}

export interface EvaluatedVfxState {
  clipId: string | null;
  vfxType: VfxTypeId;
  intensity: number;
  origin: Vec3Tuple;
}

export function evaluateVfxAtTime(
  clips: VfxTimelineClip[],
  timeSec: number
): EvaluatedVfxState {
  // Latest overlapping clip takes priority
  const active = [...clips]
    .reverse()
    .find((c) => timeSec >= c.startSec && timeSec <= c.endSec);
  if (!active) {
    return {
      clipId: null,
      vfxType: 'none',
      intensity: 1,
      origin: [0, 0, 0],
    };
  }
  return {
    clipId: active.id,
    vfxType: active.vfxType,
    intensity: clamp(active.intensity, 0.2, 2.5),
    origin: [...active.origin] as Vec3Tuple,
  };
}

export function evaluateCaptionAtTime(
  cues: CaptionCue[],
  timeSec: number
): CaptionCue | null {
  const active = [...cues]
    .reverse()
    .find((c) => timeSec >= c.startSec && timeSec <= c.endSec);
  return active ?? null;
}

/**
 * Generates a ready-to-play 3-shot starter story sequence wired to the current characters
 * so users can press Space / Timeline Mode immediately and experience a cinematic multi-track edit.
 */
export function createStarterTimelineProject(
  sceneObjects: SceneObject[]
): TimelineProject {
  const chars = sceneObjects.filter((o) => o.kind === 'character');
  const actorA = chars[0];
  const actorB = chars[1] ?? chars[0];
  const actorAId = actorA?.id ?? 'obj-actor-kael';
  const actorBId = actorB?.id ?? 'obj-actor-vex';
  const actorAPos: Vec3Tuple = actorA ? [...actorA.position] : [-1.25, 0, 0.15];
  const actorBPos: Vec3Tuple = actorB ? [...actorB.position] : [1.3, 0, -0.15];

  return {
    fps: 24,
    durationSec: 30,
    currentTimeSec: 0,
    timelineMode: false,
    shots: [
      {
        id: 'shot-1-establishing',
        label: 'Shot 1 · Rain Establishing',
        startSec: 0,
        endSec: 6,
        startPos: [0.4, 2.75, 7.1],
        startTarget: [0, 1.35, 0],
        startFov: 44,
        endPos: [0.1, 2.35, 5.4],
        endTarget: [-0.25, 1.45, 0.05],
        endFov: 38,
        easing: 'easeInOut',
        cameraEffect: 'handheld_shake',
      },
      {
        id: 'shot-2-betrayal-dolly',
        label: 'Shot 2 · Betrayal Vertigo',
        startSec: 6,
        endSec: 12,
        startPos: [0.35, 2.48, 4.65],
        startTarget: [0.05, 2.05, 0.0],
        startFov: 36,
        endPos: [0.15, 2.42, 4.45],
        endTarget: [0.05, 2.05, 0.0],
        endFov: 52,
        easing: 'easeOutExpo',
        cameraEffect: 'hitchcock_dolly_zoom',
      },
      {
        id: 'shot-3-dawn-reveal',
        label: 'Shot 3 · Dawn Whip Reveal',
        startSec: 12,
        endSec: 20,
        startPos: [2.2, 1.35, 3.8],
        startTarget: [0.6, 1.8, -0.1],
        startFov: 46,
        endPos: [-2.4, 2.2, 5.2],
        endTarget: [0, 1.55, 0],
        endFov: 36,
        easing: 'easeInOut',
        cameraEffect: 'whip_zoom',
      },
    ],
    characterKeyframes: [
      {
        id: 'ckf-a-0',
        objectId: actorAId,
        timeSec: 0,
        position: actorAPos,
        rotationY: Math.PI * 0.36,
        pose: 'dramatic_turn',
        expression: 'determined',
        expressionSnap: true,
        lookX: 0.25,
        lookY: 0,
        blink: 0,
        customBoneOffsets: {
          headYaw: 0.12,
          rightShoulderPitch: -0.45,
          rightElbowBend: 0.75,
        },
      },
      {
        id: 'ckf-a-6',
        objectId: actorAId,
        timeSec: 6.2,
        position: [actorAPos[0] + 0.35, actorAPos[1], actorAPos[2] + 0.1],
        rotationY: Math.PI * 0.42,
        pose: 'fear_recoil',
        expression: 'shocked',
        expressionSnap: true,
        lookX: 0.32,
        lookY: 0.08,
        blink: 0,
        customBoneOffsets: {
          headPitch: -0.14,
          waistPitch: -0.18,
          rightShoulderPitch: -0.95,
          rightElbowBend: 1.15,
          leftShoulderPitch: -0.75,
          leftElbowBend: 0.9,
        },
      },
      {
        id: 'ckf-a-12',
        objectId: actorAId,
        timeSec: 12.2,
        position: [actorAPos[0] + 0.1, actorAPos[1], actorAPos[2]],
        rotationY: Math.PI * 0.38,
        pose: 'victory_fist',
        expression: 'furious',
        expressionSnap: true,
        lookX: 0.18,
        lookY: -0.05,
        blink: 0,
        customBoneOffsets: {
          headPitch: 0.1,
          waistPitch: 0.16,
          rightShoulderPitch: -1.3,
          rightElbowBend: 0.95,
        },
      },
      ...(actorBId !== actorAId
        ? [
            {
              id: 'ckf-b-0',
              objectId: actorBId,
              timeSec: 0,
              position: actorBPos,
              rotationY: -Math.PI * 0.38,
              pose: 'idle_breath' as PoseMotionId,
              expression: 'smirk' as ExpressionId,
              expressionSnap: true,
              lookX: -0.22,
              lookY: 0,
              blink: 0,
              customBoneOffsets: {
                headYaw: -0.14,
              },
            },
            {
              id: 'ckf-b-7',
              objectId: actorBId,
              timeSec: 7.0,
              position: [actorBPos[0] - 0.4, actorBPos[1], actorBPos[2] + 0.15] as Vec3Tuple,
              rotationY: -Math.PI * 0.44,
              pose: 'dramatic_turn' as PoseMotionId,
              expression: 'furious' as ExpressionId,
              expressionSnap: true,
              lookX: -0.3,
              lookY: -0.06,
              blink: 0,
              customBoneOffsets: {
                waistPitch: 0.18,
                leftShoulderPitch: -1.1,
                leftElbowBend: 0.85,
              },
            },
          ]
        : []),
    ],
    lightingKeyframes: [
      {
        id: 'lkf-0-storm',
        timeSec: 0,
        lightingPreset: 'storm_betrayal',
        kelvin: 5600,
        exposure: 1.05,
        fogDensity: 0.048,
        transitionMs: 450,
      },
      {
        id: 'lkf-6-crimson',
        timeSec: 6.0,
        lightingPreset: 'crimson_climax',
        kelvin: 2900,
        exposure: 1.24,
        fogDensity: 0.036,
        transitionMs: 450,
      },
      {
        id: 'lkf-13-dawn',
        timeSec: 13.0,
        lightingPreset: 'golden_hour',
        kelvin: 3800,
        exposure: 1.28,
        fogDensity: 0.022,
        transitionMs: 3000,
      },
    ],
    vfxClips: [
      {
        id: 'vfx-1-rain',
        label: 'Alley Storm Rain',
        startSec: 0,
        endSec: 6.2,
        vfxType: 'rain_storm',
        intensity: 1.15,
        origin: [0, 0, 0],
      },
      {
        id: 'vfx-2-embers',
        label: 'Crimson Ember Surge',
        startSec: 6.0,
        endSec: 13.5,
        vfxType: 'fire_embers',
        intensity: 1.45,
        origin: [0.2, 0.2, 0],
      },
      {
        id: 'vfx-3-smoke',
        label: 'Aftermath Drift',
        startSec: 13.5,
        endSec: 20.0,
        vfxType: 'gas_smoke',
        intensity: 0.85,
        origin: [-0.4, 0, 0.2],
      },
    ],
    captionCues: [
      {
        id: 'cap-1',
        startSec: 0.5,
        endSec: 5.6,
        speaker: 'KAEL',
        text: 'You told the squad the bridge was clear… why is the lantern dead?',
        accentColor: '#38BDF8',
        chapterBadge: 'ACT I · THE RAIN BETRAYAL',
      },
      {
        id: 'cap-2',
        startSec: 6.2,
        endSec: 11.8,
        speaker: 'VEX',
        text: 'Because nobody leaves this alley with the vault key.',
        accentColor: '#F43F5E',
        chapterBadge: 'ACT II · CRIMSON TURN',
      },
      {
        id: 'cap-3',
        startSec: 12.6,
        endSec: 19.2,
        speaker: 'KAEL',
        text: 'Then watch what happens when the dawn breaks.',
        accentColor: '#F59E0B',
        chapterBadge: 'ACT III · GOLDEN REVEAL',
      },
    ],
  };
}

export function normalizeTimelineProject(
  raw: Partial<TimelineProject> | undefined,
  sceneObjects: SceneObject[]
): TimelineProject {
  const starter = createStarterTimelineProject(sceneObjects);
  if (!raw || typeof raw !== 'object') return starter;
  const fps: TimelineFps = raw.fps === 30 || raw.fps === 60 ? raw.fps : 24;
  const durationSec = clamp(
    typeof raw.durationSec === 'number' && Number.isFinite(raw.durationSec)
      ? raw.durationSec
      : starter.durationSec,
    MIN_TIMELINE_DURATION_SEC,
    MAX_TIMELINE_DURATION_SEC
  );
  return {
    fps,
    durationSec,
    currentTimeSec: clamp(
      typeof raw.currentTimeSec === 'number' && Number.isFinite(raw.currentTimeSec)
        ? raw.currentTimeSec
        : 0,
      0,
      durationSec
    ),
    timelineMode: Boolean(raw.timelineMode),
    shots: Array.isArray(raw.shots) ? raw.shots : starter.shots,
    characterKeyframes: Array.isArray(raw.characterKeyframes)
      ? raw.characterKeyframes
      : starter.characterKeyframes,
    lightingKeyframes: Array.isArray(raw.lightingKeyframes)
      ? raw.lightingKeyframes
      : starter.lightingKeyframes,
    vfxClips: Array.isArray(raw.vfxClips) ? raw.vfxClips : starter.vfxClips,
    captionCues: Array.isArray(raw.captionCues) ? raw.captionCues : starter.captionCues,
  };
}

/**
 * Helper to insert or update a Camera Shot at playhead using the live Three.js viewport camera.
 */
export function captureCameraShotAtPlayhead(
  timeline: TimelineProject,
  viewportCam: { pos: Vec3Tuple; target: Vec3Tuple; fov: number }
): { timeline: TimelineProject; createdOrUpdatedId: string; mode: 'updated_end' | 'created' } {
  const t = Number(clamp(timeline.currentTimeSec, 0, timeline.durationSec).toFixed(2));
  const round3 = (v: Vec3Tuple): Vec3Tuple => [
    Number(v[0].toFixed(2)),
    Number(v[1].toFixed(2)),
    Number(v[2].toFixed(2)),
  ];
  const pos = round3(viewportCam.pos);
  const target = round3(viewportCam.target);
  const fov = Math.round(clamp(viewportCam.fov, 18, 95));

  // If playhead sits inside an existing shot near its end (>35% into shot), update its end keyframe;
  // otherwise create a new shot clip starting at playhead.
  const overlapping = timeline.shots.find((s) => t >= s.startSec && t <= s.endSec);
  if (overlapping && t > overlapping.startSec + (overlapping.endSec - overlapping.startSec) * 0.35) {
    const nextShots = timeline.shots.map((s) =>
      s.id === overlapping.id
        ? { ...s, endPos: pos, endTarget: target, endFov: fov }
        : s
    );
    return {
      timeline: { ...timeline, shots: nextShots },
      createdOrUpdatedId: overlapping.id,
      mode: 'updated_end',
    };
  }

  const endSec = Number(clamp(t + 4, t + 0.5, timeline.durationSec).toFixed(2));
  const id = `shot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
  const nextShot: ShotClip = {
    id,
    label: `Shot ${timeline.shots.length + 1}`,
    startSec: t,
    endSec,
    startPos: pos,
    startTarget: target,
    startFov: fov,
    endPos: [Number((pos[0] * 0.92).toFixed(2)), pos[1], Number((pos[2] * 0.92).toFixed(2))],
    endTarget: target,
    endFov: fov,
    easing: 'easeInOut',
    cameraEffect: 'none',
  };

  return {
    timeline: {
      ...timeline,
      shots: [...timeline.shots, nextShot].sort((a, b) => a.startSec - b.startSec),
    },
    createdOrUpdatedId: id,
    mode: 'created',
  };
}

/**
 * Helper to insert or update a Character Acting Keyframe at the current playhead from a SceneObject.
 */
export function upsertCharacterKeyframeAtPlayhead(
  timeline: TimelineProject,
  actor: SceneObject
): { timeline: TimelineProject; keyframeId: string } {
  const t = Number(clamp(timeline.currentTimeSec, 0, timeline.durationSec).toFixed(2));
  const existing = timeline.characterKeyframes.find(
    (k) => k.objectId === actor.id && Math.abs(k.timeSec - t) < 0.08
  );
  const id =
    existing?.id ?? `ckf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;

  const nextKf: CharacterActingKeyframe = {
    id,
    objectId: actor.id,
    timeSec: t,
    position: [...actor.position] as Vec3Tuple,
    rotationY: actor.rotation[1],
    pose: actor.pose ?? 'idle_breath',
    expression: actor.expression ?? 'neutral',
    expressionSnap: existing?.expressionSnap ?? true,
    lookX: actor.lookX ?? 0,
    lookY: actor.lookY ?? 0,
    blink: existing?.blink ?? 0,
    customBoneOffsets: actor.customBoneOffsets ? { ...actor.customBoneOffsets } : {},
  };

  const nextList = existing
    ? timeline.characterKeyframes.map((k) => (k.id === existing.id ? nextKf : k))
    : [...timeline.characterKeyframes, nextKf].sort((a, b) => a.timeSec - b.timeSec);

  return {
    timeline: { ...timeline, characterKeyframes: nextList },
    keyframeId: id,
  };
}
